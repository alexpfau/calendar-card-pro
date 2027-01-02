/**
 * Calendar Card Pro
 *
 * A sleek and highly customizable calendar card for Home Assistant,
 * designed for performance and a clean, modern look.
 *
 * @author Alex Pfau
 * @license MIT
 * @version vPLACEHOLDER
 *
 * Project Home: https://github.com/alexpfau/calendar-card-pro
 * Documentation: https://calendar-card-pro.alexpfau.com
 *
 * Design inspired by Home Assistant community member @GHA_Steph's button-card calendar design
 * https://community.home-assistant.io/t/calendar-add-on-some-calendar-designs/385790
 *
 * Interaction patterns inspired by Home Assistant's Tile Card
 * and Material Design, both licensed under the Apache License 2.0.
 * https://github.com/home-assistant/frontend/blob/dev/LICENSE.md
 *
 * This package includes lit/LitElement (BSD-3-Clause License)
 */

import {
  LitElement,
  PropertyValues,
  TemplateResult,
  html,
  notEqual,
  nothing,
  render as renderInto,
} from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { keyed } from 'lit/directives/keyed.js';
import { styleMap } from 'lit/directives/style-map.js';

import * as BesideLists from './config/beside-lists';
import * as Config from './config/config';
import * as Constants from './config/constants';
import * as DayLine from './config/day-line';
import * as IdleReturn from './config/idle-return';
import * as OverlayConfig from './config/overlay';
import * as Profiles from './config/profiles';
import * as TodoConfig from './config/todo-config';
import * as Types from './config/types';
import { LAYOUT_NAMES } from './config/v8/layouts';
import * as UpgradeV8 from './config/v8/migrate';
import * as OverlayV8 from './config/v8/overlay';
import * as ResolveV8 from './config/v8/resolve';
import * as RuntimeV8 from './config/v8/runtime';
import * as ShapeV8 from './config/v8/shape';
import { reachOf } from './config/v8/shown';
import * as ViewConfig from './config/view';
import * as Actions from './interaction/actions';
import * as AddEvent from './interaction/add-event';
import * as Back from './interaction/back';
import * as CalendarChanges from './interaction/calendar-changes';
import * as Writes from './interaction/calendar-writes';
import * as DayActions from './interaction/day-actions';
import { dayHistory } from './interaction/day-history';
import { type DayPress, type DayPresses, dayPresses } from './interaction/day-press';
import * as EventActions from './interaction/event-actions';
import * as EventDetails from './interaction/event-details';
import type * as Times from './interaction/event-times';
import * as Feedback from './interaction/feedback';
import * as GridDraft from './interaction/grid-draft';
import { watchPick } from './interaction/pick-watch';
import type * as PopoverModel from './interaction/popover-model';
import { RippleRelease } from './interaction/ripple-release';
import * as ScrollEdge from './interaction/scroll-edge';
import { type SearchHost, SearchSession } from './interaction/search-session';
import * as StrokeRelease from './interaction/stroke-release';
import * as Activation from './rendering/activation';
import { profileAvatar } from './rendering/avatar';
import { avatarPerson } from './rendering/avatar-shape';
import * as CardSize from './rendering/card-size';
import type * as DatePicker from './rendering/date-picker';
import { DayCardsFit, type DayCardsFitHost } from './rendering/day-cards-fit';
import type * as DayPanel from './rendering/day-panel';
import * as DayTile from './rendering/day-tile';
import { DaysRun, type DaysRunHost } from './rendering/days-run';
import { DefaultHeightController } from './rendering/default-height-controller';
import * as DialogNames from './rendering/dialog-names';
import { speakEdges } from './rendering/edge-fade';
import type * as Editor from './rendering/editor/index';
import * as FactsProbe from './rendering/facts-probe';
import { FarCard } from './rendering/far-cards';
import { FilterController, type FilterHost } from './rendering/filter-controller';
import * as GridRender from './rendering/grid';
import { GridController, type GridHost } from './rendering/grid-controller';
import {
  GridEditsController,
  type GridEditsHost,
  type NewShown,
} from './rendering/grid-edits-controller';
import { OverlapFocus, focusDate } from './rendering/grid-overlaps';
import { GridPast } from './rendering/grid-past';
import { GridRoom } from './rendering/grid-room';
import { GridRun, type GridRunDraw, type GridRunHost } from './rendering/grid-run';
import {
  hasIdentityStyles,
  mayDrawAvatar,
  needsIdentityStyles,
  syncIdentityStyles,
  syncLaneRingStyles,
} from './rendering/identity-styles';
import { IdleReturnController } from './rendering/idle-return-controller';
import * as LaneRender from './rendering/lanes';
import { type LaneFailures, LanesController, type LanesHost } from './rendering/lanes-controller';
import * as Leaves from './rendering/leaves';
import { isCssWideKeyword } from './rendering/leaves';
import * as Legend from './rendering/legend';
import { renderListColumns } from './rendering/list-columns';
import { ListColumnsController, type ListColumnsHost } from './rendering/list-columns-controller';
import type { LoadedDays } from './rendering/loaded-days';
import * as Menu from './rendering/menu';
import { type LeftToLists, ModesController, type ModesHost } from './rendering/modes-controller';
import * as MonthRender from './rendering/month';
import { MonthController, type MonthHost } from './rendering/month-controller';
import { NextDayController, mayStepEarly } from './rendering/next-day-controller';
import type { CardNotice, Notice, NoticeHost } from './rendering/notice';
import { type NowNextContent, nowNextTakesPresses, renderNowNext } from './rendering/now-next';
import { NowNextController } from './rendering/now-next-controller';
import { OpenedDayController, type OpenedDayHost } from './rendering/opened-day';
import { OpenedMonthController, type OpenedMonthHost } from './rendering/opened-month';
import type * as Overlay from './rendering/overlay';
import { PageSteps, type PageStepsHost } from './rendering/page-steps';
import { type LoadedWindow, PagesController, type PagesHost } from './rendering/pages-controller';
import { holdPicture, settlePictures } from './rendering/picture';
import * as PointerFeedback from './rendering/pointer-feedback';
import * as Presentation from './rendering/presentation';
import {
  type PageStand,
  ReadingPlace,
  type ReadingPlaceHost,
  type ReadingRow,
} from './rendering/reading-place';
import { DEV_READING_TRACE, stopReadingTrace } from './rendering/reading-trace';
import { Relay } from './rendering/relay';
import * as Render from './rendering/render';
import { ScrollController, type ScrollHost } from './rendering/scroll-controller';
import type * as SearchPanel from './rendering/search-panel';
import * as Styles from './rendering/styles';
import type { SummaryDays } from './rendering/summary';
import { SummaryController, type SummaryHost } from './rendering/summary-controller';
import { SwipeController, type SwipeHost } from './rendering/swipe-controller';
import { SwitcherController, type SwitcherHost } from './rendering/switcher-controller';
import { setTodoLeaves, todoLeaves } from './rendering/todo-seam';
import { adoptTodoSeams, releaseTodoSeams, todoSeamStyles } from './rendering/todo-styles';
import * as Toolbar from './rendering/toolbar';
import { seenIn } from './rendering/veil';
import { VisitFence } from './rendering/visit-fence';
import { WeekRowController } from './rendering/week-row';
import { WeekSlide } from './rendering/week-slide';
import { YearController, type YearControllerHost } from './rendering/year-controller';
import type { AvatarData } from './todos/avatar';
import type {
  TodoCalendar,
  TodoHost,
  TodoPeek,
  TodoProfile,
  TodoRoster,
  TodoRuntime,
  TodoSurfaceHandle,
} from './todos/kit';
import type { SidebarResize } from './todos/resize';
import { SIDEBAR_MIN_WIDTH } from './todos/sidebar-width';
import * as CardLanguageFiles from './translations/card-language-files';
import { type IntlServiceName, loadIntlLocaleData } from './translations/intl-locale-data';
import { LANGUAGE_FILE_TIMEOUT } from './translations/language-file';
import * as Localize from './translations/localize';
import { entitySuggestion } from './translations/starter-names';
import { afterPaint } from './utils/after-paint';
import * as CalendarNames from './utils/calendar-names';
import { type Choices, wasEdited } from './utils/card-memory';
import { keysOf } from './utils/choice-carry';
import { inlineContentWidth } from './utils/content-box';
import { CoreConditions } from './utils/core-conditions';
import { type DashboardAround, dashboardAround, standsOnDashboard } from './utils/dashboard-around';
import * as Dates from './utils/dates';
import { fillsPanel } from './utils/default-height';
import * as DeviceChoices from './utils/device-choices';
import * as DialogsLoader from './utils/dialogs-loader';
import { editorModuleUrl } from './utils/editor-url';
import * as EntityColors from './utils/entity-colors';
import * as EventUtils from './utils/events';
import * as EventsRoom from './utils/events-room';
import { focusIsLostAround } from './utils/focus';
import { FontProbe } from './utils/font-probe';
import * as FormatUtils from './utils/format';
import * as GridUtils from './utils/grid';
import * as GridTitleFit from './utils/grid-title-fit';
import * as HassRelevance from './utils/hass-relevance';
import * as HeadingFit from './utils/heading-fit';
import { followKey } from './utils/held-key';
import * as Helpers from './utils/helpers';
import * as LabelNames from './utils/label-names';
import { lanesOn } from './utils/lanes';
import { COLUMNS_LINE } from './utils/list-columns';
import * as LiveCalendars from './utils/live-calendars';
import { LogLevel, askedLogLevel } from './utils/log-level';
import * as Logger from './utils/logger';
import { isPhone, mediaMatches, prefersReducedMotion } from './utils/media';
import * as MonthDay from './utils/month-day';
import * as MonthLineFit from './utils/month-line-fit';
import { noticeTime } from './utils/notice-time';
import { isOnNow, nowAndNext } from './utils/now-next';
import { isNoted } from './utils/open-dialogs';
import * as Paging from './utils/paging';
import * as PersonPictures from './utils/person-pictures';
import { refuseStalePresses } from './utils/press-focus';
import { hasBoxes, measureSoon, watchSizes } from './utils/rests';
import * as RowFit from './utils/row-fit';
import { hearOnlyBoxes } from './utils/scrolls-heard';
import * as Search from './utils/search';
import * as Sections from './utils/sections';
import * as StartDate from './utils/start-date';
import { eventCounts, standOnce, withEndedDays } from './utils/summary-days';
import type { SwitchSide } from './utils/switch-motion';
import * as TemplateValues from './utils/template-values';
import * as Templates from './utils/templates';
import * as TextDirection from './utils/text-direction';
import { forgetTextZoom, syncTextZoom } from './utils/text-zoom';
import * as TitleFit from './utils/title-fit';
import {
  TitleMotionController,
  type TitleScrollMeasurement,
  supportsTitleMotion,
} from './utils/title-motion-controller';
import * as TodoChoice from './utils/todo-choice';
import * as TodosLoader from './utils/todos-loader';
import * as ToolbarFold from './utils/toolbar-fold';
import { isScrollPauseOnlyMutation, observeTypographyAncestors } from './utils/typography-watch';
import * as Visibility from './utils/visibility';
import { warnOnce } from './utils/warn-once';
import * as Weather from './utils/weather';
import * as WeatherI18n from './utils/weather-i18n';
import { isWideAt } from './utils/wide-line';
import * as Zone from './utils/zone';
import * as ZoneLoader from './utils/zone-loader';

/** Entries of full-size cards whose conditions nothing can judge, reported once on a page. */
const UNJUDGED_AT_FULL_SIZE = new Set<string>();

/** What no lane hides while the To-dos view is on screen, which draws none. */
const NOTHING_HIDDEN: ReadonlySet<string> = new Set();

/** The feature bit of a to-do list that keeps notes, as `todos/writes.ts` › `FEATURE.notes`. */
const TODO_NOTES_FEATURE = 64;

/**
 * What the heading row's spacing gives up beside the mode button's pictogram: the row's gap, half
 * the one before the arrows, and 8px of the blank around the month's caret (`styles/mode-menu.ts`).
 */
const HEADING_TIGHT = 20;

/** What the picker's arrow takes after Month's and a day's words (`.toolbar-month-slot` in `styles.ts`). */
const TITLE_ARROW = 24;

/** What the way back takes beside its words in the heading row: its arrow, in ems of theirs. */
const WAY_BACK_ARROW = 1.07;

/** And its padding and the gap in it, in pixels (`styles/opened-day.ts`). */
const WAY_BACK_PADDING = 26;

/** The gap after it, and what the line that sets it off from a mode button adds to that. */
const WAY_BACK_GAP = 8;
const WAY_BACK_LINE = 21;

/** The gap before each of what an opened day says beside its date (`styles/opened-day.ts`). */
const DAY_FACTS_GAP = 10;

/** The least its arrow alone takes, and the padding beside that. */
const WAY_BACK_LEAST = 36;
const WAY_BACK_ARROW_PADDING = 20;

/** The heading row's width from which that line is drawn in a row without a mode button too. */
const WAY_BACK_LINED = 600;

//-----------------------------------------------------------------------------
// GLOBAL TYPE DECLARATIONS
//-----------------------------------------------------------------------------

export {};

declare global {
  interface Window {
    customCards: Array<Types.CustomCard>;
  }

  interface HTMLElementTagNameMap {
    'calendar-card-pro-dev': CalendarCardPro;
    'calendar-card-pro-dev-editor': Editor.CalendarCardProEditor;
    'ha-ripple': HTMLElement;
  }
}

//-----------------------------------------------------------------------------
// EDITOR ADOPTION
//-----------------------------------------------------------------------------

/**
 * Registers the editor component out of a freshly imported editor module.
 *
 * @param module - Whatever the dynamic import resolved to
 * @param tagName - Element name to register the editor under
 * @throws When the module does not carry a usable editor component
 */
export function adoptEditorComponent(module: unknown, tagName: string): void {
  const editorModule = module as Partial<typeof Editor> | undefined | null;
  const component = editorModule?.CalendarCardProEditor;

  if (typeof component !== 'function') {
    throw new Error(
      'Calendar Card Pro: the editor file was found but is not the card’s editor. ' +
        'This usually means another file of the same name is installed alongside it — ' +
        'put the card’s files in a folder of their own, or reinstall through HACS, ' +
        'which does that for you. The card itself is unaffected.',
    );
  }

  const editorVersion = editorModule?.EDITOR_VERSION;
  if (editorVersion !== Constants.VERSION.CURRENT) {
    Logger.warn(
      `Editor file is v${editorVersion ?? 'unknown'} but the card is v${Constants.VERSION.CURRENT}. ` +
        // Deliberately names the two roles rather than the two filenames: this string is
        // emitted into both bundles, and the dev build's files carry a `-dev` suffix, so
        // any literal filename here is wrong in one of the two builds. `tests/
        // editor-adoption.test.ts` holds that line.
        'Both files come from the same release, so one of them is stale — hard-refresh the ' +
        'browser, and if that does not help, reinstall so the card and editor files are ' +
        'replaced together.',
    );
  }

  if (!customElements.get(tagName)) {
    customElements.define(tagName, component as CustomElementConstructor);
  }
}

/** Takes a title's scroll state off it: still, it shows its beginning and its ellipsis. */
function clearTitleOverflow(title: HTMLElement): void {
  // Taking a class away that isn't there is a change to whoever watches for one, as the Day List does.
  if (!title.classList.contains('title-overflowing')) return;
  title.classList.remove('title-overflowing');
  title.style.removeProperty('--calendar-card-title-scroll-distance');
  title.style.removeProperty('--calendar-card-title-scroll-direction');
  title.style.removeProperty('--calendar-card-title-scroll-duration');
}

/**
 * Where an element is on screen, for the popover to open beside: its center, and its box, which
 * for an event drawn without one of its own ends where its text does (`eventBox`). For a press
 * made without a pointer, by the keyboard or assistive technology, whose events carry no
 * position, and for the box of an event pressed with one.
 *
 * @param node - The element pressed
 * @returns Its center and box, or undefined for anything that is not an element
 */
function originOf(node: EventTarget | null): Feedback.PressOrigin | undefined {
  if (!(node instanceof Element)) return undefined;
  const rect = node.getBoundingClientRect();
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
    rect: Feedback.eventBox(node),
  };
}

//-----------------------------------------------------------------------------
// MAIN COMPONENT CLASS
//-----------------------------------------------------------------------------

/**
 * How a press opens the add form (`_addEventAt`): on an event alone, on an event or a to-do from a
 * press on the card or a day, or from a + or the Day Panel, whose form opens on what was added last
 * in every layout.
 */
type AddForm = 'event' | 'press' | 'last';

/**
 * How `updateEvents` uses the cache and the network; its docblock has the table.
 */
type LoadMode = 'navigate' | 'page' | 'cache' | 'reprocess' | 'network' | 'reload' | 'live';

/** What a first draw waits for. */
type FirstPaintPart = 'todos' | 'language' | 'zone' | 'year';

/** The controls a render draws in the header toolbar, before it decides on the switcher's words. */
type ToolbarControls = Omit<Toolbar.HeaderToolbar, 'labeled' | 'large'>;

/** Counts the cards that made a to-do host, so each owns its own check-offs. */
let todoHosts = 0;

/** The room `◧` and its gap take where it is not drawn but will be (`ActionRow.spacerPx`). */
const TODOS_SLOT_PX = Constants.UI.TOOLBAR_COMMAND_WIDTH + Constants.UI.TOOLBAR_COMMAND_GAP;

/**
 * An event drawn as a target of its own, which a search pick moves focus to: list view's button
 * inside the row, or column and grid view's event itself.
 */
const FOCUSABLE_EVENT = '[role="button"][tabindex]';

/** What Tab stops at in the card. */
const TAB_STOPS = 'button, a[href], [tabindex="0"]';

/** Home Assistant's word for a hold, before it has said its own. */
const UNLOCALIZED_HOLD = 'Hold action';

/** Where on what a press is read from: a pointer's own event, or a key's stand-in for one. */
type PressSpot = Pick<PointerEvent, 'clientX' | 'clientY' | 'currentTarget'>;

/** No lists to judge: a card without lists. */
const NO_LIST_ENTRIES: ReadonlyArray<Visibility.ListEntry> = Object.freeze([]);

/** What the card drew of a complete load (`_commitEvents`), and the query it was loaded for. */
interface CompleteDrawing {
  /** Query identity the events were loaded for (`_eventsInstanceId`). */
  readonly instanceId: string;
  /** The events drawn (`events`). */
  readonly events: readonly Types.CalendarEventData[];
  /** The same events, as loaded (`_drawnRaw`). */
  readonly raw: readonly Types.CalendarEventData[];
  /** When each calendar drawn last loaded successfully (`_drawnLoadedAt`). */
  readonly loadedAt: Readonly<Record<string, number>>;
  /** When the oldest of them loaded, for a calendar with no record of its own. */
  readonly fetchedAt: number;
}

/** Nothing drawn yet, which no query matches. */
const NOTHING_DRAWN: CompleteDrawing = {
  instanceId: '',
  events: [],
  raw: [],
  loadedAt: {},
  fetchedAt: 0,
};

/**
 * When the events drawn of a calendar last loaded successfully: by its own record, and for a
 * calendar with none, by the oldest load drawn.
 *
 * @param drawing - When each calendar drawn loaded, and the oldest of them
 * @param entityId - The calendar the events belong to
 * @returns Epoch milliseconds
 */
function loadedAtOf(
  drawing: Pick<CompleteDrawing, 'loadedAt' | 'fetchedAt'>,
  entityId: string | undefined,
): number {
  const recorded = entityId === undefined ? undefined : drawing.loadedAt[entityId];
  return typeof recorded === 'number' ? recorded : drawing.fetchedAt;
}

/**
 * Toolbar buttons already reported as having no name, by icon, so a card that renders again
 * does not say so again.
 */
const unnamedButtonsReported = new Set<string>();

/**
 * The real events in a grouping, leaving out the placeholders that stand for empty days.
 *
 * @param days - Grouped days
 * @returns How many events they hold
 */
function countRealEvents(days: ReadonlyArray<Types.EventsByDay>): number {
  return days.reduce(
    (total, day) => total + day.events.filter((event) => !event._isEmptyDay).length,
    0,
  );
}

/**
 * A page path's dashboard, its first segment: `/family/day` is on `family`. Home Assistant switches
 * views of one dashboard without leaving it, and may rewrite a view's path in place, as it fills in
 * a default view's, so the view is not compared.
 *
 * @param pathname - The page URL's path
 * @returns The first segment
 */
function dashboardOf(pathname: string): string {
  return pathname.split('/')[1] ?? '';
}

/** What the start group's menu held as drawn, and the configuration and width it was drawn for. */
interface StartMenuDrawn {
  held: ReadonlyArray<ToolbarFold.StartControl>;
  config: Types.Config;
  widthPx: number | null;
}

/** All that can return to its start. */
const EVERY_PART: ReadonlySet<IdleReturn.ReturnPart> = new Set(IdleReturn.RETURN_PARTS);

/** How long after it was put on the page a card looks at the dashboard around it, once drawn. */
const SETTLE_DELAY = 1000;

/** No scroll bar of a page is wider, in pixels. */
const SCROLL_BAR_PX = 20;

/** A card's configuration as another card on its dashboard brings it up to date. */
const upgradeWritten = (raw: Readonly<Record<string, unknown>>): DeviceChoices.ChoosingCard => {
  const written = Config.withoutReading(raw);
  const upgrade = UpgradeV8.upgrade(written);
  return DeviceChoices.choosingCard(upgrade.config, () => keysOf(upgrade, written));
};

/**
 * Marks a configuration a layout is fitted against, once for each.
 *
 * @param mark - What the card says of itself
 * @returns The configuration marked, the same object for the same one
 */
function marker(mark: NonNullable<Types.Config['_shown']>): (config: Types.Config) => Types.Config {
  const marked = new WeakMap<Types.Config, Types.Config>();
  return (config) => {
    let next = marked.get(config);
    if (!next) marked.set(config, (next = { ...config, _shown: { ...config._shown, ...mark } }));
    return next;
  };
}

/** Too low for Day Cards (`DayCardsFit`). */
const lowConfig = marker({ low: true });

/** In a height its host gives (`ViewConfig.stacksDays`). */
const hostedConfig = marker({ hosted: true });

/** What reaches the card by itself, and can wait for a view to have come in (`_bringsNews`). */
const NEWS: ReadonlySet<PropertyKey> = new Set([
  'hass',
  'events',
  'isLoading',
  'weatherForecasts',
  'renderedTitle',
]);

/** Events of a page, which may not be all of them (`CalendarCardPro._drawPart`). */
interface PagePart {
  readonly partial: Types.EventFetchResult;
  readonly instanceId: string;
  readonly page: string | null;
}

/**
 * Main Calendar Card Pro custom element.
 */
@customElement('calendar-card-pro-dev')
class CalendarCardPro extends LitElement {
  //-----------------------------------------------------------------------------
  // PROPERTIES
  //-----------------------------------------------------------------------------

  @property({ attribute: false }) hass?: Types.Hass;
  @property({ attribute: false }) config: Types.Config = { ...Config.DEFAULT_CONFIG };
  @property({ attribute: false }) events: Types.CalendarEventData[] = [];
  @property({ attribute: false }) isInitialLoad = true;
  @property({ attribute: false }) isLoading = false;
  @property({ attribute: false }) isExpanded = false;
  @property({ attribute: false }) weatherForecasts: Types.WeatherForecasts = {
    daily: {},
    hourly: {},
  };

  /**
   * Latest value rendered by Home Assistant for a templated `title`.
   */
  @property({ attribute: false }) renderedTitle?: string;

  /**
   * Set while the dashboard is editable or the card picker preview is rendering.
   */
  @property({ type: Boolean }) preview = false;
  @property({ type: Boolean }) editMode = false;

  /**
   * How Home Assistant lays the card out, which it sets itself: `grid` on a Sections dashboard,
   * `panel` in a panel view, and nothing elsewhere. The card fills a slot the grid gives it
   * (`Sections.holdsSlot`) and sizes itself anywhere else.
   */
  @property({ attribute: false }) layout?: string;

  /**
   * Tells `hui-card` to keep this element in the DOM while it is hidden.
   */
  public connectedWhileHidden = true;

  /**
   * Set by the overlay on the card it opens, before configuring it (`Overlay.OverlayFrame`); never
   * on a dashboard's card. The card then fills the overlay, draws Close, closes the overlay for
   * `back`, and stores no choice on the device.
   */
  public overlayFrame?: Overlay.OverlayFrame;

  /** Loads the editor's file, which holds what only an author needs. */
  static async loadEditorFile(): Promise<typeof Editor> {
    return (await import(editorModuleUrl(import.meta.url))) as typeof Editor;
  }

  /**
   * Load the editor on demand.
   *
   * The computed URL preserves the card's own cache-busting query string for the
   * separately built editor file.
   *
   * @returns The editor element, once its file has loaded
   */
  static async getConfigElement(): Promise<HTMLElement> {
    if (!customElements.get('calendar-card-pro-dev-editor')) {
      try {
        const editor = await this.loadEditorFile();

        adoptEditorComponent(editor, 'calendar-card-pro-dev-editor');
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        Logger.error(error, 'loading the editor file');

        throw new Error(
          'Calendar Card Pro: the editor could not be loaded because one of the card’s ' +
            'files is missing. Reinstalling the card in HACS restores it. The card ' +
            `itself is unaffected. (${detail})`,
        );
      }
    }

    const element = document.createElement('calendar-card-pro-dev-editor') as HTMLElement & {
      holdPicture?: typeof holdPicture;
    };
    // The card's one picture holder, so the editor's avatars are held with the card's
    // (`rendering/picture.ts` › `holdPicture`); an editor of another release ignores it.
    element.holdPicture = holdPicture;
    return element;
  }

  static getStubConfig = Config.getStubConfig;

  /**
   * Declares the card's default size to a Home Assistant sections dashboard: the whole width, and
   * the rows it has by itself while nothing gives it a height (`Sections.cardGridOptions`).
   *
   * @returns Default grid sizing for a sections-view dashboard
   */
  public getGridOptions(): Sections.CardGridOptions {
    return this._ownHeight.answer();
  }

  /**
   * Home's query identity (`_pages.instanceIdForPage`), as of now: it follows the configuration and,
   * under `first_day_of_week: system` with a week-relative `start_date` or a reachable month,
   * the profile.
   */
  private get _instanceId(): string {
    return this._pages.instanceIdForPage(null);
  }
  /**
   * The `_instanceId` the events currently held in `events` were fetched for.
   */
  private _eventsInstanceId = '';
  /**
   * The live subscriptions this card holds, for the window it shows (`_syncLive`), each with
   * its release.
   */
  private _liveReleases: Array<(linger: number) => void> = [];
  /** The calendars of the window it shows, whose live changes it listens for. */
  private _liveCalendars: ReadonlySet<string> = new Set();
  /** Stops listening, and the connection it listens on. */
  private _liveUnlisten: (() => void) | null = null;
  private _liveConnection: unknown = null;
  /** The pending `_syncLive`, coalescing the changes of one task. */
  private _liveSyncTimer: number | null = null;
  /**
   * The drift (`EventUtils.liveDrift`) the last `live` load was started for, until the card
   * commits events: the same drift is not loaded for again before then, so a load that commits
   * nothing (one that failed outright) never loads in a loop. A `live` load that commits takes
   * its events from the subscriptions, so no drift it was for outlives it. Each change has its
   * own page-wide number, so a new change never reads as one loaded already.
   */
  private _liveDriftLoaded = '';
  /**
   * The events drawn, as loaded (`EventFetchResult.raw`), compared with live subscriptions.
   * While a cold load draws calendars as they answer, only theirs; what a failing calendar
   * keeps is read from `_completeDrawing`.
   */
  private _drawnRaw: readonly Types.CalendarEventData[] = [];
  /**
   * When each calendar drawn last loaded successfully (`EventFetchResult.lastSuccess`): what
   * bounds how long the card keeps drawing that calendar's events when nothing newer can be
   * loaded, whatever the age of any other calendar drawn (`_drawnLoadedAtOf`).
   */
  private _drawnLoadedAt: Readonly<Record<string, number>> = {};
  /**
   * What the card last drew of a complete load, which a load keeps its failing calendars from
   * (`_keepFailedCalendars`), read as the load starts.
   *
   * A cold load draws each calendar as it answers (`_schedulePartialCommit`), which replaces
   * `events`, `_drawnRaw` and `_drawnLoadedAt` with the calendars that have answered, so a
   * calendar failing after them would find nothing of its own there. Only `_commitEvents` writes
   * this, so neither a partial draw nor a load a newer one replaced moves it. Letting go of
   * events the card may no longer draw (`_dropUndrawableResidentEvents`) leaves it too: what is
   * kept from it is held to the load's own query and to each calendar's 24 hours as it is read.
   */
  private _completeDrawing: CompleteDrawing = NOTHING_DRAWN;
  /**
   * Monotonic ticket for in-flight event requests.
   *
   * `updateEvents()` awaits the API, and two entry points can bump this during that
   * await: `setConfig()` moving `_instanceId` and starting a second request, and
   * `disconnectedCallback` superseding any fetch that is still open, so a response for a
   * configuration a detached `setConfig` has since replaced is never drawn. Comparing the ticket
   * a request started with against the current value is what tells a superseded
   * response to discard itself instead of committing.
   */
  private _eventRequestGeneration = 0;

  /**
   * The newest partial result of a cold load, and the timer that will draw it
   * (`_schedulePartialCommit`). Calendars answering within one task draw once, and a load whose
   * calendars all answer together draws only its full result.
   */
  private _partialCommit: {
    partial: Types.EventFetchResult;
    instanceId: string;
    page: string | null;
    loaded: Types.Config;
    generation: number;
  } | null = null;

  private _partialTimer: number | null = null;
  /** Whether the page shown lacks a calendar still to answer. */
  private _pagePartial = false;

  /** The request whose load failed, by its generation: a new attempt waits again on its own. */
  private _failedAttempt = -1;

  /**
   * The zone and calendars the events held were loaded for (`_wholeKey`), where every calendar
   * answered them (`OpenedDay.dayLoads`), or null while what is held is short of one: drawn as the
   * first calendars answered, or with one that failed. A day is complete while it lies in the
   * window held and that key is the card's now. Dates stay out of it: the window held says which
   * days the events cover, so a page widened around a loaded day keeps it whole.
   */
  private _heldWhole: string | null = null;

  /**
   * The zone and the calendars a load asks of (`calendarEntityIds`, as the request does), which
   * decide what its events are, dates left out. A calendar's other options are drawn from the
   * same answers (`reprocess`), so they leave it alone.
   */
  private _wholeKey(config: Types.Config): string {
    return `${Zone.key()}|${EventUtils.calendarEntityIds(config.entities).sort().join(',')}`;
  }

  /** Whether the page shown is drawn with what another view holds of it, its own events still on their way (`_drawAhead`). */
  private _pageAhead = false;

  /**
   * The calendars a cold load is still waiting for, and the request it belongs to; null while no
   * cold load is out. Named under the days once the load has waited a while (`_waitingShown`).
   */
  private _waitingFor: {
    generation: number;
    calendars: ReadonlyArray<string>;
    /** When the load started, epoch milliseconds. */
    since: number;
    /** What was left of its wait when its line was first drawn (`_renderWaitingNotice`). */
    left?: number;
  } | null = null;

  /**
   * Whether the line naming the calendars a cold load waits for is in view. It is drawn empty and
   * hidden as the load starts, and a CSS animation delayed by the wait it allows reveals it
   * (`_revealWaiting`), so a load whose calendars answer in time arms no timer, reads nothing of
   * `hass` for it and draws nothing more than it did (backlog item 837).
   */
  private _waitingShown = false;

  private _language = '';
  /**
   * The language Home Assistant's `Intl` polyfill was last asked for, and whether with durations
   * (`_loadIntlLocaleData`).
   */
  private _intlLanguage = '';
  private _refreshTimerId?: number;
  private _lastUpdateTime = 0;
  private _initialLoadRetryId?: number;
  /**
   * When the oldest of the events held in `events` last loaded successfully, in epoch
   * milliseconds. Not the time of the attempt that delivered them: an attempt that only carried
   * a failing calendar's events forward does not make them any younger. Each calendar is bounded
   * by its own load (`_drawnLoadedAt`); this bounds one with no record of its own.
   */
  private _eventsFetchedAt = 0;
  /**
   * Set when the card is attached and cleared by the first load that can run. That load
   * draws whatever is cached before it asks Home Assistant, and honors
   * `refresh_on_navigate`; every later load is a refresh.
   */
  private _appearLoadPending = false;
  /**
   * Consecutive failed attempts this card has seen, for when no cache can record them, and the
   * query they were counted for. A count belongs to the query that produced it: a load for any
   * other query starts from zero (`updateEvents`), or it would begin a step deeper in the backoff
   * for every page visited during an outage, every configuration that moved the window, and
   * every profile that moved the week under `first_day_of_week: system`.
   */
  private _failureCountHint = 0;
  /** The query `_failureCountHint` was counted for. */
  private _failureCountQuery = '';
  private _weatherUnsubscribers: Array<() => void> = [];
  /**
   * Monotonic ticket for weather forecast setup and callbacks.
   *
   * Bumped by `_setupWeatherSubscriptions`, by `disconnectedCallback`, and by
   * an entity switch that blanks `weatherForecasts` before the next setup
   * microtask runs. Callbacks close over the ticket they were registered with
   * and no-op when it no longer matches — otherwise a late emit after blank
   * (or after unsubscribe) rewrites the previous entity's forecast onto the
   * card under the new configuration.
   */
  private _weatherSetupVersion = 0;
  private _weatherSetupPending = false;
  /**
   * When each forecast type was last known current: its last push, or a subscription set up
   * since, which pushes within moments. The card dims a forecast that goes too long without
   * one (`Weather.forecastStaleAt`).
   */
  private _weatherCurrentAt: Partial<Record<'daily' | 'hourly', number>> = {};
  /** What the weather subscriptions were last set up for (`_weatherPlan`). */
  private _weatherPlanned: { entity: string | undefined; types: Array<'daily' | 'hourly'> } = {
    entity: undefined,
    types: [],
  };
  private _templateConfig?: Types.Config;
  private _templateLists?: ReadonlyArray<Types.ResolvedTodoList>;
  private _wantedTemplates: ReadonlySet<string> = new Set();
  private _templateVersion = 0;
  private readonly _templateValues = new TemplateValues.TemplateValues((valueChanged) => {
    if (valueChanged) this._templateValueChanged();
  });
  /**
   * Calendars that failed on the most recent load, named in the notice at the bottom of
   * the card unless their visibility conditions hide them (`_shownFailures`).
   */
  private _failedEntities: string[] = [];
  private _visibleCountCache?: {
    events: Types.CalendarEventData[];
    config: Types.Config;
    view: Types.EffectiveView;
    language: string;
    /**
     * Resolved first weekday. `config` alone does not cover it: under
     * `first_day_of_week: 'system'` the weekday comes from the user's Home Assistant
     * profile, so it can move while the config object stays identical.
     */
    firstWeekday: number;
    /**
     * Resolved weekend days, joined. Neither `config` nor `language` covers them: they
     * follow the country set in Home Assistant, or its language when no country is set,
     * and either can change while the config object stays identical. Keyed on the result
     * rather than on the two inputs, so a change that leaves the weekend where it was
     * keeps the memo.
     */
    weekendDaysKey: string;
    evaluatedAt: number;
    count: number;
  };
  private _effectiveConfigCache?: {
    config: Types.Config;
    view: Types.EffectiveView;
    loaded: LoadedWindow | null;
    /** The day and first weekday a month's rows, or a clamp against a month's load, read. */
    dayKey: string;
    /** Whether a list stands in for Day Cards the height is too low for. */
    standsIn: boolean;
    /** How the list draws its lanes (`_lanes.listLaneMode`), whose `list` draws it without them. */
    laneMode: ViewConfig.ListLaneMode | null;
    /** Whether Grid is on a phone, which draws its set hours alone. */
    phone: boolean;
    /** Whether a month is drawn small (`MonthController.monthNarrow`). */
    small: boolean;
    resolved: Types.Config;
    /** The view's own `days_to_show`, before the days drawn wait for a wider load. */
    configuredDays: number;
  };

  private _activePointerId: number | null = null;
  private _pointerStart: { x: number; y: number } | null = null;
  private _pointerMoved = false;
  private _holdTriggered = false;
  private _holdTimer: number | null = null;
  private _holdIndicator: HTMLElement | null = null;
  /** Element that currently holds pointer capture for the active card gesture, if any. */
  private _pointerCaptureTarget: Element | null = null;
  private _capturedPointerId: number | null = null;
  private _releasingPointerCapture = false;
  /**
   * The event the active gesture's pointer-down landed on, if any. A tap ending this
   * gesture runs `event_tap_action` for it instead of the card's `tap_action`.
   */
  private _pointerTapTarget: Activation.EventTapHit | null = null;
  /**
   * The `click` a browser owes the pointer gesture that just ended, and until when.
   *
   * A browser follows a pointer gesture with a `click`, and the pointer-up has already
   * decided the gesture, so that click must not act again. Where the card captured the
   * pointer the click is aimed at `ha-card` and names no event. Where capture failed, or a
   * browser does not retarget it, it is aimed at the event the pointer went down on. So
   * the guard remembers that event's element (null when the gesture began off the events)
   * and swallows only a click naming that element or naming none, then is spent.
   *
   * Assistive technology activates a button with a bare `click` and no pointer events at
   * all, so every other click is an activation in its own right, a click on a different
   * event included. A gesture that ran nothing and began off the events arms no guard.
   * A hold or a drag that began on an event does, for that event alone: the click a browser
   * that does not retarget sends after it would otherwise open the event the hold or drag
   * deliberately did not.
   *
   * The element rather than its event data, because a hold on an event whose `hold_action`
   * expands the card regroups the events before the click arrives, which replaces every
   * row's data and keeps the element. The deadline only bounds a gesture no click follows,
   * such as a touch long-press, so the guard cannot swallow a later activation.
   *
   * `onDay` is a press a day has answered: its click goes no further, neither to a link the card
   * stands in nor to what hears clicks around it.
   */
  private _derivedClick: {
    element: EventTarget | null;
    deadline: number;
    onDay?: boolean;
  } | null = null;
  /** The event a Space keydown armed. A native button activates on Space's keyup. */
  private _spaceArmedOn: EventTarget | null = null;

  /** The day whose date was Grid's one Tab stop as last drawn (`_gridDateStop`). */
  private _gridDate: number | undefined;

  /** The day whose date the keyboard is on its way to, while days that slide bring it into view. */
  private _gridDateDue: Date | null = null;

  /** What has focus on the way there: the date it was on, or the days as a whole once that is gone. */
  private _gridDateFrom: Element | null = null;

  /**
   * The day a press on a day landed on, read at pointer-down while a tap on a day runs
   * something (`_dayTapsActive`); null otherwise. Never set for a press on an event, which
   * covers its day.
   */
  private _pointerDayHit: Activation.DayHit | null = null;
  /**
   * Where the active press landed, events walked past, for the card's own `add-event` action:
   * read at pointer-down only while `tap_action` or `hold_action` is `add-event`.
   */
  private _pointerAddContext: Activation.DayHit | null = null;
  /**
   * The day the active press landed on, events walked past, which the card's own `overlay` action
   * opens the card full size on, and its `add-event` adds on where the context names none
   * (`_actionDayAt`): read at pointer-down only while `tap_action` or `hold_action` is one of them.
   */
  private _pointerActionDay: number | null = null;
  /** The day's add button the active press began on, if any; see `_derivedClick`. */
  private _pointerDayAdd: EventTarget | null = null;
  /**
   * The narrow month day the active press began on, which a tap on it selects
   * (`_month.selectMonthDay`); null otherwise.
   */
  private _pointerMonthPick: { element: EventTarget; timestamp: number } | null = null;
  /**
   * Whether the active press began among a narrow month's Day List rows and missed every row,
   * where a tap on the day runs something: a tap there runs nothing (`Activation.startsAmongRows`).
   */
  private _pointerAmongRows = false;
  /**
   * The event a browser handed the active press to while the finger was on something else,
   * which the press is read from instead (`_pressPath`). A browser that aims the click it
   * derives at the pointer-down's target aims it here, so the click is owed by this event.
   */
  private _pointerHandedTo: EventTarget | null = null;
  /** When a finger last came down on a day's heading, its lanes' names included. */
  private _headingTouched = -Infinity;
  /**
   * Whether the active press began on a link in an event's row (`open_links`). Such a press is
   * armed only to page, by a touch or pen swipe: it captures nothing, and ends in no tap and no
   * hold, so the browser follows the link wherever the finger stayed put.
   */
  private _pointerOnLink = false;
  /**
   * Until when the `touchend` of a finger that just opened the popover or the overlay is refused,
   * which keeps the mouse events and click a browser derives from it off that panel
   * (`_swallowTouchEnd`).
   */
  private _swallowTouchEndUntil = 0;
  /** Ends the ripple's press where the event that would end it never reaches `ha-card`. */
  private readonly _rippleRelease = new RippleRelease();
  /** The day the press under way is washing, so it can be unwashed however the press ends. */
  private _washedDay: Element | null = null;

  /**
   * Whether the card's own action of this kind would run: one is configured, and it is not
   * `add-event` on a card that can add neither an event nor a to-do now (`_addsOnDay`), `reset`
   * on a card with nothing a reset could ever undo (`_canReset`), `expand` where nothing folds: a layout
   * other than List, or no compact limits or heights (`hasCompactModeLimits`), nor `back` while
   * the card is being edited, when leaving the page would take the editor with it, nor `overlay`
   * then, which would open over the editor. Such an action is no action at all: no tab stop,
   * ripple or hold indicator promises what a press then refuses. The overlay's own card never
   * holds `overlay` (`OverlayV8.composeFullSize`).
   *
   * @param kind - Which of the card's actions
   * @returns Whether a press of that kind runs something
   */
  private _cardActionRuns(kind: 'tap' | 'hold'): boolean {
    const action = kind === 'hold' ? this.config.hold_action : this.config.tap_action;
    if (!action || action.action === 'none') return false;
    if (action.action === Constants.ADD_EVENT_ACTION) return this._addsOnDay;
    if (action.action === Constants.RESET_ACTION) return this._canReset;
    if (action.action === 'expand') return this.hasCompactModeLimits();
    if (action.action === Constants.BACK_ACTION || action.action === Constants.OVERLAY_ACTION) {
      return !this._isBeingEdited;
    }
    return true;
  }

  /**
   * Whether the card has a tap action to advertise to pointer and keyboard users.
   */
  private get _hasTapAction(): boolean {
    return this._cardActionRuns('tap');
  }

  /**
   * Whether the card has a hold action to advertise to pointer users.
   */
  private get _hasHoldAction(): boolean {
    return this._cardActionRuns('hold');
  }

  /**
   * The calendars a new event is not preselected in: those hidden by the filter or with the lane
   * their people share, and those with no entry left that these and the visibility conditions show.
   */
  private get _addEventHiddenIds(): ReadonlySet<string> {
    const verdicts = this._visibility;
    return Profiles.hiddenEntityIds(this.config.entities, this._hiddenNow, (entry) =>
      Visibility.configEntryHidden(entry as Types.EntityConfig | string, verdicts),
    );
  }

  /** The card's calendars a new event can be written to now, in configuration order. */
  private get _writableCalendars(): string[] {
    const unwritable = this._visibility.calendars.size
      ? [...this._failedEntities, ...this._visibility.calendars]
      : this._failedEntities;
    return AddEvent.writableCalendarIds(this.safeHass, this.config.entities, unwritable);
  }

  /**
   * Whether anything on the card may open Home Assistant's new-event dialog now: there is a
   * calendar to write to, and the card is not being edited, where nothing may write.
   */
  private get _canAddEvents(): boolean {
    return !this._isBeingEdited && this._writableCalendars.length > 0;
  }

  /**
   * Whether a list on the card the filter shows can take a new to-do, as `todos.js` counts once it
   * is here (backlog item 670). Never asked of a card without lists, which would open a session
   * for it.
   */
  private get _listsTakeTodos(): boolean {
    if (this._todoSetup.kind === 'none') return false;
    const chrome = this._todos?.chrome?.(this._todoHost);
    return (chrome?.shownCanAdd ?? chrome?.canAdd) === true;
  }

  /** Whether the add form can add something for a press on a day or the card: an event, or a to-do. */
  private get _addsOnDay(): boolean {
    return this._canAddEvents || (!this._isBeingEdited && this._listsTakeTodos);
  }

  /**
   * +'s name (spec §10.1): "Add event", "Add" where it adds a to-do too, "Add to-do" where it adds
   * to-dos alone, in `todos.js`'s words, as the form it opens names its title field. Home
   * Assistant's "Add item" only until `todos.js` is in, which the card's first draw waits for.
   *
   * @param todos - Whether it adds to-dos
   * @returns The name
   */
  private _addName(todos: boolean): string | undefined {
    if (!todos) return AddEvent.addEventLabel(this.safeHass);
    return this._writableCalendars.length > 0
      ? (this._haString('ui.common.add') ?? 'Add')
      : (this._todos?.chrome?.(this._todoHost).addText ??
          this._haString('ui.components.todo.item.add') ??
          'Add item');
  }

  /** What a press does on each place of a day now, in the one order every view follows. */
  private get _dayPresses(): DayPresses {
    return this._pressesWhere(() => this._addsOnDay);
  }

  /**
   * What a press on a day does here.
   *
   * @param canAdd - Whether an event or a to-do can be added
   * @param edited - Whether the card is being edited, where a press does nothing
   * @returns What each place on the day does
   */
  private _pressesWhere(canAdd: () => boolean, edited = this._isBeingEdited): DayPresses {
    return dayPresses({
      action: this.config.day_tap_action,
      written: 'day_tap_action' in this._rawConfig,
      canAdd,
      cardTaps: () => this._hasTapAction,
      fullSize: this.overlayFrame !== undefined,
      // Several days that a narrow card or its lanes leave room for one of still open theirs.
      alone:
        this.effectiveView === 'grid' &&
        (this._day.dayIsOpen || ViewConfig.layoutDays(this._fitConfig, 'grid') === 1),
      edited,
    });
  }

  /** The days Grid draws: the opened day alone, else as many as fit of those it is set to. */
  private get _drawnGridDays(): number {
    return this._day.dayIsOpen ? 1 : this._shownColumnCount || this._pages.viewDays;
  }

  /**
   * The day of Grid's whose week stands over it (backlog item 1040): the opened one, or Grid's own
   * where it is set to one and its days can be turned. As asked for, or while one of another week still
   * loads, the one drawn. Null where no single day is drawn.
   */
  private _weekDay(): Date | null {
    if (this._showsTodos || this.isInitialLoad || !this.safeHass) {
      return null;
    }
    const { dayAsked, dayDrawn } = this._day;
    const own = dayAsked ?? this._gridDay;
    // Days that slide say where they go as they set off, and stand there before its events are loaded.
    const asked = (own && this._gridRun.dayAhead) ?? own;
    if (!asked || !this._pages.pageLoads || this._gridRun.isOn(asked)) return asked;
    // Another week comes with its day, once that is loaded.
    const shown = dayDrawn ?? this._pages.pageRange(this._pages.pageShown).start;
    return this._week.sameWeek(asked, shown) ? asked : Dates.startOfDay(shown);
  }

  /**
   * Grid's own day, as asked for, where it is set to one and its days can be turned: the heading names
   * it as it names an opened one, so nothing else on the card has to. Null elsewhere.
   */
  private get _gridDay(): Date | null {
    if (
      this.effectiveView !== 'grid' ||
      this._day.dayIsOpen ||
      // Several days a narrow card has room for one of keep that one's date, which opens it.
      ViewConfig.layoutDays(this._fitConfig, 'grid') !== 1 ||
      !this._pages.wantsNavigation ||
      (this._pages.turnsByWeek && this._pages.weekWindow().days < 2)
    ) {
      return null;
    }
    return Dates.startOfDay(this._pages.pageRange(this._pages.pageRequested).start);
  }

  /** Has the week say the day the days slide to as they set off. */
  private _sayWeekDay(): void {
    const was = this._weekDrawn;
    const day = was && this._weekDay();
    if (!day || +day === +was) return;
    this._weekDrawn = day;
    this._drawWeek();
  }

  /** Shows another day in the place of the one under the week, as a page comes in. */
  private _showWeekDay(day: Date): void {
    if (this._day.dayIsOpen) this._day.slideToDay(day);
    else this._pages.slidePage(() => this._pages.goToPickedDate(Paging.pageKey(day)));
  }

  /** Draws the week over the day, between the header and the days, before anything is measured. */
  private _drawWeek(): void {
    const area = this.renderRoot.querySelector<HTMLElement>('.content-container');
    const day = this._weekDrawn;
    const focused = this._focusedInCard()?.closest('.week-row');
    // A part of its own, which only a card that shows one day has: everyone else's markup is as it was.
    if (area?.parentElement && (day || this._weekIn === area)) {
      this._weekIn = area;
      renderInto(
        day
          ? this._week.render(
              day,
              this._isBeingEdited,
              this._day.dayWeekdays,
              this._weekSlide.pages,
            )
          : nothing,
        area.parentElement!,
        { host: this, renderBefore: area },
      );
    }
    // A row that goes from under focus hands it to the day's date, which is back, or the heading.
    if (focused && !focused.isConnected) {
      focusDate(
        {
          focusCard: () => Render.focusCard(this.renderRoot.querySelector<HTMLElement>('ha-card')),
          renderRoot: () => this.renderRoot,
        },
        day?.getTime(),
      );
    }
    this._week.updated(day);
    this._weekSlide.drawn(day);
  }

  /** The day this render draws in Grid, where a week stands over it (`_weekDay`). */
  private _weekDrawn: Date | null = null;

  /** The days the week was last drawn before. */
  private _weekIn: HTMLElement | null = null;

  /**
   * What a press does where it landed on a day: on its date, on an hour, or on its empty space,
   * which is the day's own only in a wide month, unless it adds there or runs the author's action.
   *
   * @param hit - Where the press landed
   * @returns What it does; `card` where it is no press on the day
   */
  private _dayPressOn(hit: Activation.DayHit): DayPress {
    if (this._yearDays) return this._isBeingEdited ? 'card' : this._yearDayPress;
    const { date, space, hours } = this._dayPresses;
    if (hit.minute !== undefined || hit.allDay) return hours;
    if (hit.date) return date;
    const wholeDay = this.effectiveView === 'month' && !this._month.monthNarrow;
    return wholeDay || space === 'add' || space === 'forward' ? space : 'card';
  }

  /**
   * What a press on a day of a year does, a key's too: it opens the day, whatever a day's press does
   * elsewhere, since a day there is too small to add on or to run anything else from. It lists the day
   * only where the author has every day listed.
   */
  private get _yearDayPress(): 'open' | 'panel' {
    return this._dayPresses.date === 'panel' ? 'panel' : 'open';
  }

  /** The events of what is on screen, a year's own among them, hidden calendars left out. */
  private get _drawnEvents(): Types.CalendarEventData[] {
    return this._yearDrawn ? this._year.yearEvents() : this._shownEvents;
  }

  /** The same with what the calendar filter hides. */
  private get _heldEvents(): Types.CalendarEventData[] {
    return this._yearDrawn ? this._year.yearEvents(false) : this.events;
  }

  /** Whether what is on screen is a year drawn as a grid of days. */
  private get _yearDays(): boolean {
    return this._yearDrawn && this._year.yearHasDays;
  }

  /** What a wide month's days show of what a press on them does. */
  private get _monthDayPress(): MonthRender.MonthDayPress | undefined {
    const { date, space } = this._dayPresses;
    if (date === 'card') return undefined;
    return { opens: date === 'open', apart: space !== date };
  }

  /** Whether a press on a day's empty space, in any view, adds there or runs the author's action. */
  private get _daySpaceRuns(): boolean {
    const { space } = this._dayPresses;
    return space === 'add' || space === 'forward';
  }

  /**
   * How this render draws each day's date as a button, or undefined where a press on it is the
   * card's. Named as + is where it adds (`_addName`), by the day itself where it runs the author's
   * action, and by what it does and the day where it opens it.
   */
  private get _dayAddButtons(): Activation.DayAddButtons | undefined {
    const { date, space } = this._dayPresses;
    if (date === 'card') return undefined;
    if (date === 'open' || date === 'panel') {
      const { openDay } = Localize.getTranslations(this.effectiveLanguage);
      return {
        name: (day, said) =>
          `${openDay}, ${said ?? MonthRender.monthDayTitle(new Date(day), this.effectiveLanguage)}`,
        apart: space === 'add',
      };
    }
    return this._dayRunButton(date);
  }

  /**
   * A day's button that adds on it or runs the author's action.
   *
   * @param press - Which of the two
   * @returns The button
   */
  private _dayRunButton(press: DayPress): Activation.DayAddButtons {
    if (press !== 'add') return {};
    return {
      label: this._addName(this._listsTakeTodos) ?? AddEvent.UNLOCALIZED_ADD_EVENT_NAME,
    };
  }

  /**
   * Refetch once one of Home Assistant's dialogs reports that it saved a change, and tell
   * the other cards on the page.
   *
   * The write advances the page's write generation once, here, and every card refreshes for
   * that one number: this card directly, the others through the announcement. So a request
   * started before the save, which carries the old answer, is never joined, while the cards
   * refreshing for this save share one request per calendar set and window. Returns
   * nothing, deliberately: Home Assistant awaits this callback before it closes the dialog;
   * see `DialogUpdated`.
   *
   * Before any of them starts, every stored window holding a calendar the change may have
   * touched is marked due, because no card on the page refreshes a window it is not drawing:
   * home while this card is paged away, or a card on another view (`expireStoredCalendars`).
   *
   * @param changed - The calendars the change may have touched
   * @param shown - The Grid placeholder waiting for a replacement load, if any
   */
  private _refreshAfterWrite(
    changed: CalendarChanges.ChangedCalendars,
    shown?: NewShown,
  ): undefined {
    this._markHomeStaleIfAway();
    const hass = this.safeHass;
    EventUtils.expireStoredCalendars((ids) => CalendarChanges.touchesCalendars(changed, ids, hass));
    const writeGeneration = EventUtils.advanceWriteGeneration();
    if (shown) {
      shown.writeGeneration = writeGeneration;
      // Its block stands for what was written from here on, which Grid's to-dos make room for.
      this.requestUpdate();
    }
    void this.refreshEvents(writeGeneration);
    this._search?.calendarsChanged();
    this._yearWritten(changed);
    CalendarChanges.announceCalendarsChanged(this, changed, writeGeneration);
  }

  /**
   * Refetch when another card announces a change that may have touched a calendar this card
   * shows: one it names, or after a new event, any this card shows that accepts new events.
   *
   * The announcing card is skipped: it refreshed before it announced. Refreshes for the
   * announced write's generation, as the announcer did, so they can share its request.
   */
  private readonly _handleCalendarsChanged = (ev: Event): void => {
    const detail = (ev as CustomEvent<CalendarChanges.CalendarsChangedDetail>).detail;
    if (!detail || detail.source === this) return;

    const shownIds = this.config.entities.map((entity) =>
      typeof entity === 'string' ? entity : entity.entity,
    );
    if (CalendarChanges.concernsCalendars(detail, shownIds, this.safeHass)) {
      this._markHomeStaleIfAway();
      void this.refreshEvents(detail.writeGeneration);
      this._search?.calendarsChanged();
      this._yearWritten(detail.changed);
    }
  };

  /** Has Year ask the calendars a change may have touched again. */
  private _yearWritten(changed: CalendarChanges.ChangedCalendars): void {
    const ids = EventUtils.calendarEntityIds(this.config.entities);
    this._year.yearChanged(
      ids.filter((id) => CalendarChanges.touchesCalendars(changed, [id], this.safeHass)),
    );
  }

  /**
   * Remember that home's cached events may predate a calendar change, when the card is away
   * from home and so refreshes the page on screen instead. Other pages need nothing: the page
   * store drops what was fetched before a write.
   */
  private _markHomeStaleIfAway(): void {
    if (this._pages.pageRequested !== null || this._pages.pageShown !== null)
      this._homeStale = true;
  }

  /**
   * Opens the event popover on a tapped event.
   *
   * Refuses while the card is being edited. Events are not tap targets then, so nothing
   * should reach here; this is the last guard for anything that does, since the popover
   * edits and deletes events.
   *
   * @param event - The event
   * @param color - The accent it is drawn in
   * @param origin - Where the press was, for the popover to open beside
   */
  private readonly _openEventDetails = (
    event: Types.CalendarEventData,
    color: string | undefined,
    origin?: Feedback.PressOrigin,
  ): void => {
    if (this._isBeingEdited) {
      Logger.debug('Not opening the event popover while the card is being edited');
      return;
    }

    const params = this._detailsParams(event, color, origin);
    if (!params) return;
    this._openPopover(params, () => {
      const now = this._eventAsHeld(event);
      return now && this._detailsParams(now, color, origin);
    });
  };

  /**
   * An event as the card holds it by now, for a press that had to wait: it may have been changed,
   * or its calendar may be shown here no longer.
   *
   * @param event - The event's display copy, as it was pressed
   * @returns It with what its calendar says now, or undefined where the card shows it no longer
   */
  private _eventAsHeld(event: Types.CalendarEventData): Types.CalendarEventData | undefined {
    const target = Search.ringTargetOf(event);
    const now = this._drawnEvents.find((each) => Search.isRingTarget(each, target));
    return now && { ...event, ...now, _source: now._source ?? now };
  }

  /**
   * The popover's parameters for an existing event.
   *
   * @param event - The event
   * @param color - The accent it is drawn in
   * @param origin - Where the press was, for the popover to open beside
   * @returns The parameters, or undefined for a row that is no event of a calendar
   */
  private _detailsParams(
    event: Types.CalendarEventData,
    color: string | undefined,
    origin?: Feedback.PressOrigin,
  ): Omit<PopoverModel.PopoverParams, 'language' | 'hour24' | 'dark'> | undefined {
    const calendarId = event._entityId;
    const stored = EventDetails.buildDetailEntry(event);
    if (!calendarId || !stored) return undefined;

    const language = this.effectiveLanguage;
    const display = EventDetails.displayText(event, language);
    const locked = EventDetails.privateFields(event, language);
    // A private event's own words never reach the popover; see `privateEntry`.
    const entry = locked ? EventDetails.privateEntry(stored, display) : stored;
    const calendar = this._popoverCalendar(calendarId, color);
    const permissions = this._eventPermissions(event, entry);
    // Moving an event writes it to another calendar and deletes it from its own, so it is
    // offered where both are allowed, to the card's other calendars that accept new events.
    const moveTargets =
      permissions.canEdit && permissions.canDelete
        ? this._writableCalendars.filter((id) => id !== calendarId)
        : [];
    // A merged duplicate names every calendar it was drawn for, each in the accent its own entry
    // gives it, as the row's labels do (`resolveMergedLabels`).
    const mergedFrom = event._mergedFrom && event._mergedFrom.length > 1 ? event._mergedFrom : null;
    const merged = mergedFrom?.map(({ entityId, config }) =>
      this._popoverCalendar(
        entityId,
        EventUtils.getEntityAccentColorWithOpacity(
          entityId,
          this.config,
          undefined,
          { ...event, _entityId: entityId, _matchedConfig: config },
          EntityColors.entityColors(),
          this.hass,
        ),
      ),
    );
    // Each calendar's own copy opens on its own, to change or delete as that calendar allows
    // (backlog item 861).
    const copy = mergedFrom
      ? (id: string) =>
          this._copyParams(id, mergedFrom, merged?.find((each) => each.id === id)?.color, origin)
      : undefined;
    // Who it is for, as its row draws them in the view on screen (A43); a copy's, its own alone.
    const people = this._popoverPeople(event);
    return {
      mode: 'event',
      calendarId,
      entry,
      display,
      countsFrom: (id, title, notes) =>
        EventDetails.countedFrom(
          id === calendarId ? event : this._eventIn(event, id),
          title,
          notes,
        ),
      ...(locked && { private: { ...locked } }),
      color: calendar.color,
      calendars: [
        calendar,
        ...moveTargets.map((id) => {
          // Who the event would be for once moved there, as its row there would draw them.
          const moved = this._popoverPeople(this._eventIn(event, id));
          return { ...this._popoverCalendar(id), ...(moved && { people: moved }) };
        }),
      ],
      ...(merged && { merged, copy }),
      ...(people && { people }),
      ...(EventDetails.listsSeveralPlaces(event, language) && { severalPlaces: true }),
      ...permissions,
      anchor: origin,
      updated: (...ids) => this._refreshAfterWrite({ ids: ids.length ? ids : [calendarId] }),
      watch: (close) => this._watchOpenEvent(event, close),
      focusCard: () => Render.focusCard(this.renderRoot.querySelector<HTMLElement>('ha-card')),
    };
  }

  /** Closes the popover of each event open now, where a visibility condition hides that event. */
  private readonly _openEvents = new Set<() => void>();

  /**
   * Closes an event's popover once a visibility condition hides it from this viewer, or a calendar
   * it was merged from.
   *
   * @param event - The event
   * @param close - Closes its popover
   * @returns Stops watching, once the popover has closed
   */
  private _watchOpenEvent(
    event: Types.CalendarEventData,
    close: () => void,
  ): (() => void) | undefined {
    const held: ReadonlyArray<{ entityId?: string; config?: Types.EntityConfig }> =
      event._mergedFrom ?? [{ entityId: event._entityId, config: event._matchedConfig }];
    const hidden = () =>
      held.some(({ entityId, config }) => !!entityId && this._entryHiddenNow(entityId, config));
    if (hidden()) return undefined;
    const check = () => {
      if (hidden()) close();
    };
    this._openEvents.add(check);
    return () => {
      this._openEvents.delete(check);
      // Its row may have gone meanwhile, and focus with it: a year gives it to the next one.
      if (this._yearDrawn) this.requestUpdate();
    };
  }

  /**
   * Whether the conditions the card has now hide what an entry admitted: the card may have been
   * edited since. Read from its entry with the same conditions, else from every one its profile has
   * for that calendar.
   *
   * @param entityId - The calendar
   * @param admitted - The entry, as it was when it admitted an event
   * @returns True where it is hidden now
   */
  private _entryHiddenNow(entityId: string, admitted?: Types.EntityConfig): boolean {
    const key = (entry?: Types.EntityConfig) => JSON.stringify(entry?.visibility ?? null);
    const entries = this.config.entities.filter(
      (entry): entry is Types.EntityConfig =>
        typeof entry !== 'string' &&
        entry.entity === entityId &&
        entry._ownerId === admitted?._ownerId,
    );
    const same = entries.filter((entry) => key(entry) === key(admitted));
    const now = same.length > 0 ? same : entries;
    return (
      now.length > 0 && now.every((entry) => Visibility.configEntryHidden(entry, this._visibility))
    );
  }

  /**
   * The avatars an event's row draws ahead of its title, for the popover (A43), their colors read
   * out of the card's own custom properties as the popover's calendar colors are. Asked only of an
   * event whose calendar draws its profile's avatar (`show_avatar`, `avatar: none`), so a card that
   * draws none, an upgraded one among them, reads nothing more of Home Assistant.
   *
   * @param event - The event
   * @returns The avatars, or undefined where its row draws none
   */
  private _popoverPeople(event: Types.CalendarEventData): AvatarData[] | undefined {
    const drawsAvatar = [
      event._matchedConfig,
      ...(event._mergedFrom ?? []).map((each) => each.config),
    ].some(
      (each) =>
        each?._ownerId !== undefined &&
        each.show_avatar !== false &&
        this.config._profiles?.profiles.find((profile) => profile.id === each._ownerId)?.avatar !==
          'none',
    );
    if (!drawsAvatar) return undefined;
    return Presentation.eventAvatars(
      event,
      this.effectiveConfig,
      this.effectiveLanguage,
      this.hass,
    )?.map((each) => (each.color ? { ...each, color: this._resolvedColor(each.color) } : each));
  }

  /**
   * An event as it would be once moved to another calendar: held by that calendar's first entry
   * alone.
   *
   * @param event - The event
   * @param calendarId - The calendar it would move to
   * @returns The event there
   */
  private _eventIn(event: Types.CalendarEventData, calendarId: string): Types.CalendarEventData {
    const entry = this.config.entities.find(
      (each): each is Types.EntityConfig => typeof each !== 'string' && each.entity === calendarId,
    );
    return { ...event, _entityId: calendarId, _matchedConfig: entry, _mergedFrom: undefined };
  }

  /**
   * One calendar's own copy of a merged duplicate, as a press on its name in the row's details
   * opens it (backlog item 861).
   *
   * Looked up again in what the card holds now, by its calendar, uid and occurrence, so it opens
   * with what the calendar holds since the row was drawn. Where it cannot be found there, or its
   * calendar is failing to load now, it opens as the row was drawn, read-only, since saving that
   * would write over whatever the calendar holds now. Its move targets leave out every calendar
   * that holds the event already, in this row, another lane or behind the filter: a move there
   * would leave that calendar two copies, which a merge then draws as one.
   *
   * @param calendarId - The calendar whose copy to open
   * @param mergedFrom - The calendars the row was merged from, each with its copy
   * @param color - The accent the row's details name the calendar in
   * @param origin - Where the press was that opened the row's details
   * @returns The copy's details, or undefined where the row holds no copy of that calendar
   */
  private _copyParams(
    calendarId: string,
    mergedFrom: ReadonlyArray<Types.MergedCalendar>,
    color: string | undefined,
    origin?: Feedback.PressOrigin,
  ): PopoverModel.PopoverParams | undefined {
    const drawn = mergedFrom.find((calendar) => calendar.entityId === calendarId)?.copy;
    if (!drawn) return undefined;
    const stored = (event: Types.CalendarEventData) => event._source ?? event;
    const at = (edge: Types.CalendarEventData['start'] | undefined) =>
      edge?.dateTime ? String(Zone.parse(edge.dateTime).getTime()) : (edge?.date ?? '');
    const was = stored(drawn);
    const candidates =
      was.uid && !this._isKept(drawn)
        ? this._heldEvents.filter((event) => {
            const now = stored(event);
            return (
              event._entityId === calendarId &&
              now.uid === was.uid &&
              (now.recurrence_id ?? '') === (was.recurrence_id ?? '')
            );
          })
        : [];
    // An integration may return every occurrence of a series under one uid and no recurrence id,
    // so where several answer, the start tells them apart; none that matches it opens read-only.
    const fresh =
      candidates.length === 1
        ? candidates[0]
        : candidates.find((event) => at(stored(event).start) === at(was.start));
    const own = fresh ?? drawn;
    const params = this._detailsParams(own, color, origin);
    if (!params) return undefined;
    const key = (event: Types.CalendarEventData) => {
      const source = stored(event);
      return JSON.stringify([source.summary ?? '', at(source.start), at(source.end)]);
    };
    const shared = key(own);
    const holding = new Set([
      ...mergedFrom.map((calendar) => calendar.entityId),
      ...this._heldEvents.filter((event) => key(event) === shared).map((event) => event._entityId),
    ]);
    return this._dialogParams({
      ...params,
      ...(!fresh && { canEdit: false, canDelete: false }),
      calendars: params.calendars.filter(
        (calendar) => calendar.id === calendarId || !holding.has(calendar.id),
      ),
    });
  }

  /**
   * Whether an event may be changed and deleted from this card: what its calendar supports,
   * narrowed by the card's own say (`detailPermissions`).
   *
   * @param event - The rendered event
   * @param entry - The event as stored
   * @returns The two permissions
   */
  private _eventPermissions(
    event: Types.CalendarEventData,
    entry: EventDetails.DetailEntry,
  ): { canEdit: boolean; canDelete: boolean } {
    return EventDetails.detailPermissions(this.safeHass, event, entry, {
      allowEdit: this.config.allow_event_edit !== false,
      allowDelete: this.config.allow_event_delete !== false,
      failedEntities: this._isKept(event) ? [event._entityId!] : [],
    });
  }

  /**
   * Opens the event popover through Home Assistant's dialog manager, which puts it above the
   * whole page, closes it on Back and gives focus back afterwards.
   *
   * @param params - The popover's parameters, without what every popover shares
   * @param again - The parameters for a press that had to wait, from those it was made with; undefined
   *   where what was pressed is gone
   */
  private _openPopover(
    params: Omit<PopoverModel.PopoverParams, 'language' | 'cardLanguage' | 'hour24' | 'dark'>,
    again: (held: typeof params) => typeof params | undefined = (held) => held,
  ): void {
    const above = this._openingAbove;
    this._openingAbove = undefined;
    const whole = (all: typeof params) =>
      this._dialogParams({
        ...all,
        ...(above && { attach: (close: () => void) => above.opened(close) }),
      });
    this._edits.refuseLiftingTouch();
    this._showDialog(
      DialogNames.EVENT_POPOVER_TAG,
      whole(params),
      () => {
        params.todo?.dispose();
        params.shared?.todo.dispose();
        params.closed?.();
      },
      () => {
        const now = again(params);
        return now && whole(now);
      },
    );
    Logger.debug(`Opened the event popover for ${params.calendarId}`);
  }

  /**
   * The popover's parameters with what every popover of this card shares: the languages, the
   * clock, the minute step, light or dark, and the answers to the pointer.
   *
   * @param params - The popover's own parameters
   * @returns Everything the popover opens with
   */
  private _dialogParams(
    params: Omit<PopoverModel.PopoverParams, 'language' | 'cardLanguage' | 'hour24' | 'dark'>,
  ): PopoverModel.PopoverParams {
    const hass = this.safeHass;
    return {
      ...params,
      language: hass?.locale?.language ?? this._language ?? 'en',
      cardLanguage: this.effectiveLanguage,
      hour24: FormatUtils.resolveTimeFormat24h(this.config, hass),
      twoDigitHours: Boolean(this.effectiveConfig.time_two_digit_hours),
      minuteStep: this.config.minute_step,
      dark: this._panelsDark(),
      datePickerCalendar: () => this._datePickerCalendar(),
      ...this._panelFeedback,
    };
  }

  /**
   * Runs what a press opens with the dialogs, which come in a file of their own
   * (`utils/dialogs-loader.ts`): at once where the page has it, as it has soon after the card first
   * drew. Until then the press waits, on what was pressed, and opens once the file is in. It is let
   * go once the user does anything else (`watchPick`), the card leaves the page or is given another
   * configuration, and it opens nothing where the card is being edited by then.
   *
   * @param open - Opens it; told whether it waited, since what was pressed may be gone by then
   * @param dropped - Lets go of what the press holds, where it never opens
   * @param pressed - What was pressed, or a point on it
   * @returns Whether the press waits
   */
  private _withDialogs(
    open: (dialogs: DialogsLoader.Dialogs, waited: boolean) => void,
    dropped: () => void,
    pressed: Element | { readonly x: number; readonly y: number } | undefined,
  ): boolean {
    let mark: Element | null | undefined;
    let wash: Animation | undefined;
    let stopWatch: (() => void) | undefined;
    const settled = () => {
      stopWatch?.();
      this._dropWaitingPress = undefined;
      mark?.removeAttribute('aria-busy');
      wash?.cancel();
    };
    const letGo = DialogsLoader.withDialogs(import.meta.url, {
      open: (dialogs) => {
        settled();
        if (this._isBeingEdited) dropped();
        else open(dialogs, stopWatch !== undefined);
      },
      dropped: () => {
        settled();
        dropped();
      },
      failed: () => {
        settled();
        dropped();
        const { loadFailed } = Localize.getTranslations(this.effectiveLanguage);
        this._notify({ text: `${loadFailed} ${DialogsLoader.DIALOGS_FILE}`, failed: true });
      },
    });
    if (!letGo) return false;
    this._dropWaitingPress = letGo;
    stopWatch = watchPick(this, letGo);
    mark =
      pressed instanceof Element
        ? pressed
        : pressed &&
          this.shadowRoot
            ?.elementFromPoint?.(pressed.x, pressed.y)
            ?.closest('button, [role="button"], [role="gridcell"]');
    mark?.setAttribute('aria-busy', 'true');
    // Still pressed, as far as anybody can see.
    if (this._panelFeedback.feedback?.press !== false) {
      const pressedIn = { boxShadow: 'inset 0 0 0 100vmax rgba(128, 128, 128, 0.2)' };
      wash = mark?.animate?.(pressedIn, { duration: 1, fill: 'both' });
      wash?.finished?.catch(() => undefined);
    }
    return true;
  }

  /**
   * Asks Home Assistant to open one of the card's dialogs, as its own `show-dialog` event does,
   * once the dialogs are there ({@link _withDialogs}).
   *
   * @param tag - The dialog's element name
   * @param params - What its `showDialog` receives
   * @param dropped - Lets go of what the parameters hold, where it never opens
   * @param again - The parameters once more, for a press that had to wait; undefined where what was
   *   pressed is gone
   */
  private _showDialog(
    tag: string,
    params: {
      readonly anchor?: Feedback.PressOrigin;
      readonly from?: Overlay.OverlayParams['from'];
    },
    dropped: () => void = () => undefined,
    again: () => typeof params | undefined = () => params,
  ): void {
    this._withDialogs(
      (_dialogs, waited) => {
        const dialogParams = waited ? again() : params;
        if (!dialogParams) return dropped();
        const showDialog = new Event('show-dialog', { bubbles: true, composed: true });
        (showDialog as Event & { detail?: unknown }).detail = {
          dialogTag: tag,
          dialogImport: () => customElements.whenDefined(tag),
          // The dialog's own (`day-history.ts`), but over one of Home Assistant's, which steps back
          // from every entry of the dialog it comes to.
          addHistory: Boolean((history.state as { dialog?: unknown } | null)?.dialog),
          // Only where a card waits for it to close. Not listed, so nobody who copies or prints what a
          // dialog opens with walks the whole card.
          dialogParams: !this._tellsDialogs
            ? dialogParams
            : Object.defineProperty(dialogParams, 'opener', { value: this, configurable: true }),
        };
        this.dispatchEvent(showDialog);
      },
      dropped,
      params.anchor ?? params.from,
    );
  }

  /**
   * A calendar as the popover names it: by its name on this card (`CalendarNames`), and its
   * accent resolved to a color that means something outside the card, where the popover is
   * drawn.
   *
   * @param id - The calendar
   * @param color - Its accent where the caller has it already, else the card's for it
   * @returns The calendar
   */
  private _popoverCalendar(id: string, color?: string): PopoverModel.PopoverCalendar {
    const accent =
      color ??
      EventUtils.getEntityAccentColorWithOpacity(
        id,
        this.config,
        undefined,
        undefined,
        EntityColors.entityColors(),
        this.hass,
      );
    return {
      id,
      name: CalendarNames.calendarName(id, this.config, this.safeHass),
      color: this._resolvedColor(accent),
    };
  }

  /**
   * A color with the card's own custom properties read out of it, since the popover is drawn
   * outside the card where they are not defined. Theme variables stay as they are: they mean
   * the same everywhere on the page.
   *
   * @param color - A color as the card draws it
   * @returns The same color for use outside the card
   */
  private _resolvedColor(color: string): string {
    const style = getComputedStyle(this);
    let resolved = color;
    for (let depth = 0; depth < 3 && /var\(--calendar-card-/.test(resolved); depth++) {
      resolved = resolved.replace(
        /var\((--calendar-card-[\w-]+)(?:,\s*([^()]*))?\)/g,
        (_match, name: string, fallback?: string) =>
          style.getPropertyValue(name).trim() || fallback?.trim() || 'var(--primary-color)',
      );
    }
    return resolved;
  }

  /**
   * Whether a tap on an event runs something of its own: `event_tap_action` opens the event's
   * details, or is one of Home Assistant's actions, run with the event's fields filled in.
   *
   * `none` and the card's own actions read as nothing (`eventActionKind`): the events stay what
   * they are by default, and a tap on one is a tap on the card. A bare `event_tap_action:` in
   * YAML is `null`, which reads the same way.
   */
  private get _eventTapRuns(): boolean {
    return EventActions.eventActionKind(this.config.event_tap_action) !== 'none';
  }

  /**
   * Whether a hold on an event runs something of its own, read like `_eventTapRuns`: anything
   * else leaves a hold on an event to the card's `hold_action`.
   */
  private get _eventHoldRuns(): boolean {
    return EventActions.eventActionKind(this.config.event_hold_action) !== 'none';
  }

  /** Whether a hold on an event runs anything: its own, else the card's. */
  private get _holdsEvents(): boolean {
    return this._eventHoldRuns || this._hasHoldAction;
  }

  /**
   * Whether Home Assistant is drawing the card for someone editing a dashboard: in the card
   * editor's live preview (`preview`), or on a dashboard in edit mode (`editMode`).
   *
   * Nothing drawn there may write to a calendar. A press meant to try the configuration or
   * to arrange the dashboard would otherwise open a dialog whose Save writes a real event.
   */
  private get _isBeingEdited(): boolean {
    return this.preview || this.editMode;
  }

  /**
   * Whether events are targets of their own: a tap or a hold on one runs an action of its own,
   * and the card is not being edited. While it is, events render and behave as they do with
   * both off. A target is a button, reached by the keyboard, whichever of the two it has.
   */
  private get _eventsActivatable(): boolean {
    return (this._eventTapRuns || this._eventHoldRuns) && !this._isBeingEdited;
  }

  /**
   * Runs an event's own action for a tap or a hold: `event_tap_action` or `event_hold_action`.
   *
   * `details` opens the event's details. One of Home Assistant's actions goes to Home Assistant
   * with the event's fields filled in (`fillEventAction`), and with the event's calendar as its
   * entity, so `more-info` opens the calendar of the event pressed rather than the card's
   * first. An action that names an entity of its own keeps it.
   *
   * @param target - The event and the accent color it is drawn in
   * @param gesture - Whether the event was tapped or held
   * @param origin - Where the press was, for the cue while the dialog loads
   */
  private _runEventAction(
    { event, color }: Activation.EventTapTarget,
    gesture: 'tap' | 'hold',
    origin?: Feedback.PressOrigin,
  ): void {
    const action =
      gesture === 'hold' ? this.config.event_hold_action : this.config.event_tap_action;
    const kind = EventActions.eventActionKind(action);
    if (kind === 'details') {
      Logger.debug(`Executing event ${gesture} action: details`);
      this._openEventDetails(event, color, origin);
      return;
    }
    if (kind !== 'forward' || !action || this._isBeingEdited) return;

    const filled = EventActions.fillEventAction(
      action,
      EventActions.eventFields(event, this.effectiveLanguage),
    );
    if (!filled) {
      Logger.warn(
        `Not running event ${gesture} action: it puts an event's text outside its data or URL query, or its URL would not open over http or https`,
      );
      return;
    }
    Actions.fireHassAction(
      this,
      { entity: event._entityId, [`${gesture}_action`]: filled },
      gesture,
    );
    Logger.debug(`Delegated event ${gesture} action (${filled.action}) to HA native handler`);
  }

  /**
   * The action a press on an event runs in the Day Panel: a tap its tap where it has one, else its
   * hold (`_activate`); a hold its hold where it has one, else the card's (`_runEventHold`).
   *
   * @param gesture - A tap or a hold
   * @returns The action, as configured
   */
  private _eventPressAction(gesture: 'tap' | 'hold'): Types.ActionConfig | undefined {
    if (gesture === 'hold') {
      return this._eventHoldRuns ? this.config.event_hold_action : this.config.hold_action;
    }
    return this._eventTapRuns ? this.config.event_tap_action : this.config.event_hold_action;
  }

  /**
   * The Day Panel that the popover about to open opens above (`_runAbove`), which takes it along
   * as it closes; the popover's opener (`_openPopover`) takes it.
   */
  private _openingAbove?: DayPanel.DayPanelStack;

  /**
   * Runs what a press in the Day Panel runs above the panel (backlog item 604), so the popover it
   * opens, if any, is the panel's to close as it closes (`_openPopover`). What runs in place, or
   * opens a dialog of Home Assistant's, runs as it would anywhere.
   *
   * @param stack - What the panel hands, where it runs above it
   * @param run - The press's action
   */
  private _runAbove(stack: DayPanel.DayPanelStack | undefined, run: () => void): void {
    this._openingAbove = stack;
    try {
      run();
    } finally {
      this._openingAbove = undefined;
    }
  }

  /**
   * Runs what a hold on an event runs, as pointer-up does: the event's own hold where one runs,
   * else the card's. For a hold that ends elsewhere than on the card, in the day panel.
   *
   * @param target - The event and the accent color it is drawn in
   * @param origin - Where the press was, for the cue while the dialog loads
   * @param day - The day the event was held on, which the card's `overlay` opens on and its
   *   `add-event` adds on where no context names one
   * @param context - Where it was held, which the card's `add-event` starts the new event on
   * @param form - The form `add-event` opens: a press's, or the Day Panel's as its + does
   */
  private _runEventHold(
    target: Activation.EventTapTarget,
    origin?: Feedback.PressOrigin,
    day?: number,
    context?: Activation.DayHit,
    form?: AddForm,
  ): void {
    if (this._eventHoldRuns) {
      this._runEventAction(target, 'hold', origin);
    } else if (this._hasHoldAction) {
      Logger.debug('Executing hold action');
      Actions.handleAction(
        this,
        this.config,
        'hold',
        this._cardActions(context, origin, day, form),
        this._shownEntries,
      );
    }
  }

  /**
   * The tappable event an input event started on, or undefined.
   *
   * Read from the composed path rather than the target, because a pointer-down's target is
   * whatever leaf of the event's content the pointer hit. Undefined whenever events are not
   * tap targets, so a render still showing the previous configuration cannot act on it.
   *
   * @param ev - A pointer or mouse event dispatched to `ha-card` or inside it
   * @param path - The path to read, where not the event's own (`_pressPath`)
   * @returns The event's element and tap target, or undefined
   */
  private _eventTapAt(
    ev: Event,
    path: ReadonlyArray<EventTarget> | undefined = this._pathOf(ev),
  ): Activation.EventTapHit | undefined {
    if (!this._eventsActivatable || !path) return undefined;
    return Activation.findEventTap(path, ev.currentTarget);
  }

  /**
   * An input event's composed path, where it has one: unit stubs may not.
   *
   * @param ev - Any input event
   * @returns Its composed path, or undefined
   */
  private _pathOf(ev: Event): ReadonlyArray<EventTarget> | undefined {
    return typeof ev.composedPath === 'function' ? ev.composedPath() : undefined;
  }

  /**
   * The path a pointer-down is read from, whether it may lift the event it is on, and the event
   * the browser handed it to where that is not the event it is read from.
   *
   * Chromium's touch adjustment hands a finger's pointer-down to a tap target near the finger
   * when it finds none under it, and keeps the finger's own position. It never counts an empty
   * grid slot as one, since the card hears every press on `ha-card`, so a finger within about
   * 10 to 16 px of an event's edge reached the card as a press on that event, and a hold there
   * meant to draw lifted the event and dragged it (backlog item 195). Only a touch in a grid is
   * checked; a mouse and a pen are read as they come. Where a tap on a slot adds an event and
   * what lies under the finger (`Activation.elementUnder`) is a slot or another event, the press
   * is read from there, and draws or adds there. Elsewhere the browser's choice stands, so a tap
   * just beside an event still opens it, but such a press never lifts the event: a move follows
   * a finger that is on it.
   *
   * @param ev - A pointer-down on `ha-card`
   * @returns The path, whether it may lift an event, and the event handed to; undefined where
   *   the pointer-down has no path
   */
  private _pressPath(
    ev: PointerEvent,
  ): { path: ReadonlyArray<EventTarget>; lifts: boolean; handedTo?: EventTarget } | undefined {
    const path = this._pathOf(ev);
    if (path && ev.pointerType === 'touch' && this._yearDays) return this._yearPressPath(ev, path);
    const beside = path && ev.pointerType === 'touch' && this._besideDatePath(ev, path);
    if (beside) return beside;
    if (!path || ev.pointerType !== 'touch' || this.effectiveView !== 'grid') {
      return path && { path, lifts: true };
    }
    const hit = Activation.findEventTap(path, ev.currentTarget);
    if (!hit) return { path, lifts: true };
    const point = { x: ev.clientX, y: ev.clientY };
    const under = Activation.elementUnder(this.renderRoot, point);
    if (under === undefined || (under && (hit.element as Node).contains(under))) {
      return { path, lifts: true };
    }
    const own = under ? Activation.composedPathOf(under) : [];
    const laneHit = () => Activation.findDayHit(own, ev.currentTarget, point);
    const targetUnder =
      this._dayPresses.hours !== 'card'
        ? (Activation.findEventTap(own, ev.currentTarget) ?? laneHit())
        : // Where a tap on a day runs nothing, the card's own `add-event` still adds a to-do in a
          // list's own lane.
          this._lanes.hasListLanes && this._cardAddsTodoIn(laneHit());
    Logger.debug(
      `A touch reached an event it is not on; ${targetUnder ? 'reading it from under the finger' : 'it lifts nothing'}`,
    );
    return targetUnder ? { path: own, lifts: true, handedTo: hit.element } : { path, lifts: false };
  }

  /**
   * The same around a day's date, where that opens the day and the rest of it adds: a finger beside
   * the date that a browser hands to an event under the heading, or to another day's date, adds on
   * the day it is on. One handed to its own day's date opens it still, since a date is small.
   *
   * @param ev - A finger's pointer-down on `ha-card`
   * @param path - Its composed path
   * @returns Where to read it from, or undefined where the browser's choice stands
   */
  private _besideDatePath(
    ev: PointerEvent,
    path: ReadonlyArray<EventTarget>,
  ): { path: ReadonlyArray<EventTarget>; lifts: boolean; handedTo: EventTarget } | undefined {
    if (this._dayPresses.space !== 'add') return undefined;
    const card = ev.currentTarget;
    const event = Activation.findEventTap(path, card);
    const date = event ? undefined : Activation.findDayAdd(path, card);
    const handedTo = event?.element ?? date?.element;
    if (!handedTo) return undefined;
    const point = { x: ev.clientX, y: ev.clientY };
    const under = Activation.elementUnder(this.renderRoot, point);
    if (!under || (handedTo as Node).contains(under)) return undefined;
    const own = Activation.composedPathOf(under);
    const day = Activation.findDayHit(own, card, point);
    if (!day || Activation.findDayAdd(own, card)) return undefined;
    const another = date
      ? date.timestamp !== day.timestamp
      : Activation.startsOnDate(own, card, true);
    return another ? { path: own, lifts: true, handedTo } : undefined;
  }

  /**
   * The same in a year, whose days are small and whose short months end in empty space: a finger that
   * a browser hands to a day near it, but which is on none or on another, is read from where it is.
   */
  private _yearPressPath(
    ev: PointerEvent,
    path: ReadonlyArray<EventTarget>,
  ): { path: ReadonlyArray<EventTarget>; lifts: boolean; handedTo?: EventTarget } {
    const [handedTo] = path;
    const under =
      Activation.monthCellOn(handedTo) === undefined
        ? undefined
        : Activation.elementUnder(this.renderRoot, { x: ev.clientX, y: ev.clientY });
    return !under || (handedTo as Node).contains(under)
      ? { path, lifts: true }
      : { path: Activation.composedPathOf(under), lifts: true, handedTo };
  }

  /**
   * Card width in CSS pixels, as most recently measured.
   */
  private _measuredWidthPx: number | null = null;

  /**
   * Card width as the observer last reported it, which is what the switcher's words follow: the
   * action row spans the card beside a docked sidebar too, so it is planned at this in every
   * layout, in the To-dos view and with `◧` open or closed (spec §6.2, backlog item 617).
   *
   * Set from the observer's own callback rather than after the settle delay the view fit
   * waits for: the browser delivers that callback after layout and before paint, and the
   * update it requests runs in the microtask straight after, so the first frame painted
   * already has the right controls. The settle delay would paint the wrong ones first.
   * Null until a width arrives, so a card that is never measured draws icons, and the narrowest
   * start group (`_startFold`): the smallest row it has.
   */
  private _toolbarWidthPx: number | null = null;

  /**
   * The width at which the action row, with the switcher's words, last did not fit on one line,
   * and what it held. See `_syncToolbarLabelFit`.
   */
  private _toolbarLabelsOverflowed: { widthPx: number; signature: string } | null = null;

  /**
   * The toolbar width from which the month heading fits in full beside the arrows, and what that
   * width depends on. See `_syncMonthFit`.
   */
  private _monthFit: {
    signature: string;
    fullFromPx: number;
    fits?: number[];
    spares?: number[];
  } | null = null;

  /** The same for the last few of what that depends on, for a view that is gone back to. */
  private readonly _monthFits = new Map<string, NonNullable<CalendarCardPro['_monthFit']>>();

  /**
   * Fingerprint of the configuration last set, which keys this device's remembered view.
   * See `utils/view-choice.ts`. Always null for the overlay's card, which keys nothing there, so
   * every path that reads or writes the device's choice passes it by.
   */
  private _configFingerprint: string | null = null;

  /**
   * This card as its device's choices see it (`utils/device-choices.ts`), under the same key as
   * `_configFingerprint`; null where it remembers nothing, as in the overlay.
   */
  private _choosing: DeviceChoices.ChoosingCard | null = null;

  /**
   * The card its layouts, modes and numbers are remembered with, and whether as full size's, which
   * are its own; null where nothing is.
   */
  private _layoutsOf: { card: DeviceChoices.ChoosingCard; full: boolean } | null = null;

  /** Fingerprint of the configuration last set on the overlay's card (`_adoptOverlayChoice`). */
  private _overlayFingerprint: string | null = null;

  /**
   * The configuration as Home Assistant last handed it to `setConfig`, before defaults are merged
   * in, in the form the views read (`config/v8/runtime.ts`).
   */
  private _rawConfig: Readonly<Record<string, unknown>> = {};
  /**
   * The same in v8's shape (`config/v8/migrate.ts`), upgraded once per configuration: what the
   * overlay builds its card's from (`_openOverlay`), and what this device's choices are kept under
   * (`_choosing`).
   */
  private _upgrade: UpgradeV8.Upgrade = { config: {} };
  private _futureConfig?: Pick<Types.Config, 'language'>;

  /** `todos.js`'s runtime, once a card with lists has loaded it; `null` once it was refused. */
  private _todos?: TodoRuntime | null;
  private _todoInstall?: Promise<void>;
  private _todoLoadTimer?: ReturnType<typeof setTimeout>;
  private _todoLoadTimedOut = false;

  /**
   * Settles once every part the first draw waits for is in or refused, or `FIRST_PAINT_HOLD` has
   * passed: `todos.js` on a card with lists, `year.js` on one that opens in Year, and the language's file on a card in any language
   * the card does not hold (`scheduleUpdate`). Undefined once it is drawn, and on a card that
   * waits for nothing.
   */
  private _firstPaintHold?: Promise<void>;
  /** Ends `_firstPaintHold` at once, whatever it still waits for. */
  private _releaseFirstPaint?: () => void;
  /** The parts `_firstPaintHold` still waits for. */
  private readonly _firstPaintWaits = new Set<FirstPaintPart>();
  /**
   * When the first hold began plus `FIRST_PAINT_HOLD`: a hold begun again before the first draw,
   * for a language only a late `hass` named, waits no longer than the first would have.
   */
  private _firstPaintDeadline?: number;
  /**
   * What changed before a first draw the card skipped off the page (`shouldUpdate`), with each
   * property's value before the first change, asked for again once it connects.
   */
  private _undrawnChanges?: PropertyValues;
  /** The language whose file the card last asked for, so it asks once per language. */
  private _languageAsked = '';
  /** The language whose file's arrival already redraws the card, so it is listened for once. */
  private _languageAwaited = '';
  /** True while the card keeps drawing in its last language until the next one's file is in. */
  private _languagePending = false;
  /** The language `_wantedLanguage` last resolved, and from which `hass` and `language:`. */
  private _wanted?: { hass?: Types.Hass; option?: string; language: string };

  /** What the card's to-do lists ask for (`TodoConfig.resolveTodoSetup`); none without lists. */
  private _todoSetup: TodoConfig.TodoSetup = TodoConfig.NO_TODOS;

  /** True while the To-dos view shows in the calendar's place (spec §8.2). */
  private _todosShown = false;
  private _returnFocusFromTodos = false;

  /** `ha-card`'s height, held while the To-dos view shows in an intrinsic host (spec §7.9). */
  private _todoHold: number | null = null;

  /**
   * Whether a mixed card that started on the To-dos view takes the cold start's height: nothing
   * was measured yet. Its first switch to a layout releases it (spec §7.9).
   */
  private _todoCold = false;

  /** A to-do-only card's chrome, all but its body, which its floor adds 360 px to (spec §7.9). */
  private _todoChromePx = 0;

  /**
   * This card as the to-do surfaces reach it. In the overlay it owns nothing of its own: its
   * check-offs belong to the card that opened it (spec §8.6, §13.1).
   *
   * @returns The host
   */
  private _makeTodoHost(): TodoHost {
    const ownId = String((todoHosts += 1));
    const opener = () => this.overlayFrame?.todos?.openerCardId;
    const openersDrafts = () => this.overlayFrame?.todos?.draftOwner;
    const ownDrafts = {};
    return {
      get cardId() {
        return opener() ?? ownId;
      },
      get ownsCheckoffs() {
        return opener() === undefined;
      },
      get draftOwner() {
        return openersDrafts() ?? ownDrafts;
      },
      hass: () => this.hass,
      setup: () => this._todoSetup,
      config: () => this._todoConfig,
      configKey: () => this._configFingerprint ?? this._overlayFingerprint,
      frame: () => this.overlayFrame?.todos,
      templateColor: (value) => TemplateValues.colorOf(value, this.hass),
      templateVersion: () => this._templateVersion,
      language: () => this.effectiveLanguage,
      hour24: () => FormatUtils.resolveTimeFormat24h(this.config, this.safeHass),
      twoDigitHours: () => Boolean(this.effectiveConfig.time_two_digit_hours),
      showLabels: () => this.effectiveConfig.show_labels !== false,
      width: () => this._cardWidthPx,
      inert: () => this._isBeingEdited,
      fillsHeight: () => this._todoFills,
      root: () => this.shadowRoot,
      stored: (members) =>
        this._choosing === null
          ? {}
          : DeviceChoices.chosenTodos(
              DeviceChoices.chosenOn(this._choosing)?.choices ?? {},
              members,
            ),
      store: (patch) => {
        if (patch.sidebarMode && !this._isBeingEdited) this._heldSidebarMode = patch.sidebarMode;
        if ('sidebarList' in patch && !this._isBeingEdited) {
          this._heldSidebarList = patch.sidebarList ?? null;
        }
        this._storeTodoChoice(patch);
      },
      heldSidebarMode: () => this._heldSidebarMode,
      holdSidebarMode: (mode) => {
        this._heldSidebarMode = mode;
      },
      heldSidebarList: () => this._heldSidebarList,
      holdSidebarList: (key) => {
        this._heldSidebarList = key;
      },
      openPopover: (session, anchor) => this._openTodoPopover(session, anchor),
      openDatePicker: (field, value, pick, didClose, openerRect, keyboard) =>
        this._openFieldPicker(field, didClose, ({ openDateFieldPicker }) =>
          openDateFieldPicker(field, value, {
            ...this._fieldPickerLook(),
            calendar: this._datePickerCalendar(),
            openerRect,
            keyboard,
            pick,
            didClose,
          }),
        ),
      openTimePicker: (field, value, ask, pick, didClose, openerRect, keyboard) =>
        this._openFieldPicker(field, didClose, ({ openTimeFieldPicker }) =>
          openTimeFieldPicker(field, value, {
            ...this._fieldPickerLook(),
            ...ask,
            hour24: FormatUtils.resolveTimeFormat24h(this.config, this.safeHass),
            twoDigitHours: Boolean(this.effectiveConfig.time_two_digit_hours),
            minuteStep: this.config.minute_step,
            openerRect,
            keyboard,
            pick,
            didClose,
          }),
        ),
      addsEvents: () => this._canAddEvents,
      openShared: (add, day, anchor) =>
        this._openCreateEventDialog(
          AddEvent.newEventTimesOn(day.getTime()),
          anchor instanceof HTMLElement ? originOf(anchor) : undefined,
          false,
          undefined,
          add,
        ),
      requestUpdate: () => this._repaintInPlace(),
      announce: (text) => {
        this._todoStatus = document.createTextNode(text);
        this._repaintInPlace();
      },
      panelAnnouncement: (anchor) => {
        const panel = this._dayPanel;
        return panel && anchor.getRootNode() === panel.root() ? panel.announce : undefined;
      },
      focusTarget: () => this,
      firstDayOfWeek: () => this._firstDayOfWeek,
      weekendDays: () => FormatUtils.getWeekendDays(this.hass),
      hiddenLists: () => {
        const lists = new Set(this._todoSetup.lists);
        return [...this._calendarFilter.drawnHidden].filter((id) => lists.has(id));
      },
      lanesHide: () => (this._showsTodos ? NOTHING_HIDDEN : this._lanes.othersHidden),
      peopleFilter: () => this._calendarFilter.filterPeople(),
      // Judged now where the card has not drawn yet: `todos.js` subscribes the lists it is told
      // of as it installs, and that comes before the first update judges them.
      goneLists: () => {
        if (!this.hasUpdated && this.config) this._refreshVisibility();
        return this._visibility.lists;
      },
      roster: () => this._todoRoster(),
      judge: () => {
        if (!this.config) return;
        this._refreshVisibility();
        // The update this asks for finds nothing changed since, so it is told.
        if (!this._visibilityChanged) return;
        this._judgedAhead = true;
        this.requestUpdate();
      },
      profiles: () => this._todoProfiles(),
      openTodos: (destination, headline) =>
        this._showTodos(
          true,
          { destination },
          headline ? (this._cardRightToLeft ? -1 : 1) : undefined,
        ),
      openSearchSidebar: () => {
        if (!this._drawsSidebar && this._drawsTodosButton) this._toggleLeft();
        return this._drawsSidebar;
      },
      openSearchDay: (day) => this._pickSearchDay(day),
      settled: () => !this.isLoading && !this._pages.pageLoads,
      openSearchPanel: (day, anchor) => this._openSearchPanel(day, anchor),
      showLists: () => this._calendarFilter.showEveryList(),
      calendar: () => this._todoCalendar(),
      emptyDay: (date) =>
        EventUtils.emptyDay(date, this.effectiveConfig, this.effectiveLanguage, this.hass),
      openDay: (date, anchor) => this._openDayPanel(date, anchor, false, true),
      openPeek: (peek, anchor) => this._openTodoPeek(peek, anchor),
      // A peek drawn as a page over a day turns back to the day, as its back button does; one
      // standing alone closes (backlog item 670).
      closePeek: () => {
        if (!this._dayPanel?.back()) this._dayPanel?.close();
      },
      leftOpen: () => this._sidebarShown,
      toggleLeft: () => this._toggleLeft(),
    };
  }

  /**
   * This card as its views' controllers reach it, one object for all of them: each asks for what
   * its own interface names (`MonthHost`, `GridHost`) and sees nothing else of the card.
   *
   * @returns The host
   */
  private _makeViewHost(): MonthHost &
    GridHost &
    LanesHost &
    ScrollHost &
    SwipeHost &
    GridEditsHost &
    PagesHost &
    ListColumnsHost &
    FilterHost &
    SwitcherHost &
    ModesHost &
    OpenedDayHost &
    OpenedMonthHost &
    SummaryHost &
    DayCardsFitHost &
    ReadingPlaceHost &
    DaysRunHost &
    PageStepsHost &
    YearControllerHost &
    GridRunHost {
    return {
      activeHiddenCalendars: () => this._calendarFilter.activeHiddenCalendars,
      activePointerId: () => this._activePointerId,
      addEventHiddenIds: () => this._addEventHiddenIds,
      bareUpdateRequests: () => this._bareUpdateRequests,
      bareUpdateRequestsSeen: () => this._bareUpdateRequestsSeen,
      calendarBodyWidth: (cardPx) => this._calendarBodyWidth(cardPx),
      calendarName: (entityId) => this._calendarName(entityId),
      canAddEvents: () => this._canAddEvents,
      canSwipeDates: () => this._canSwipeDates,
      cardRightToLeft: () => this._cardRightToLeft,
      cardWidthPx: () => this._cardWidthPx,
      config: () => this.config,
      dayAddButtons: () => this._dayAddButtons,
      dayIsOpen: () => this._day.dayIsOpen,
      hoursAdd: () => this._pressesWhere(() => true).hours === 'add',
      calendarsFailed: (ids) => this._shownFailures.some((id) => ids.includes(id)),
      headScrollsAway: () => this._scroll.headScrollsAway,
      emptyDays: () => this._emptyDays,
      laneFailures: () => this._laneFailures(),
      showsEvent: (event) => this._eventShown(event),
      entryHidden: (entry) =>
        Profiles.entryFiltered(entry, this._hiddenNow) ||
        Visibility.configEntryHidden(entry, this._visibility),
      filterEmptied: (day) =>
        this._filterEmptied(day, {
          ...this._pages.drawnConfig(this._pages.pageShown, 'month'),
          show_past_events: true,
        }),
      layoutName: () => this._modes.layoutName,
      layoutView: () => this._layoutView,
      monthHolds: (day) => this._month.monthHolds(day),
      monthShown: () => this._headerMonth(this._pages.pageRange(this._pages.pageRequested)),
      monthVisited: () => this._visit.monthIsOpen,
      leaveMonth: () => this._visit.leaveMonth(),
      forgetMonth: () => this._visit.forgetMonth(),
      closeOpenedDay: () => this._day.closeDay(),
      openedDayHistory: () => this._day.inHistory,
      openedMonthHistory: () => this._visit.inHistory,
      stageHistoryVisit: (visit, run) => this._visitFence.stage(visit, run),
      fadeIn: (elements) => this._swipe.fadeIn(elements),
      relay: (move) => {
        this._swipe.retire();
        this._relay.begin(move);
      },
      yearNameOf: (first) => this._year.yearNameOf(first),
      pinHead: () => this._scroll.pinNow(),
      yearDrawsAgain: () => this._year.yearDrawsAgain,
      yearSize: () => this._year.yearSize,
      yearLoadsDates: () => this._year.yearLoadsDates,
      yearFromMonth: (first) => this._year.yearFromMonth(first),
      drawAhead: () => this._drawAhead(),
      pageAhead: () => this._pageAhead,
      atRest: (run) => this._relay.atRest(run),
      cardDayKey: (now) => this._dayKey(now),
      cardDrawn: () => this.updateComplete,
      choosing: () => this._choosing,
      kept: (stored) => this._kept(stored),
      detailsParams: (event, color, origin) => this._detailsParams(event, color, origin),
      drawnHidden: () => this._calendarFilter.drawnHidden,
      viewArrives: () => this._swipe.moves || this._relay.runs,
      momentForDays: (now) => this._nextDay.momentForDays(now),
      momentInMode: (now, config) => this._nextDay.momentInMode(now, config),
      drawsDay: () => this._day.dayDrawn !== null,
      comesIn: () => this._comesIn(),
      quietIn: () => this._idleReturn.quietIn(),
      effectiveConfig: () => this.effectiveConfig,
      effectiveConfigCache: () => this._effectiveConfigCache,
      effectiveLanguage: () => this.effectiveLanguage,
      effectiveView: () => this.effectiveView,
      element: () => this,
      capturePointer: (contact) =>
        this._captureActivePointer(this.renderRoot.querySelector('ha-card'), contact),
      dropPress: () => this._dropPress(),
      refuseClickOf: (contact) => this._refuseClickOf(contact),
      endGesture: () => this._endGesture(),
      events: () => this.events,
      eventPermissions: (event, entry) => this._eventPermissions(event, entry),
      cardFirstWeekday: () => this._firstDayOfWeek,
      fitConfig: () => this._fitConfig,
      besideLists: (view, config) => this._besideLists(view, config),
      cardFit: () => this._fits.card,
      gridPinned: () => {
        if (this.effectiveView !== 'grid') return;
        this._gridRoom.fitHours();
        this._gridRoom.fitHead();
        if (!this._day.dayPending) this._gridRoom.placeHours();
        this._gridPast.measure();
        this._gridRun.moveHours();
        this._lanes.settleNotes();
      },
      hoursHandled: () => this._gridRoom.handled(),
      keepDays: () => this._gridRun.keep(),
      heldDrawn: () => this._gridRun.heldDrawn(),
      daysStand: () => this._gridRun.stands,
      stepDays: (direction) => this._gridRun.step(direction),
      holdDays: () => this._gridRun.pressed(),
      daysMoved: () => this._edits.daysMoved(),
      fitting: (blocks) => this._gridPast.whole(blocks),
      fitted: () => this._gridPast.again(),
      headPinned: () => this._reading.settleLate(),
      gridWidthPx: () => {
        const width = this._cardWidthPx;
        return width !== null && this._effectiveView === 'grid' ? this._layoutWidth(width) : width;
      },
      gridFitConfig: (config, filtered) =>
        this._fittedTo(config, this._lanes.gridLanesIn(config, filtered)),
      lanesToHave: (view) => this._lanes.lanesToHave(view),
      listLanesFit: (alone) =>
        this._listLanesFit(alone ? this._cardWidthPx : this._measuredWidthPx),
      lanesToChoose: (view) => this._lanes.lanesToChoose(view),
      laneKeysToChoose: () => this._lanes.laneKeysToChoose,
      focusedInCard: () => this._focusedInCard(),
      focusLost: () => this._focusLost,
      goneIds: () => this._goneIds,
      goToPage: (start) => this._pages.goToPage(start),
      goToPickedDate: (day) => this._pages.goToPickedDate(day),
      hass: () => this.hass,
      haString: (key) => this._haString(key),
      headerToolbar: () => this._headerToolbar(),
      holdIndicator: () => this._holdIndicator,
      holdsSectionsSlot: () => this._holdsSectionsSlot,
      inPanelView: () => this.layout === 'panel',
      leaveDatesUnsaid: () => this._pages.leaveUnsaid(),
      nameMonth: () => this._nameMonth(),
      sayDates: () => this._pages.sayDates(),
      takeTurn: () => this._pages.takeTurn(),
      emptiedDay: (day, events) => this._filterEmptied(day, this.effectiveConfig, events),
      homeStale: () => this._homeStale,
      homeWindowStart: (now) => this._pages.homeWindowStart(now),
      inPreview: () => this._isBeingEdited && !this._editedInPlace,
      isBeingEdited: () => this._isBeingEdited,
      modeWord: () => this._modeWord,
      openedChipsRoom: () => this._openedChipsRoom,
      isConnected: () => this.isConnected,
      isExpanded: () => this.isExpanded,
      isHidden: () => this.hidden !== false,
      cardSize: () => this._cardSize(this._layoutView),
      dayAsked: () => this._day.dayAsked,
      leaveDay: () => this._day.leaveDay(),
      carryOpenedDay: (day) => {
        this._day.dropDay();
        this._day.carryDay(day);
      },
      dayLanes: () => this._day.dayLanes,
      dayLanesNeedLists: () => this._day.lanesNeedLists,
      laneChoice: () => {
        const picked = this._modes.dayLanesPicked;
        if (picked !== undefined) return picked;
        // One for the whole card is about its layouts, not a day opened from them.
        const line = this._gridDayLine('lanes');
        return line && line.from !== 'card' ? line.value === true : undefined;
      },
      dayLaneWidth: () =>
        Config.toValidNumber(this._gridDayLine('min_lane_width')?.value, Number.MIN_VALUE),
      isInitialLoad: () => this.isInitialLoad,
      keepPicks: (was, picks) => {
        const of = this._layoutsOf;
        if (of) this._kept(DeviceChoices.rememberPicks(of.card, was, picks, this._layoutsAt(of)));
      },
      keepView: (view) => {
        const of = this._layoutsOf;
        if (!of) return;
        const at = { ...this._layoutsAt(of), mode: this._modes.modeOf(view) };
        this._kept(DeviceChoices.rememberView(of.card, view, at));
      },
      calendarPx: () => this._layoutWidth(this._heardPx),
      cardPx: () => this._heardPx,
      hiddenCalendars: () => this._calendarFilter.activeHiddenCalendars,
      holdForYear: (file) => this._holdFirstPaint('year', file),
      startIsOpen: () => this._modes.startOpen,
      panelsDark: () => this._panelsDark(),
      showEveryCalendar: () => this._calendarFilter.setAllCalendars(true),
      eventsTappable: () => this._eventsActivatable,
      yearToDay: (day) => this._year.yearToDay(day),
      yearOpensDay: (from) => this._year.yearOpensDay(from),
      yearControlFor: (day) => this._year.yearControlFor(day),
      countDays: (events, start, days) => this._countDays(events, start, days),
      daysTodosSay: (start, days) =>
        (this._todosOn(start, days) ?? [])
          .map((todos) => {
            const { name, items } = todoLeaves(todos)?.narrow(todos, []) ?? {};
            return name ? `${name} ${JSON.stringify(items)}` : '';
          })
          .join('|'),
      todosIn: () =>
        !this._todoDays || this._todos?.searchTodos?.(this._todoHost).loading === false,
      openEventsPanel: (events, title, from, anchor) =>
        this._openDayPanel(from, anchor, false, false, { events, title }),
      monthOpener: () =>
        this._switcher.switcherLayouts.includes('month') && !this._isBeingEdited
          ? (first, keyboard) => this._visit.openMonth(first, keyboard)
          : undefined,
      yearDrawsDates: () => this._year.yearDrawsDates,
      yearNarrow: () => this._year.yearNarrow,
      yearMonths: (months) => this._year.yearMonths(months),
      // A height from a dashboard's slot, its panel or the author, or one written for the events area.
      yearFills: () =>
        CardSize.fillsCard(this.config, 'year', this._holdsSectionsSlot) ||
        this.config.height !== 'auto' ||
        this.layout === 'panel',
      yearOptions: () => this._modes.yearOptions,
      columnsDay: () => this._endless?.scrolledDay() ?? null,
      gridSlides: () => this._gridRun.slides,
      gridKnows: (day) => this._gridRun.knows(day),
      gridToDay: (day) => this._gridRun.toDay(day),
      turnSlid: (direction) => this._gridRun.turn(direction),
      adoptDay: (day, asked) => this._day.slidTo(day, asked),
      dayRunConfig: () => this._day.dayRunConfig,
      dayPending: () => this._day.dayPending,
      daysSetOff: () => this._sayWeekDay(),
      // Day Cards and Grid turn sideways under the finger, and so does the week over one day.
      turnsAlone: () =>
        !this._day.dayIsOpen &&
        (this._yearDrawn || this.effectiveView === 'month' || this.effectiveView === 'list'),
      turnByArrow: (direction) => {
        if (this._year.yearShown) this._year.turnYear(direction);
        else this._pages.slidePage(() => this._pages.turnPage(direction));
      },
      readAhead: (direction) => this._pages.readAhead(direction),
      dayBetween: (one, other, part) => {
        if (this._weekDrawn) this._weekSlide.dayBetween(one, other, part);
      },
      dayGoes: (day, ms, share) => {
        if (this._weekDrawn) this._weekSlide.dayGoes(day, ms, share);
      },
      monthSwipesDown: () => this._monthSwipesDown,
      gridDaysConfig: () => this._gridDaysConfig(),
      columnDaysConfig: () => this._columnDaysConfig(),
      daysScroll: () => this._scroll.daysScroll,
      hoursStay: () => this._gridRoom.stay(),
      weekTurn: (from, direction) => this._pages.weekTurn(from, direction),
      pressHeld: () => this._edits.pressHeld,
      weekIsPulled: () => this._weekSlide.isPulled,
      columnsReadWindows: () => this._listColumns?.readsWholeWindows === true,
      columnsToDay: (day) => this._endless?.toDay(day),
      columnsPart: (pressed) => this._listColumns?.partGoingOn(pressed) ?? null,
      columnsPartControl: (part) => this._listColumns?.partControl(part),
      columnsReach: (day) => this._listColumns?.reaches(day) ?? true,
      columnsAt: (day, part) => this._listColumns?.standsAt(day, part) ?? null,
      columnsBring: (item) => this._listColumns?.showItem(item),
      columnsStay: (focus) => (this._listColumns ? this._listColumns.stay(focus) : focus()),
      columnsShow: (day) => this._listColumns?.bringBack(day),
      columnsToStart: () => {
        this._steps.forget();
        this._endless?.toStart();
        this._gridRun.toStart();
      },
      slidePage: (turn) => this._pages.slidePage(turn),
      slideIn: (way) => this._pages.slideIn(way),
      stepRead: () => this._reading.stepped(),
      arrival: () => this._swipe.swipeArrival,
      pageRests: () => this._pages.readAhead(),
      turnToPage: (start) => this._pages.turnToPage(start),
      tookArrival: () => {
        this._swipe.swipeArrival = null;
      },
      scrollsDown: () => {
        // A month turns up or down in every form, whatever turns it (backlog items 1066 and 1137).
        if (this.effectiveView === 'month') return true;
        if (this._daysRun?.runs) return true;
        // Lanes stand side by side, and their days one under another all the same.
        return !this._listColumns?.beside && this._steps.scrolls;
      },
      takePut: () => this._daysRun?.takePut() ?? 0,
      columnsRun: () => this._endless?.runs === true,
      onceIn: (run) => this._onceIn(run),
      daysRunOn: () => this._daysRun?.runs === true,
      daysStoodOver: (day) => this._daysRun?.stoodOver(day) === true,
      stayOnPage: () => this._pages.stayOnPage(),
      requestMove: () => {
        this._movingDays = true;
        this.requestUpdate();
        this._movingDays = false;
      },
      columnsInView: () => this._endless?.daysInView ?? null,
      slidDays: () => this._gridRun.daysInView,
      gridToPage: () => this._gridRun.toPage(),
      gridMaySlide: () => this._gridRun.may,
      gridMeantToSlide: () => this._gridRun.isMeantTo,
      // An opened day is none of the page's.
      gridDayAhead: () => (this._day.dayIsOpen ? null : this._gridRun.dayAhead),
      columnsGather: (page) => this._endless?.gathersPage(page) === true,
      turnHome: () => this._pages.turnHome(),
      loadedPage: () => this._loadedPage(),
      daysConfig: () => this._listDaysConfig(),
      daysWithTodos: (days, start, count) => {
        this._composedRange = { start, days: count };
        const isSummary =
          this._daysRun?.runs === true && ViewConfig.summaryLines(this.config) !== undefined;
        const composed = this._composeTodoDays(
          isSummary ? this._summaryRunDays(days, start, count) : days,
        );
        this._composedRange = null;
        return composed.filter(
          ({ events, todos, timestamp }) =>
            events.length > 0 || todos !== undefined || (isSummary && this._endedOn(timestamp) > 0),
        );
      },
      emptyAsLoaded: () => Localize.getTranslations(this.effectiveLanguage).noEventsLoaded,
      calendarsShown: () => this._calendarsShown,
      daysToStart: (smooth) => {
        this._reading.forget();
        if (this._yearDrawn) return;
        if (this.effectiveView === 'month') {
          this._month.monthToStart();
          this.requestUpdate();
        }
        // One day of Grid opens at an hour of its own.
        if (this._gridRoom.placesHours) {
          this._gridRoom.placeAgain();
          this.requestUpdate();
          return;
        }
        // Days that scroll on go there by themselves.
        if (this._daysRun?.runs) return;
        if (smooth && this._steps.toStart()) return;
        this.renderRoot.querySelector('.content-container')?.scrollTo?.({
          top: 0,
          // Lanes that scroll are people, not days.
          ...(this._scroll.daysScroll && { left: 0 }),
          behavior: smooth && !prefersReducedMotion() ? 'smooth' : 'instant',
        });
      },
      roomForThreeDays: (held) =>
        ViewConfig.hasRoomForDays('column', this._widthConfig, this._measuredWidthPx, 3, held),
      pageDrawn: () => this._pages.pageShown === this._pages.pageRequested && !this.isLoading,
      ringedDay: () => this._searchRing?.day ?? null,
      anchors: () => [
        this._pages.pageRequested,
        this._month.monthSelection,
        this._month.headingSelection,
      ],
      columnRow: () => this._endless?.firstRow(),
      columnFirst: (item) => {
        if (!this._daysRun?.runs) return this._listColumns?.columnFirst(item) === true;
        this._daysRun.dayFirst(item);
        return true;
      },
      bringItem: (item, under) => {
        // The list beside a month's weeks is placed later in the same update.
        if (this.effectiveView === 'month') this._itemToBring = { item, under };
        else this._gridRoom.bringItem(item);
      },
      hours: () => {
        const { hourScrolled: scrolled, placesHours } = this._gridRoom;
        return placesHours ? { scrolled } : null;
      },
      wentTo: () => {
        if (this.effectiveView === 'month') return this._month.dayRead();
        const day = this._yearDrawn ? this._year.yearDayRead : null;
        return day && { day };
      },
      form: () => `${this.effectiveView} ${ViewConfig.summaryLines(this.config) !== undefined}`,
      layoutShown: () => `${this._layoutView} ${this._modes.modeOf(this._layoutView)}`,
      pageStand: () => ({
        page: this._pages.pageRequested,
        carried: this._pages.carriedDay,
        selected: this._month.monthSelection,
        picked: this._month.headingSelection,
        seen: new Date(),
      }),
      pageMoved: (on) => this._pageMoved(on),
      openStand: (on, day) => this._openStand(on, day),
      goBackToPlace: () => this._reading.standAgain(),
      aimPlace: () => this._reading.aim(),
      holdPlace: (opened) => this._reading.hold(opened),
      keepDayRead: (day) => this._keepDayRead(day),
      openOnRead: (read) => this._takeRingAlong(() => this._openOnRead(read)),
      dayCardsReachable: () => this.requestedView === 'column' || this._modes.offersView('column'),
      listColumnsFit: () => this._listColumnsFit,
      listColumnsLow: () => this._listColumns?.low === true,
      judgeListColumns: () => {
        this._runListColumns(true);
        this._listColumns?.look(true);
      },
      asksColumnList: () => this._modes.asksColumnList,
      offersColumnList: () => this._modes.offersColumnList,
      columnsPx: () => this._columnsWidth,
      columnsAlonePx: () => this.offsetWidth,
      listColumnsFitAlone: () =>
        this._listColumns?.fitsAlone ?? isWideAt(this.offsetWidth, false, COLUMNS_LINE),
      listsYield: () => this._drawsSidebar && this._drawsTodosButton && !this._isBeingEdited,
      closeLists: (keyed) => this._closeLists(keyed),
      authoredConfig: () => this._modes.authored ?? this.config,
      columnListConfig: () => this._modes.columnListConfig,
      listColumnsPins: () => this._listColumns?.pins,
      listColumnsScroll: () => this._listColumns?.scrolls === true,
      turnColumns: (direction) =>
        this._endless?.turnColumns(direction) === true ||
        this._gridRun.turn(direction) ||
        this._steps.turn(direction),
      turnWholePage: (direction) => this._pages.turnWholePage(direction),
      laneCalendars: (lane) => this._lanes.laneCalendars(lane),
      lanesDrawnIn: (view) => this._layoutView === view && lanesOn(this._layoutConfig, view),
      layoutDrawn: () => this._fitDrawn,
      listLaneMode: () => this._lanes.listLaneMode,
      columnsStand: () =>
        this._listColumns?.columnsStand ??
        (ViewConfig.isColumnList(this.config) && this._listColumnsFit),
      laneDatesEnd: (area) => this._lanes.datesEnd(area),
      listLanesScroll: () => this._lanes.listLanesScroll,
      listsShown: () => this._listsShown,
      measureArea: () => this._scroll.measureArea(),
      measuredWidthPx: () => this._measuredWidthPx,
      measureTitleScroll: (titles) => this._measureTitleScroll(titles),
      closeModeMenu: () => {
        const open = Menu.hasOpenMenu(this.renderRoot, 'mode');
        if (open) Menu.closeMenus(this.renderRoot, 'mode');
        return open;
      },
      modeMenuOpen: () => Menu.hasOpenMenu(this.renderRoot, 'mode'),
      newLane: (shown) => this._lanes.newLane(shown),
      noteView: (view, mode) => this._modes.noteView(view, mode),
      notifyUser: (notice) => this._notify(notice),
      openPageDatePicker: (button, pressed) => {
        // WebKit can aim the click of a finger on a day's heading at the picker over it, where no
        // press began (`pressPageDatePicker`). A longer touch than a tap's derives none.
        const since = performance.now() - this._headingTouched;
        this._headingTouched = -Infinity;
        if (pressed && since < Constants.TIMING.HOLD_THRESHOLD) return;
        this._openDatePicker(button, pressed);
      },
      pressPageDatePicker: () => (this._headingTouched = -Infinity),
      openDayPanel: (day, anchor, focusRinged, returnToAnchor) =>
        this._openDayPanel(day, anchor, focusRinged, returnToAnchor),
      monthHeightMoved: () => {
        if (this._todoSetup.kind !== 'none') this._reconcileDock();
      },
      monthTapLists: () =>
        this._monthCellPress(this._pressesWhere(() => false, false).date, false) === 'panel',
      pressMonthCell: (day, cell, keyboard) => this._pressMonthCell(day, cell, keyboard),
      openEventPopover: (params) => this._openPopover(params),
      offersView: (view) => this._modes.offersView(view),
      overdueOnEntry: () => this._overdueOn('entry'),
      overlayFrame: () => this.overlayFrame,
      drawnFullSize: () => this.overlayFrame !== undefined || this._previewsFullSize,
      fillsPanel: () => this.layout === 'panel' && fillsPanel(this.config, this.effectiveView),
      hasMonthsHeight: () => this._ownHeight.isMonths,
      monthCardSize: () => this._day.daySize ?? this._cardSize('month'),
      pagePartial: () => this._pagePartial,
      pageFailed: () => this._failedAttempt === this._eventRequestGeneration,
      dayComplete: (key: string) => {
        const held = this._pages.loadedDays();
        return (
          this._heldWhole === this._wholeKey(this.config) &&
          held !== null &&
          Paging.rangeContains(held, Paging.pageStart(key))
        );
      },
      eventsLoad: () => this.isLoading,
      adoptPage: (day, asked?: boolean) => {
        const adopted = this._pages.adoptPage(day, asked);
        // Days of Agenda that go on, down or sideways, stay as far down as they are.
        if (adopted && ['list', 'column'].includes(this.effectiveView)) this._reading.follow();
        return adopted;
      },
      pageLoad: (day, days, alone) => this._pages.pageLoad(day, days, alone),
      homeLoad: () => this._pages.homeLoad(),
      loadPage: () => this._pages.loadPage(),
      pageRange: (page, now) => this._pages.pageRange(page, now),
      pageRequested: () => this._pages.pageRequested,
      pageShown: () => this._pages.pageShown,
      pointerDayHit: () => this._pointerDayHit,
      previewCanSwitch: () => this._previewCanSwitch,
      previewLayout: () => this._previewLayout,
      queueBodyArrival: (side) => this._swipe.queueBodyArrival(side),
      startColumns: (into) => this._startColumns(into),
      reconcileDock: (switchingView) => this._reconcileDock(switchingView),
      refitPage: () => this._refitPage(),
      writtenConfig: () => this._rawConfig,
      refreshAfterWrite: (changed, shown) => this._refreshAfterWrite(changed, shown),
      renderRoot: () => this.renderRoot,
      repaintInPlace: () => this._passTime(this._repaintForTime),
      requestedView: () => this.requestedView,
      requestUpdate: () => this.requestUpdate(),
      safeHass: () => this.safeHass,
      scheduleGridScaleSync: () => this._scheduleGridScaleSync(),
      dayLanesScroll: () => this._scroll.dayLanesScroll,
      scrollsSideways: () => this._scroll.scrollsSideways,
      searchRing: () => this._searchRing,
      searchRingPending: () => this._searchRingPending,
      searchSession: () => this._search,
      setDerivedClick: (value) => {
        this._derivedClick = value;
      },
      setHoldIndicator: (value) => {
        this._holdIndicator = value;
      },
      setHomeStale: (value) => {
        this._homeStale = value;
      },
      setLayoutDrawn: (fit) => this._takeFit(fit),
      setPreviewChoice: (choice, again) => this._setPreviewChoice(choice, again),
      withOwnHeight: (config) => this._ownHeight.drawn(config),
      heightPlace: () => this._ownHeight.place,
      setShownConfig: (config) => {
        this.config = config;
        this._runListColumns();
      },
      setSpaceArmedOn: (value) => {
        this._spaceArmedOn = value;
      },
      setSwallowTouchEndUntil: (value) => {
        this._swallowTouchEndUntil = value;
      },
      setSwipeArrival: (value) => {
        this._swipe.swipeArrival = value;
      },
      setViewChoice: (choice) => {
        this._viewChoice = choice;
      },
      settleSearchRing: () => this._settleSearchRing(),
      settleShown: () => this._modes.settleShown(),
      drawnIn: () => `${this._modes.modeDrawn} ${this._drawsSidebar}`,
      shadowRoot: () => this.shadowRoot,
      shedColumns: () => this._shedColumns,
      shownColumnCount: () => this._shownColumnCount,
      shownFit: () => this._shownFit,
      shownEvents: () => this._shownEvents,
      shownOf: (events) => this._shownOf(events),
      showsTodos: () => this._showsTodos,
      showTodosBody: (shown, side) => this._showTodos(shown, undefined, side),
      startOnTodos: (todos, goes) => this._startOnTodos(todos, goes),
      lanesDrawn: () => this._lanes.lanesDrawn,
      daysArrive: () => this._weekSlide.arrives(),
      turnPage: (direction) => {
        if (this._day.dayIsOpen) return this._day.turnDay(direction);
        const before = this._pages.pageRequested;
        this._pages.sayDates();
        this._pages.turnPage(direction);
        return this._pages.pageRequested !== before;
      },
      syncTitleScroll: () => this._syncTitleScroll(),
      fitDays: (days) => this._fitDays(days),
      titleMotion: () => this._titleMotion,
      todoAxis: () => this._todoAxis,
      todoDays: () => this._todoDays,
      todoHost: () => this._todoHost,
      todoRoster: () => this._todoRoster(),
      todos: () => this._todos,
      todoSetup: () => this._todoSetup,
      todosAsked: () => this._todosShown,
      todosOn: (start, days) => this._todosOn(start, days),
      toolbarFontGeneration: () => this._toolbarFontGeneration,
      updateEvents: (mode: 'cache' | 'network' | 'page') => void this.updateEvents(mode),
      viewChoice: () => this._viewChoice,
      viewIn: (layout) => this._modes.viewIn(layout),
      visibility: () => this._visibility,
      visibilityChanged: () => this._visibilityChanged,
      wantsNavigation: () => this._pages.wantsNavigation,
      washDay: (hit) => this._washDay(hit),
      watchToolbarFonts: () => this._watchToolbarFonts(),
      weatherForecasts: () => this.weatherForecasts,
      writableCalendars: () => this._writableCalendars,
    };
  }

  /**
   * What the to-dos on calendar days read of the body on screen (spec §4.1): the page's days,
   * whether a compact list is collapsed, its order, and the sidebar beside it, which takes the
   * overdue entry to the date's mark while it is open.
   *
   * @returns The calendar
   */
  private _todoCalendar(): TodoCalendar {
    const view = this.effectiveView;
    const config = this.effectiveConfig;
    const range = this._drawnRange;
    const toolbar = Config.resolveToolbar(this.config);
    // Folded by a limit as grouping reads one: an event limit of 0 holds every row back.
    const limit = (value: unknown, least: number) =>
      typeof value === 'number' && Number.isFinite(value) && value >= least ? value : undefined;
    const events = limit(config.compact_events_to_show, 0);
    const days = limit(config.compact_days_to_show, 1);
    const collapsed =
      !this.isExpanded &&
      ViewConfig.viewAppliesCompactLimits(view) &&
      (events !== undefined || days !== undefined);
    // The lanes the layout on screen draws: List's only while it draws them at this width.
    const lanes =
      view === 'list' && !this._lanes.lanesInList()
        ? []
        : this._lanes.lanesDrawn.map((lane) => lane.key);
    return {
      view,
      first: range.start,
      days: range.days,
      collapsed,
      compact: collapsed
        ? { events, days, completeDays: Boolean(config.compact_events_complete_days) }
        : undefined,
      lanes,
      time: {
        show: config.show_time !== false,
        beside: Helpers.resolveTimePosition(config.time_position) === 'title',
      },
      latestFirst: this._pages.listsNewestFirst,
      sidebar:
        this._todoSetup.kind !== 'mixed' || !this._docked
          ? undefined
          : this._sidebarShown
            ? 'open'
            : toolbar.show && toolbar.todos && !this._isBeingEdited
              ? 'closed'
              : undefined,
    };
  }

  /**
   * Where an event's or a to-do's details open for a press on its row (backlog item 624): the
   * element's center, and the row's box (`detailsBox`), which in List follows whether the layout's
   * events are tinted.
   *
   * @param node - The element pressed
   * @returns Its center and the boxes, or undefined for anything that is not an element and for a
   *   row none of which is in sight, which details then open centered for
   */
  private _detailsOrigin(node: EventTarget | null): Feedback.PressOrigin | undefined {
    if (!(node instanceof Element)) return undefined;
    const box = Feedback.detailsBox(node, () => this.effectiveConfig.event_background_opacity > 0);
    if (!box) return undefined;
    const rect = node.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, ...box };
  }

  /**
   * Opens the popover on a to-do session from `todos.js`, beside the row of the control that opened
   * it (`_detailsOrigin`).
   *
   * @param session - The session
   * @param anchor - The control
   */
  private _openTodoPopover(
    session: PopoverModel.TodoPopoverSession,
    anchor?: Element,
    origin: Feedback.PressOrigin | undefined = this._detailsOrigin(anchor ?? null),
  ): void {
    if (this._isBeingEdited) {
      session.dispose();
      return;
    }
    const root = anchor?.getRootNode();
    this._openPopover(
      {
        mode: 'event',
        todo: session,
        todoAboveDay:
          root instanceof ShadowRoot && root.host.localName === DialogNames.DAY_PANEL_TAG,
        calendarId: '',
        calendars: [],
        canEdit: false,
        canDelete: false,
        anchor: origin,
        updated: () => undefined,
      },
      // Its row goes with the to-do, and with a list the card shows no longer.
      (held) => (anchor && !anchor.isConnected ? undefined : held),
    );
  }

  /**
   * Whether the To-dos view shows in the calendar's place. While the card is edited, the body is
   * the configured one, whatever this device chose (spec §8.2).
   */
  private get _showsTodos(): boolean {
    // A mixed card whose lists this viewer's conditions all hide is a calendar for them; their
    // choice of body is kept for when a list shows again (backlog item 671).
    if (!this._isBeingEdited) {
      return this._todosShown && (this._listsShown || this._todoSetup.kind !== 'mixed');
    }
    if (this._previewCanSwitch && this._previewChoice !== undefined) {
      return this._previewChoice === 'todos';
    }
    const setup = this._todoSetup;
    return setup.kind === 'todo-only' || setup.startsOnTodos;
  }

  /**
   * Where the open Day Panel came from on a card with lists: the layout that drew its "+N more",
   * and that control. Null on a card without lists, whose panel keeps Month's own rule.
   */
  private _dayPanelOrigin: {
    view: Types.EffectiveView;
    anchor: HTMLElement;
    /** The day it lists; none for a sidebar block's peek (`_openTodoPeek`). */
    day?: Date;
  } | null = null;

  /** Whether the sidebar docks at the width measured last, and whether it shows (spec §6.2). */
  private _docked = false;
  private _sidebarShown = false;

  /** The device's own sidebar choice, read only while `◧` is drawn (spec §6.3). */
  private _storedSidebar?: boolean;
  private _sidebarWidthPlace?: {
    readonly card: DeviceChoices.ChoosingCard;
    readonly path: string | undefined;
  };
  private _storedSidebarWidth?: number;
  private _sidebarWidthDraft?: number | null;
  private _sidebarResize?: SidebarResize;
  private _sidebarWidthTimer?: ReturnType<typeof setTimeout>;

  /**
   * The sidebar's mode on this card, held here because the sidebar is disposed whenever it is not
   * drawn and the overlay stores nothing (spec §6.3): undefined until `todos.js` reads it for this
   * configuration, null where none was chosen.
   */
  private _heldSidebarMode?: Types.TodoSidebarMode | null;

  /** The block its List Switcher shows alone, by its key, held as its mode is; null for All. */
  private _heldSidebarList?: string | null;

  /** The to-do surfaces this card draws, made once `todos.js` is here, disposed on disconnect. */
  private readonly _todoSurfaces = new Map<'sidebar' | 'view', TodoSurfaceHandle>();

  /** The part of the dock that held focus before the coming render (`_focusedDockPart`). */
  private _dockFocusBefore: 'button' | 'sidebar' | null = null;
  /** Whether that was a divider somebody dragged, which showed no ring (`resize.ts`). */
  private _dockDragged = false;

  /** What the to-do surfaces last said in the card's status region (`TodoStructure.status`). */
  private _todoStatus: string | Text = '';

  /** This card as the to-do surfaces reach it. */
  private readonly _todoHost: TodoHost = this._makeTodoHost();

  private readonly _viewHost = this._makeViewHost();
  /** The same for what stays with the view on screen while a day is opened over it. */
  private readonly _layoutHost = {
    ...this._viewHost,
    effectiveConfig: () => this._layoutConfig,
    effectiveView: () => this._layoutView,
  };
  /** Month's measuring, selection and focus. */
  private readonly _month = new MonthController(this._viewHost);

  /** Whether a finger up or down on the month's weeks turns it, as one sideways does. */
  private get _monthSwipesDown(): boolean {
    return this.effectiveView === 'month' && this._month.swipesDown;
  }
  /** Grid's fitting passes and its now line. */
  private readonly _grid = new GridController(this._viewHost);

  /** Agenda's Summary: which snippets a day's lines hold. */
  private readonly _summary = new SummaryController(this._viewHost);

  /** The Summary where it scrolls on without an end, once the card draws one that may. */
  private _daysRun?: DaysRun;

  /** What scrolls Agenda's days on by itself, or turns them by what is in view: its Summary, or List's columns. */
  private get _endless(): DaysRun | ListColumnsController | undefined {
    return this._daysRun?.runs ? this._daysRun : this._listColumns;
  }
  /** Whether the filter's word that every calendar is hidden was drawn in the days' place. */
  private _daysHidden = false;
  /** ‹ and › on a page of List that is higher than its room. */
  private readonly _steps = new PageSteps(this._viewHost);
  /** What the calendar filter hides, remembers and draws. */
  private readonly _calendarFilter = new FilterController(this._viewHost);
  /** Which lanes a day draws, and how List draws them. */
  private readonly _lanes = new LanesController(this._viewHost);
  /** The events area as it scrolls: sideways days, pinned rows, its tab stop. */
  private readonly _scroll = new ScrollController(this._viewHost);
  /** Swiping to another page, and how a page and a body arrive. */
  private readonly _swipe = new SwipeController(this._viewHost);
  /** How Year, Month and an opened day give way to one another. */
  private readonly _relay = new Relay({
    root: () => this.shadowRoot ?? undefined,
    isBeingEdited: () => this._isBeingEdited,
  });

  /** The hour one day of Grid was left at by its mode menu, for the several ones to stand at. */
  private _hourLeft: number | null = null;

  /** Has Grid's several days and its one give way to one another, as a mode picked does. */
  private _startColumns(into: boolean): boolean {
    const day = this.renderRoot.querySelector('.grid-day-body:not([aria-hidden])');
    const slot = Activation.daySlotOn(day);
    const date = into
      ? this._pages.pageRange(this._pages.pageRequested).start
      : slot?.kind === 'time' && new Date(slot.timestamp);
    if (!date) return false;
    this._swipe.retire();
    if (into) this._gridRoom.keepHour(Paging.pageKey(date));
    else this._hourLeft = this._gridRoom.readMinute();
    this._relay.begin({ over: 'days', under: 'day', into, date });
    return this._relay.runs;
  }

  /** A new event drawn into Grid, and one dragged to another time. */
  private readonly _edits = new GridEditsController(this._viewHost, this._grid);
  /** The page shown, the one asked for, and the days each holds. */
  private readonly _pages = new PagesController(this._layoutHost, this._month);

  private readonly _switcher = new SwitcherController(this._layoutHost, this._pages, this._month);

  private readonly _modes = new ModesController(
    this._layoutHost,
    this._pages,
    this._month,
    this._switcher,
  );
  /** The day and the focus of a reader whose days are drawn another way. */
  private readonly _reading = new ReadingPlace(this._viewHost);

  /** What was read elsewhere, for the list beside a month's weeks to show once it is placed. */
  private _itemToBring: { readonly item: Element; readonly under?: number } | null = null;
  /** Whether the height is enough for Day Cards. */
  private readonly _dayCards = new DayCardsFit(this._viewHost, () => this._fitDayCards());
  /** Grid's rows and where its hours open, in a height of its own. */
  private readonly _gridRoom: GridRoom = new GridRoom({
    config: () => this.config,
    focusCard: () => Render.focusCard(this.renderRoot.querySelector<HTMLElement>('ha-card')),
    focusedInCard: () => this._focusedInCard(),
    focusLost: () => this._focusLost,
    followed: () => this._syncClockTimer(),
    heightGiven: () =>
      this._day.dayIsOpen ||
      CardSize.fillsCard(this.config, 'grid', this._holdsSectionsSlot) ||
      // As drawn: working it out again reads the page.
      ViewConfig.fixedHeight(this._effectiveConfigCache?.resolved ?? this.config),
    held: () => this._edits.pressHeld,
    wholeDay: () => {
      const config = this._day.dayIsOpen
        ? this.effectiveConfig
        : this._effectiveConfigCache?.resolved;
      if (this.effectiveView !== 'grid' || !config?._gridWholeDay) return null;
      return {
        set: ViewConfig.gridHours(config).set,
        fits: config._gridKeepsHours !== true,
        ...(this._day.dayIsOpen && { opensAt: this._day.dayOpensAt }),
      };
    },
    holds: (from, days) => {
      const todos = this._todosOn(from, days) ?? [];
      return [
        this.events.length,
        this.events.filter((event) => !event.start.dateTime).length,
        ...todos.map((held) => todoLeaves(held)?.count(held)),
        ...todos.map((held) => todoLeaves(held)?.count(held, true)),
      ].join();
    },
    isConnected: () => this.isConnected,
    renderRoot: () => this.renderRoot,
    requestUpdate: () => this.requestUpdate(),
    showsPick: () => this._searchRing !== null,
  });
  /** What of Grid's days lies past the hours in view. */
  private readonly _gridPast = new GridPast({
    renderRoot: () => this.renderRoot,
    handled: () => this._gridRoom.handled(),
  });
  /** The focus of Grid's overlapping events and their counts. */
  private readonly _overlapFocus = new OverlapFocus({
    focusCard: () => Render.focusCard(this.renderRoot.querySelector<HTMLElement>('ha-card')),
    focusLost: () => this._focusLost,
    focusedInCard: () => this._focusedInCard(),
    passesOn: (part) => this._reading.passesOn(part),
    renderRoot: () => this.renderRoot,
  });
  /** Grid's days as they slide. */
  private readonly _gridRun = new GridRun(this._viewHost);
  private readonly _visitFence = new VisitFence();
  /** A day opened over the view on screen. */
  private readonly _day = new OpenedDayController(
    this._viewHost,
    this._pages,
    this._month,
    this._gridRoom,
  );
  /** The week over a single day. */
  private readonly _week = new WeekRowController({
    cardFirstWeekday: () => this._firstDayOfWeek,
    cardRightToLeft: () => this._cardRightToLeft,
    effectiveLanguage: () => this.effectiveLanguage,
    emptyDays: () => this._emptyDays,
    failedCalendars: () => this._shownFailures,
    hass: () => this.safeHass ?? undefined,
    heightGiven: () =>
      this._day.dayHeightGiven ?? CardSize.fillsCard(this.config, 'grid', this._holdsSectionsSlot),
    isConnected: () => this.isConnected,
    lanesDrawn: () => this._lanes.lanesDrawn.length > 0,
    loadedDays: () => this._pages.loadedDays(),
    marksConfig: () => this._panelConfig,
    // A working week's pages leave its weekend out; a day opened over them is any day.
    offers: (day) =>
      this._day.dayIsOpen ||
      !this._pages.turnsByWeek ||
      Paging.inWeekWindow(day, this._pages.weekWindow()),
    pageLoad: (day, days, alone) => this._pages.pageLoad(day, days, alone),
    renderRoot: () => this.renderRoot,
    requestUpdate: () => this.requestUpdate(),
    showDay: (day) => this._showWeekDay(day),
    shownEvents: () => this._shownEvents,
    shownOf: (events) => this._shownOf(events),
    todosOn: (start, days) => this._todosOn(start, days),
  });
  /** That week as it slides to another. */
  private readonly _weekSlide = new WeekSlide({
    cardRightToLeft: () => this._cardRightToLeft,
    canSwipeDates: () => this._canSwipeDates,
    day: () => this._weekDrawn,
    dayAsked: () => this._gridRun.dayAhead ?? this._day.dayAsked ?? this._gridDay,
    dayStands: () => this._gridRun.stands,
    drawWeek: () => this._drawWeek(),
    row: () => this.renderRoot.querySelector<HTMLElement>('.week-row'),
    turnWeeks: (day, by) => {
      if (!this._gridRun.turnWeeks(day, by)) this._showWeekDay(day);
    },
    weekOf: (day) => this._week.weekOf(day),
    weekTouched: (day) => {
      this._week.reaches(day);
      this._gridRun.reachWeeks();
    },
  });
  /** When Grid starts with the next day (`time_grid → next_day_at`). */
  private readonly _nextDay = new NextDayController({
    nextDayConfig: () => this.config,
    nextDayLayout: () => this._layoutView,
    nextDayOnPage: () => this.isConnected,
    nextDayRedraw: () => this.requestUpdate(),
    nextDayQuietIn: () => this._idleReturn.quietIn(),
  });
  /** When the card goes back to its start by itself (`idle_return`). */
  private readonly _idleReturn = new IdleReturnController({
    returningCard: () => this,
    hass: () => this.hass,
    isBeingEdited: () => this._isBeingEdited,
    asksForQuiet: () =>
      mayStepEarly(this._upgrade.config.time_grid) || EventUtils.retiresAllDay(this.config),
    answerFor: (key) => this._coreConditions.answer(key, this.hass),
    bodyMoves: () => this._swipe.moves || this._relay.runs || this._weekSlide.moves,
    menuStandsOpen: () => Menu.hasOpenMenu(this.renderRoot),
    shutMenus: () => Menu.closeMenus(this.renderRoot),
    // Full size stands on none, and asking for one would warn of that.
    dashboardSeen: () =>
      this.overlayFrame ? undefined : dashboardAround(this, this.given?.config),
    returnCard: (parts, reload) => {
      // It scrolls what it brings back, and reads where a day closes to, before anything is drawn.
      this._far.wake();
      this._returnToStart(parts, reload);
    },
    owesReturn: () => this._choosing !== null && DeviceChoices.leavesOut(this._choosing),
  });

  /** Whether a dialog the card opens keeps it, or the card it is the full size of, from returning. */
  private get _tellsDialogs(): boolean {
    const root = this.getRootNode();
    return this._idleReturn.looksAfter || (root instanceof ShadowRoot && isNoted(root.host));
  }

  /**
   * Has the card's clock run, where it returns to its start by itself, goes on to the next day or
   * folds all-day events that are over. In full size it has one of its own, without the return.
   */
  private _watchIdle(): void {
    if (this._choosing !== null) this._idleReturn.watchCard(this._choosing.key);
    else if (this.overlayFrame) {
      this._idleReturn.watchCard(`full size|${this._overlayFingerprint}`);
    }
  }

  /** Its boxes, which its body gives up while it is far out of the window. */
  private readonly _far = new FarCard({
    card: () => this,
    frame: () => this.shadowRoot?.querySelector<HTMLElement>('ha-card') ?? null,
    keepsBoxes: () =>
      this._isBeingEdited ||
      this._futureConfig !== undefined ||
      this.isInitialLoad ||
      this.isUpdatePending ||
      this._focusedInCard() !== null ||
      this._swipe.moves ||
      this._relay.runs ||
      Menu.hasOpenMenu(this.renderRoot),
    name: () => this._areaName(),
  });

  /** The month opened out of Year. */
  private readonly _visit = new OpenedMonthController(
    this._viewHost,
    this._pages,
    this._month,
    this._switcher,
  );

  /** The height it has while nobody gave it one. */
  private readonly _ownHeight = new DefaultHeightController({
    authoredCard: () => this._modes.card ?? this.config,
    inFullSize: () => this.overlayFrame !== undefined,
    isConnected: () => this.isConnected,
    layout: () => this.layout,
    // Home Assistant's own wrapper says so after a new configuration, and its section asks then.
    rowsChanged: () =>
      this.dispatchEvent(new CustomEvent('card-updated', { bubbles: true, composed: true })),
    requestUpdate: () => this.requestUpdate(),
    yearStops: () => !RuntimeV8.yearOptions(this._upgrade.config).scrolls,
    reach: () => reachOf(this._modes.card ?? this.config, this._upgrade.config),
  });

  /** Year, on a card that shows it. */
  private readonly _year = new YearController(this._viewHost);

  /** List's days in columns, on a card that asks for them; every other has nothing of them. */
  private _listColumns?: ListColumnsController;
  /** The roster `_todoRoster` last built, and the configuration it was built for. */
  private _rosterMemo?: {
    readonly from: Types.Config | undefined;
    readonly hass: Types.Hass | undefined;
    /** Home Assistant's calendar colors, a new map on every read, which an avatar may draw. */
    readonly registry: ReadonlyMap<string, string>;
    /** What this viewer sees of the profiles (`Profiles.seeProfiles`). */
    readonly seen: object | undefined;
    readonly key: string;
    readonly roster: TodoRoster;
  };

  /**
   * Whom the card's to-dos can be assigned to (backlog items 817, 821): every profile this viewer
   * sees, once each, in profile order, its id the token, and every list where the card has two or
   * more. One the conditions hide from them is left out, a name of its own or not (backlog item
   * 953), so its id in a to-do's notes reads as anyone's the card doesn't know: never named, and
   * kept on every write. The same
   * object while the configuration and the names and pictures it reads stay, so `todos.js` builds
   * its model again only when they move. The full-size card holds the card's profiles too
   * (`overlayConfig`), so it assigns as its opener does.
   *
   * @returns The roster
   */
  private _todoRoster(): TodoRoster {
    // Judged before anyone is named, also where `todos.js` asks before the card first draws.
    if (!this.hasUpdated && this.config) this._refreshVisibility();
    const config = this.config as Types.Config | undefined;
    const memo = this._rosterMemo;
    const registry = EntityColors.entityColors();
    // Names, pictures and the lists' features come from `hass`, and a `home-assistant` color from
    // the registry; read once per configuration, `hass` and registry read, so a render reads Home
    // Assistant no more than it did before profiles.
    const seen = config && Profiles.seenKey(config);
    if (
      memo &&
      memo.from === config &&
      memo.hass === this.hass &&
      memo.registry === registry &&
      memo.seen === seen
    ) {
      return memo.roster;
    }
    const projection = config?._profiles;
    const profiles = projection?.profiles ?? [];
    const seenProfiles = profiles.filter((profile) => !Profiles.isHiddenProfile(profile, config!));
    const named = seenProfiles.map((profile) => {
      const name = Profiles.profileNameOn(profile, config!, this.hass);
      return {
        profile,
        name,
        avatar: profileAvatar(profile, config!, this.safeHass, this.effectiveLanguage, name),
      };
    });
    // A list's to-dos are handed out where its integration keeps notes, which hold the assignees
    // (`todos/writes.ts` › `FEATURE.notes`).
    const notes = new Set(
      Object.keys(projection?.lists ?? {}).filter(
        (id) =>
          (Number(this.hass?.states?.[id]?.attributes?.supported_features) & TODO_NOTES_FEATURE) !==
          0,
      ),
    );
    const key = JSON.stringify([
      named.map(({ profile, name, avatar }) => [profile.id, name, avatar]),
      [...notes],
    ]);
    if (memo && memo.from === config && memo.key === key) {
      this._rosterMemo = { ...memo, hass: this.hass, registry, seen };
      return memo.roster;
    }
    const many = profiles.length > 1;
    const roster: TodoRoster = {
      people: named.map(({ profile, name, avatar }) => ({
        token: profile.id,
        profile: profile.id,
        // Only the first profile linking a person answers to an older build's `person.*`, seen or
        // not: where it is hidden, the next one linking them must not be taken for it.
        ...(profile.person !== undefined &&
          Profiles.tokenProfile(profiles, profile.person) === profile.id && {
            person: profile.person,
          }),
        name,
        ...(avatar !== undefined && { avatar }),
      })),
      takesAssignees: (listId) => many && notes.has(listId),
      ownerOf: (listId) => (config ? Profiles.listOwner(listId, config) : undefined),
    };
    this._rosterMemo = { from: config, hass: this.hass, registry, seen, key, roster };
    return roster;
  }

  /** The configuration `_todoConfig` last built, and what from. */
  private _todoConfigMemo?: { from: Types.Config; seen: object; config: Types.Config };

  /**
   * The configuration `todos.js` reads: the card's, or, where this viewer's conditions hide a part of
   * a profile, one whose lists take their look from what they see of it.
   */
  private get _todoConfig(): Types.Config {
    const { config } = this;
    const seen = config && Profiles.seenKey(config);
    if (!seen || !config._profiles) return config;
    const memo = this._todoConfigMemo;
    if (memo?.from === config && memo.seen === seen) return memo.config;
    const lists = Profiles.listsAsSeen(config._profiles, config);
    const built = { ...config, _profiles: { ...config._profiles, lists } };
    this._todoConfigMemo = { from: config, seen, config: built };
    return built;
  }

  /** The profiles `_todoProfiles` last built, and what they were built from. */
  private _profilesMemo?: { readonly key: string; readonly profiles: ReadonlyArray<TodoProfile> };

  /**
   * The card's profiles as the to-do surfaces group by them (backlog item 821): each with its
   * name, color, avatar and the lists under it this viewer's conditions show. The same array
   * while they stay.
   *
   * @returns The profiles
   */
  private _todoProfiles(): ReadonlyArray<TodoProfile> {
    const roster = this._todoRoster();
    const gone = this._visibility.lists;
    const lists = this._todoSetup.lists;
    const byId = new Map(this.config?._profiles?.profiles.map((each) => [each.id, each]));
    const profiles = roster.people.map(({ token, name, avatar }) => {
      const profile = byId.get(token)!;
      return {
        id: profile.id,
        name,
        ...(profile.color !== undefined && { color: profile.color }),
        lists: profile.lists.filter((list) => lists.includes(list) && !gone.has(list)),
        ...(avatar !== undefined && { avatar }),
        ...(profile.avatar_size !== undefined && { avatarSize: profile.avatar_size }),
      };
    });
    const key = JSON.stringify(profiles);
    if (this._profilesMemo?.key === key) return this._profilesMemo.profiles;
    this._profilesMemo = { key, profiles };
    return profiles;
  }

  /** The card's own width, where `_measuredWidthPx` is its layout's beside a docked sidebar. */
  private _cardWidthPx: number | null = null;

  /** Whether the card was being edited when the dock was last decided, null before then. */
  private _dockDecidedEditing: boolean | null = null;

  /** Whether the sidebar's open state was decided for this configuration yet (spec §6.3). */
  private _sidebarDecided = false;

  /**
   * The view this device picked with the toolbar's switcher, or null to follow `view`.
   * Never the configured view itself: choosing that clears the choice.
   */
  private _viewChoice: Types.EffectiveView | null = null;

  /**
   * Where a refresh someone asked for stands (`_requestRefresh`): `idle` when none is under
   * way, and then the button and the corner spinner follow `isLoading` alone.
   */
  private _refreshPhase: Toolbar.RefreshPhase = 'idle';

  /** Refreshes someone asked for that ended in a failure, so its row says it again each time. */
  private _failuresSaid = 0;

  /** Whether a failed calendar's Retry held focus as the coming render began. */
  private _retryHeldFocus = false;

  /** Bumped by every refresh someone asks for and on disconnect, so a stale step never lands. */
  private _refreshTicket = 0;

  /** The timer that moves `_refreshPhase` on to its next step. */
  private _refreshPhaseTimer: ReturnType<typeof setTimeout> | undefined;

  /**
   * Set for a moment after a press on reset did its work: while the button shows its check, then
   * while it fades out still showing it (`_confirmReset`); the timer that moves it on.
   */
  private _resetConfirmation: 'showing' | 'leaving' | null = null;

  private _resetConfirmTimer: ReturnType<typeof setTimeout> | undefined;

  /**
   * A refresh someone asked for, waiting for the load that replaced its own, or for days in view beside the
   * card's page, before it shows how it went (`_requestRefresh`); and whether its own came to nothing.
   */
  private _refreshAwaitsLoad: { ticket: number; startedAt: number; rejected: boolean } | null =
    null;

  /** The lists as far as their visibility goes (`_listEntries`), and what they were read from. */
  private _listEntriesCache?: {
    source: unknown;
    lists: ReadonlyArray<Visibility.ListEntry>;
  };

  /** Every id the visibility conditions take off the card (`_goneIds`), and from what judgment and entries. */
  private _goneIdsCache?: {
    visibility: Visibility.EntryVerdicts;
    entities: unknown;
    ids: ReadonlySet<string>;
  };

  /** The configuration widths are fitted against (`_widthConfig`), and what it was made from. */
  private _widthConfigCache: {
    config: Types.Config;
    visibility: Visibility.EntryVerdicts;
    gridLanes: number | null;
    timeFont: number | undefined;
    fitted: Types.Config;
  } | null = null;

  /** How many of Grid's lanes its days were last fitted with (`_syncGridLanes`). */
  private _gridLanesFitted: number | null = null;

  /**
   * What the entries' visibility conditions decide now (`_refreshVisibility`): the entries they
   * hide, and the calendars all of whose entries they hide, which the card treats as though they
   * were not on it. Judged again before every update, and replaced only when the answer changes,
   * so the memos keyed on it keep their hits.
   */
  private _visibility: Visibility.EntryVerdicts = Visibility.NO_VERDICTS;

  /** Whether the update under way judged the conditions differently from the one before. */
  private _visibilityChanged = false;

  /** Whether a to-do's write judged the conditions since the card last drew, and they had changed. */
  private _judgedAhead = false;

  /** A `screen` condition's media query, and how to stop listening to it. */
  private _visibilityQueries = new Map<string, () => void>();

  /** The timer for the next moment a `time` condition can change its answer. */
  private _visibilityTimerId: number | null = null;

  /** The moment `_visibilityTimerId` is set for. */
  private _visibilityTimerAt: number | null = null;

  /** Core's answers to the conditions only it can judge; an answer asks for an update. */
  private readonly _coreConditions = new CoreConditions(() => {
    Logger.debug('Visibility: Home Assistant answered a condition');
    this.requestUpdate();
  });

  /**
   * What the action row held when it was last drawn, as the start group's plan reckons with it,
   * so a resize can tell whether the plan moves before anything is drawn again
   * (`_syncToolbarLabels`).
   */
  private _toolbarRow: ToolbarFold.ActionRow | null = null;

  /**
   * The folds to make at the width where the row the plan drew did not fit on one line, and what
   * the row held then: the fewest of the start group's controls, then the switcher collapsed. See
   * `_syncStartFoldFit`.
   */
  private _startFoldGuard: {
    widthPx: number;
    signature: string;
    request: ToolbarFold.FoldRequest;
  } | null = null;

  /**
   * The start group's control that held focus as the coming render began, which the menu button
   * takes over where that render folds it (`_handFocusToMenu`).
   */
  private _focusBeforeFold: ToolbarFold.StartControl | null = null;

  /**
   * What the start group's menu held when it was last drawn, and the configuration and width it
   * was drawn for, or null where no menu was drawn (`_noteStartMenu`).
   */
  private _startMenuDrawn: StartMenuDrawn | null = null;

  /** The controls the start group's menu drew a row for in the last render (`menuControls`). */
  private _startMenuHeld: ReadonlyArray<ToolbarFold.StartControl> = [];

  /**
   * The menu drawn as the coming render began, where its button held focus, so the first control
   * it held takes focus where the card widens and the menu unfolds (`_handFocusFromMenu`). Kept
   * across the updates the row's own fit check asks for, until the row settles.
   */
  private _menuFocusBefore: StartMenuDrawn | null = null;
  private _menuFocusCarried = false;

  /**
   * Whether the card's tap held focus as the coming render began, on the card itself or on the
   * control standing in for it (`_tapControl`), which `_keepTapFocus` hands to whichever of the
   * two that render draws.
   */
  private _tapFocusBefore: 'card' | 'control' | 'hold' | null = null;

  /**
   * Counts fonts finishing loading while the toolbar is shown, since a chip or the month may
   * change width.
   */
  private _toolbarFontGeneration = 0;

  private _toolbarFontsCleanup: (() => void) | null = null;

  /** The width the switcher's words needed in the toolbar drawn last, which `_syncToolbarLabels` watches for. */
  private _toolbarLabelMinWidthPx: number | null = null;

  /**
   * The search behind the toolbar's magnifier: its year-wide load, kept in memory for this card,
   * and the panel open on it. Made at the first press.
   */
  private _search: SearchSession | null = null;

  /**
   * The event a search pick rings: from the pick until its ring has shown for `SEARCH_RING`, or
   * the page asked for turned out not to draw it. `page` is the page the pick asked for, the only
   * one the ring is drawn on; `day` the result's own day; `until` is set once it is drawn; `focus`
   * until focus has moved to it. `listFitted` is set once a narrow month's list has been fitted
   * in a render that holds the pick, which is the only fit it routes against; `inPanel` once it
   * has been routed to a day's panel, behind "+N more" (`_syncSearchRing`).
   */
  private _searchRing: {
    target: Search.RingTarget;
    page: string | null;
    day: string;
    until?: number;
    focus: boolean;
    listFitted: boolean;
    inPanel: boolean;
  } | null = null;

  private _searchRingTimer?: ReturnType<typeof setTimeout>;

  /** Whether the render just made drew the event a pick rings (`Search.ringIn`). */
  private _searchRingDrawn = false;

  /** Whether its days held that event at all, drawn or behind a "+N". */
  private _searchRingOnPage = false;

  /**
   * The day a wide month holds the event a pick rings on but draws it only in its "+N more", in
   * the render just made: that day's panel is where the ring is drawn (`_syncSearchRing`).
   */
  private _searchRingBehindMore: Date | null = null;

  /**
   * The first day Grid draws the all-day event a pick rings on, in the render just made, and its
   * column, or null. Its band may count the event in that day's "+N more" rather than draw it, which
   * only the draw knows (`layoutBand`, its rows kept for to-dos included), so `_syncSearchRing`
   * reads it there once drawn (RV1 finding 24).
   */
  private _searchRingGridDay: { column: string; day: Date } | null = null;

  /**
   * Whether the render just made holds the event a pick rings in a narrow month's list the card
   * has not fitted yet, which may list it or leave it behind "+N more": the ring waits for the fit
   * (`_syncSearchRing`).
   */
  private _searchRingPending = false;

  /**
   * Whether no search panel is open or closing, and Home Assistant has had its moment to put
   * focus back on the magnifier: only then may a ringed event take focus, which that would move
   * back otherwise.
   */
  private _searchPanelGone = true;

  /** The to-do a search picked, revealed once the panel has gone (`_searchGone`). */
  private _searchTodoPick: Search.SearchRow | null = null;

  /**
   * Whether the card is opening a picked result's place, the calendar, the To-dos view or the
   * sidebar: found, not chosen, so the card starts where it did the next time (`_storeTodoChoice`).
   */
  private _finding = false;

  /** Runs what opens a picked result's place. */
  private _find(open: () => void): void {
    this._finding = true;
    try {
      open();
    } finally {
      this._finding = false;
    }
  }

  /** Lets go of the press that waits for the dialogs' file, if one does (`_withDialogs`). */
  private _dropWaitingPress?: () => void;

  /** Stops watching for what lets a pick go before it is shown (`watchPick`). */
  private _pickWatch?: () => void;

  /**
   * How `handleAction` runs the actions only the card knows, for one press.
   *
   * @param context - Where the press landed, which `add-event` starts the new event on; none
   *   for a press read by its day alone, or with no day under it, such as the keyboard on the card
   * @param origin - Where the press was, for the cue while the dialog loads
   * @param day - The day the press landed on, which `overlay` opens the card full size on and
   *   `add-event` adds on where no context names one (`_actionDayAt`); none where it landed on no
   *   day, which is the date in view to both
   * @param form - The form `add-event` opens: a press on the card's, the Day Panel's, or a toolbar
   *   button's own
   * @returns The callbacks
   */
  private _cardActions(
    context?: Activation.DayHit | null,
    origin?: Feedback.PressOrigin,
    day?: number | null,
    form: AddForm = 'press',
  ): Actions.CardActionCallbacks {
    return {
      expand: () => this.toggleExpanded(),
      refresh: () => this._requestRefresh(),
      addEvent: () => {
        if (!this._addTodoInLane(context ?? undefined, origin)) {
          this._addEventAt(context ?? undefined, origin, day ?? undefined, form);
        }
      },
      reset: () => this._resetFromAction(),
      overlay: () => this._openOverlay(origin, day ?? undefined),
      back: (action) => this._goBack(action),
    };
  }

  /**
   * The card's `back` action: back to the page before this one where Home Assistant navigated
   * here from a page of its own, as its back arrow does, and otherwise this page replaced by the
   * action's `navigation_path`, else by the root of this dashboard (`Back.backStep`). In an
   * overlay it closes the overlay, which is what Home Assistant's own Back does there.
   *
   * The fallback goes through Home Assistant's own `navigate` action, so the card writes no
   * history of its own and Home Assistant routes the page as it routes any other. Nothing runs
   * while the card is being edited: leaving the page would take the editor with it.
   *
   * @param action - The action pressed, for its `navigation_path`
   */
  private _goBack(action: Types.ActionConfig): void {
    if (this._isBeingEdited) {
      Logger.debug('Not going back while the card is being edited');
      return;
    }
    if (this.overlayFrame) {
      Logger.debug('Going back closes the overlay');
      this.overlayFrame.close();
      return;
    }

    const stepped = dayHistory.leaving();
    if (stepped) {
      void stepped.then(() => this._goBack(action));
      return;
    }

    const step = Back.backStep(
      window.history.state,
      window.location.pathname,
      action.navigation_path,
    );
    if (step.kind === 'history') {
      Logger.debug('Going back to the page before this one');
      window.history.back();
      return;
    }

    Logger.debug(`No page of Home Assistant's behind this one; going to ${step.path}`);
    Actions.fireHassAction(
      this,
      { tap_action: { action: 'navigate', navigation_path: step.path, navigation_replace: true } },
      'tap',
    );
  }

  /**
   * Set when a calendar changed while the card was away from home: home's cached events may
   * predate the change, and nothing refreshes them meanwhile, so the way home fetches.
   */
  private _homeStale = false;

  private _effectiveView: Types.EffectiveView = 'list';

  /**
   * What Home Assistant configured the card with, the very object, in a holder made anew each time
   * it does. Never read here: the editor finds its own card among a stack's by the object
   * (`views/pick.ts` › `findEditedCard`), and tells by the holder whether Home Assistant
   * configured the card since (`views/scope-preview.ts`).
   */
  given?: { readonly config: unknown };

  /** Whether the card was a preview, or on a dashboard being edited, when it last said so. */
  private _saidEdited = false;

  private _previewSwitching = false;
  private _previewChoice?: Types.SwitcherEntry;
  private _previewFit?: ViewConfig.ColumnFit;

  /**
   * Whether the paired editor's preview draws the card as full size does, which it has no overlay for:
   * no phone's page stands behind it. Nothing of the configuration says so.
   */
  setPreviewFullSize(full: boolean): void {
    if (this._previewsFullSize === full) return;
    this._previewsFullSize = full;
    this.requestUpdate();
  }

  private _previewsFullSize = false;

  /**
   * Enables temporary layout switching only in the paired editor preview.
   *
   * @param enabled - Whether the paired editor allows switching
   */
  setLayoutPreviewSwitching(enabled: boolean): void {
    if ((enabled && !(this.preview && this.editMode)) || this._previewSwitching === enabled) return;
    this._previewSwitching = enabled;
    if (!enabled) {
      this._setPreviewChoice(undefined);
      this._modes.forgetPreview();
    }
    this.requestUpdate();
  }

  /**
   * The rows of a section the card has by itself and holds (`DefaultHeightController.rowsHeld`), which
   * the editor reads off its preview's card.
   */
  get rowsHeld(): number | undefined {
    return this._ownHeight.rowsHeld;
  }

  /**
   * Has the card keep the height it has as written while the paired editor draws another layout in it
   * (`DefaultHeightController.keep`).
   *
   * @param on - Whether to
   */
  keepWrittenHeight(on: boolean): void {
    this._ownHeight.keep(on);
  }

  private get _previewCanSwitch(): boolean {
    return this.preview && this.editMode && this._previewSwitching;
  }

  /** Whether the card is in its place on a dashboard that is being edited, not in a preview. */
  private get _editedInPlace(): boolean {
    if (!this._isBeingEdited || !this.isConnected) return false;
    return (this._onDashboard ??= standsOnDashboard(this));
  }

  /** What {@link _editedInPlace} found around the card, for as long as it stays there. */
  private _onDashboard?: boolean;

  private get _previewLayout(): Types.EffectiveView {
    const choice = this._previewChoice;
    return choice && choice !== 'todos' ? choice : this.config.view;
  }

  private _setPreviewChoice(choice: Types.SwitcherEntry | undefined, again = false): void {
    if (choice === this._previewChoice && !again) return;
    this._previewChoice = choice;
    this._previewFit =
      choice && choice !== 'todos'
        ? ViewConfig.resolveColumnFitIfPicked(choice, this._fitConfig, this._measuredWidthPx)
        : undefined;
    this._effectiveConfigCache = undefined;
    this._reconcileDock();
    this.requestUpdate();
  }

  /**
   * Day columns actually rendered, after any width-driven reduction.
   */
  private _columnCount = 0;

  /** Whether they stand in two rows (`ViewConfig.stacksDays`). */
  private _twoRows = false;

  /** Whether Columns' lanes are named over their days (`ViewConfig.ColumnFit`). */
  private _namesOver = false;

  /** The layout drawn, as the next fit holds against it. */
  private get _fitDrawn(): ViewConfig.ColumnFit {
    return {
      view: this._effectiveView,
      columns: this._columnCount,
      ...(this._twoRows && { rows: 2 }),
      ...(this._namesOver && { namesOver: true }),
    };
  }

  /**
   * What the layout makes of the card's whole width, and of what an open to-do sidebar leaves it. The
   * margin that keeps a number of days on screen goes by the days before, so each width goes by its own:
   * opening or closing the lists brings back what stood there. Null where a layout was picked or
   * configured since, of which that width was never asked.
   */
  private _fits: BesideLists.WidthFits = BesideLists.NO_FITS;

  /**
   * Draws another layout from here on.
   *
   * @param fit - The layout
   * @param fits - What each of the two widths makes of it, where they were asked
   * @returns Whether it is another than was drawn
   */
  private _takeFit(fit: ViewConfig.ColumnFit, fits = BesideLists.NO_FITS): boolean {
    this._fits = fits;
    if (ViewConfig.sameFit(fit, this._fitDrawn)) return false;
    this._effectiveView = fit.view;
    this._columnCount = fit.columns;
    this._twoRows = fit.rows === 2;
    this._namesOver = fit.namesOver === true;
    return true;
  }

  /**
   * Draws another layout for want of room or for more of it, on the page it has: a reader keeps their
   * place and the focus where List and Day Cards take each other's place, where Day Cards draw more
   * days, fewer or in other rows, or their lanes' names elsewhere, and where Grid draws more days or
   * fewer.
   *
   * @param fit - The layout
   * @param fits - What each of the two widths makes of it, where they were asked (`_takeFit`)
   * @param lists - Whether the lists just opened or closed, which goes back to where the days stood then
   * @returns Whether it is another than was drawn
   */
  private _redrawFit(
    fit: ViewConfig.ColumnFit,
    fits = BesideLists.NO_FITS,
    lists?: 'opened' | 'closed',
  ): boolean {
    const listsDays = (view: Types.EffectiveView) => view !== 'month' && view !== 'year';
    const drawn = this._fitDrawn;
    const reads =
      !ViewConfig.sameFit(fit, drawn) &&
      this.hasUpdated &&
      listsDays(fit.view) &&
      listsDays(drawn.view);
    const read = reads ? this._reading.hold() : null;
    if (!this._takeFit(fit, fits)) return false;
    if (!reads || !lists || !this._reading.standAsLists(lists === 'opened')) {
      this._refitPage();
      this._keepDayRead(read?.day ?? null);
    }
    this._reading.aim();
    return true;
  }

  private _datePicker?: { close: () => void; current: () => boolean };

  /** Whether the day panel open was opened from a narrow month, whose form it goes with. */
  private _dayPanelNarrow = false;

  /** The open day panel, while one is (`_openDayPanel`). */
  private _dayPanel: DayPanel.DayPanelHandle | null = null;

  private _gridScaleRaf: (() => void) | null = null;

  private _resizeObserver: ResizeObserver | null = null;

  /**
   * Bare `requestUpdate()` calls other than the now line's own repaint, and how many of them
   * the last `updated()` had already seen.
   *
   * A bare call leaves `changedProperties` empty, so an update it causes looks the same as
   * one the now-line tick causes. They need opposite treatment: a tick moves one line and must
   * not refit every block (it rewrote 268 unchanged attributes a minute on a modest week, 3,017
   * with ~500 events), while the others — a new cascade threshold, a width change, a forecast
   * arriving — do change what is drawn. A counter rather than a flag, because two causes can
   * land in one update, and because the scale passes call `requestUpdate()` from inside
   * `updated()` itself, which a flag reset there would swallow.
   */
  private _bareUpdateRequests = 0;
  private _bareUpdateRequestsSeen = 0;

  /** Whether a Summary that scrolls on asks for its next days, and whether nothing else has since a draw. */
  private _movingDays = false;
  private _onlyMoved = false;

  /**
   * True only while a repaint that moves no block is requesting itself (`_repaintInPlace`): the
   * now line's tick, the minute tick of countdowns and progress bars (`_tickClock`), or a to-do's
   * status (`_makeTodoHost`). None counts as a bare request; what Grid draws of the to-dos says
   * for itself when it moved (`TodoRuntime.gridMoved`).
   */
  private _repaintingInPlace = false;

  /**
   * Whether a bare `requestUpdate()`, a clock repaint's included, is waiting in the current
   * batch. `shouldUpdate` skips a batch whose only change is a `hass` that changed nothing
   * drawn, and must never skip one that also carries such a request: a registry color or a
   * forecast arriving in the same microtask as an unrelated state tick would be lost.
   */
  private _bareUpdatePending = false;

  /**
   * The properties named in the update requests of the current batch, and the `hass` before its
   * first, so `scheduleUpdate` can tell, before Lit runs `shouldUpdate`, whether the batch will
   * draw (`_pendingDraws`). Kept from `requestUpdate`, which Lit calls before the field
   * initializers run, so read with `?.`.
   */
  private _pendingNames?: Set<PropertyKey>;
  private _pendingHassBefore?: Types.Hass;

  /**
   * Lets a draw go that waits for a view to have come in (`Relay.settled`), as one asked for by
   * somebody never does.
   */
  private _endNewsWait?: () => void;

  /**
   * One-shot timer for the next time the card draws something different with nothing else
   * changing, and the instant it is set for; see `_nextClockRepaint`.
   *
   * Every unrelated `hass` update used to repaint the card, and that is what kept a countdown,
   * a progress bar and the marks of today moving. The card skips those renders now
   * (`shouldUpdate`), so this repaints in their place.
   */
  private _clockTimerId: number | null = null;

  private _clockTimerAt: number | null = null;

  /** The local day it was set on. */
  private _clockTimerDay: string | null = null;

  /**
   * One-shot timer for the next local midnight, held while something on the card moves then
   * and nothing else notices; see `_wantsMidnightTimer`.
   *
   * It re-renders and asks for a cache load, which fetches only if the requested window moved.
   */
  private _midnightTimerId: number | null = null;

  /** The local day the midnight timer was set on, so a midnight it slept through is noticed. */
  private _midnightArmedDay: string | null = null;

  /** Whether the configured start date follows today, for the start date it was worked out for. */
  private _followsTodayCache: { startDate: string | undefined; follows: boolean } | null = null;

  /**
   * One-shot timer for the next moment a timed event starts or ends, or `allday_expires_at`
   * retires an all-day one, held in list, column and month view and in a grid without its now line,
   * and the instant it is set for.
   *
   * Those views otherwise repaint only when something they draw changes, so an event could keep
   * its "Now" label, or a finished one stay on screen under `show_past_events: false`, until
   * the next refresh. A timeout per boundary rather than a tick: a day with eight events costs
   * sixteen repaints, not 1,440. A grid with its now line needs none of it, because the line's
   * tick already repaints every minute.
   */
  private _nowBoundaryTimerId: number | null = null;

  private _nowBoundaryAt: number | null = null;

  /**
   * The event list and configuration the armed boundary was computed from, so an unrelated
   * update skips the scan.
   */
  private _nowBoundaryEvents: ReadonlyArray<Types.CalendarEventData> | null = null;

  private _nowBoundaryConfig: Types.Config | null = null;

  /**
   * Pending trailing timer for the last width measurement.
   */
  private _widthSettleTimerId: number | null = null;

  /**
   * Observers and pending work for `scroll_long_titles`.
   *
   * Kept apart from the grid disclosure observer above, which reshapes layout by hiding
   * detail rows and so has to suppress its own re-entrancy. Title scrolling only ever adds
   * a transform animation and inline custom properties, and neither resizes the box the
   * observer measures, so it needs no such guard.
   */
  private _titleScrollObserver: ResizeObserver | null = null;
  private _titleScrollIntersectionObserver: IntersectionObserver | null = null;
  private _titleScrollMutations: MutationObserver | null = null;
  private _titleScrollRaf: (() => void) | null = null;
  private _titleScrollFontsCleanup: (() => void) | null = null;
  private _titleMotion: TitleMotionController | null = null;

  /**
   * Observers and pending work for fitting the time to titles that wrap beside it; see
   * `_syncTitleFits`.
   */
  private _titleFitObserver: ResizeObserver | null = null;
  private _titleFitMutations: MutationObserver | null = null;
  private _titleFitRaf: (() => void) | null = null;
  private _titleFitFontsCleanup: (() => void) | null = null;

  //-----------------------------------------------------------------------------
  // COMPUTED GETTERS
  //-----------------------------------------------------------------------------

  /**
   * Safe accessor for hass - always returns hass object or null
   */
  get safeHass(): Types.Hass | null {
    return this.hass || null;
  }

  /**
   * Get the effective language to use based on configuration and HA locale
   */
  get effectiveLanguage(): string {
    if (!this._language && this.hass) {
      this._language = Localize.getEffectiveLanguage(this.config.language, this.hass.locale);
    }
    return this._language || 'en';
  }

  /**
   * Get events grouped by day
   */
  get groupedEvents(): Types.EventsByDay[] {
    const config = this.effectiveConfig;
    // With everybody who has a lane hidden none is drawn, and what is left is grouped as without
    // lanes: a timed event of a profile without one then stands in Grid's hours.
    const laneless = lanesOn(config, this.effectiveView) && this._lanes.lanesDrawn.length === 0;
    const days = EventUtils.groupEventsByDay(
      this._shownEvents,
      laneless ? { ...config, lanes: false } : config,
      this.isExpanded,
      this.effectiveLanguage,
      this.effectiveView,
      this.hass,
    );
    // Where no calendar answered, the notice is not drawn at all.
    if (this._emptyDays !== 'partial') return days;
    // Not even the card's own `empty_day_text` may call a day free that a failed calendar may fill.
    const summary = Localize.getTranslations(this.effectiveLanguage).noEventsLoaded;
    return days.map((day) =>
      day.events.some((event) => event._isEmptyDay)
        ? {
            ...day,
            events: day.events.map((event) =>
              event._isEmptyDay ? { ...event, summary, _isCustomEmptyText: true } : event,
            ),
          }
        : day,
    );
  }

  /**
   * What the card may say of a day without events (backlog item 782): nothing while no calendar it
   * shows has answered, only what the calendars that loaded say while another failed, else that the
   * day has none. A failed calendar the filter or its conditions hide takes nothing from a day.
   */
  private get _emptyDays(): MonthRender.EmptyDays {
    if (this._pageAhead) return 'unknown';
    if (this._failedEntities.length === 0 || this._shownFailures.length === 0) return 'known';
    if (!this._shownCalendarAnswered()) return 'unknown';
    const hidden = this._addEventHiddenIds;
    return this._shownFailures.some((id) => !hidden.has(id)) ? 'partial' : 'known';
  }

  /** What the calendar filter hides, and whom a viewer hides with the lane they share. */
  private get _hiddenNow(): ReadonlySet<string> {
    return this._joinHidden(this._calendarFilter.activeHiddenCalendars);
  }

  private _joinedHidden: {
    readonly hidden: ReadonlySet<string>;
    readonly others: ReadonlySet<string>;
    readonly joined: ReadonlySet<string>;
  } | null = null;

  private _joinHidden(hidden: ReadonlySet<string>): ReadonlySet<string> {
    const others = this._lanes.othersHidden;
    if (others.size === 0) return hidden;
    if (hidden.size === 0) return others;
    const was = this._joinedHidden;
    if (was?.hidden === hidden && was.others === others) return was.joined;
    const joined = new Set([...hidden, ...others]);
    this._joinedHidden = { hidden, others, joined };
    return joined;
  }

  /**
   * The events the card draws: `events` without those of the calendars the legend hides, and
   * without those of the entries their visibility conditions hide.
   *
   * `events` itself while nothing is hidden, so every memo keyed on it keeps its hits. Taken
   * before anything else is decided, so expiry, `days_of_week`, which copy of a duplicate wins,
   * the compact limits and the empty days all see only the calendars shown. What was loaded —
   * the cache, the page store, the failures — stays `events`.
   */
  private get _shownEvents(): Types.CalendarEventData[] {
    return this._shownOf(this.events);
  }

  /** What was shown of an array of events, and what was hidden then. */
  private readonly _shownOnce = new WeakMap<
    Types.CalendarEventData[],
    {
      hidden: ReadonlySet<string>;
      visibility: Visibility.EntryVerdicts;
      shown: Types.CalendarEventData[];
    }
  >();

  /**
   * Of any events, such as those of a month the card holds beside its own, the ones it draws.
   *
   * @param events - The events, processed as the card's are
   * @returns Those shown: the same array while the same is hidden, and `events` itself while nothing is
   */
  private _shownOf(events: Types.CalendarEventData[]): Types.CalendarEventData[] {
    const hidden = this._hiddenNow;
    const visibility = this._visibility;
    if (hidden.size === 0 && visibility.hidden.size === 0) return events;

    const once = this._shownOnce.get(events);
    if (once && once.hidden === hidden && once.visibility === visibility) return once.shown;

    const shown = events.filter((event) => this._eventShown(event, hidden));
    this._shownOnce.set(events, { hidden, visibility, shown });
    return shown;
  }

  /**
   * Whether the card draws an event: neither its calendar hidden by the legend nor its entry
   * hidden by its visibility conditions.
   *
   * @param event - An event, matched to the entry that admitted it
   * @param hidden - The calendars the legend hides now
   * @returns True to draw it
   */
  private _eventShown(
    event: Types.CalendarEventData,
    hidden: ReadonlySet<string> = this._hiddenNow,
  ): boolean {
    return (
      !Profiles.entryFiltered(event._matchedConfig, hidden, event._entityId) &&
      !Visibility.entryHidden(event, this._visibility)
    );
  }

  /**
   * Judges the entries' visibility conditions again, before an update: none while the card is
   * being edited, which shows every calendar, as Home Assistant's own preview shows a card its
   * conditions hide.
   *
   * The answer is kept where it did not change, so `_shownEvents` and every memo after it keep
   * their hits; `_visibilityChanged` says whether this update changed it.
   */
  private _refreshVisibility(): void {
    const next = this._isBeingEdited
      ? Visibility.NO_VERDICTS
      : Visibility.judgeEntries(
          [...(this.config.entities ?? []), ...Profiles.chipConditions(this.config)],
          {
            hass: this.hass,
            now: Date.now(),
            matches: mediaMatches,
            core: (key) => this._coreConditions.answer(key, this.hass),
          },
          this._listEntries,
        );
    const moved = !Visibility.sameVerdicts(next, this._visibility);
    this._visibilityChanged = moved || this._judgedAhead;
    this._judgedAhead = false;
    if (moved) {
      const listsShown = this._listsShown;
      this._visibility = next;
      Logger.debug(
        `Visibility: ${next.hidden.size} entr${next.hidden.size === 1 ? 'y' : 'ies'} and ` +
          `${next.lists.size} list${next.lists.size === 1 ? '' : 's'} hidden`,
      );
      // A viewer who now sees a list, or no longer sees any, gains or loses the sidebar.
      if (this._listsShown !== listsShown && this._cardWidthPx !== null) this._reconcileDock();
    }
    const { _profiles: projection } = this.config;
    if (this._seenAs?.projection === projection && this._seenAs?.visibility === this._visibility) {
      return;
    }
    const gone = this._visibility;
    this._seenAs = { projection, visibility: gone };
    Profiles.seeProfiles(
      this.config,
      gone === Visibility.NO_VERDICTS
        ? undefined
        : (source) =>
            typeof source === 'string'
              ? gone.lists.has(source)
              : Visibility.configEntryHidden(source, gone),
    );
  }

  /** The profiles and the judgment `Profiles.seeProfiles` was last told of. */
  private _seenAs?: { projection: unknown; visibility: Visibility.EntryVerdicts };

  /**
   * The card's lists as far as their visibility goes (backlog item 671): the opener's in the
   * full-size overlay, as `todos.js` reads them; none on a card without lists.
   */
  private get _listEntries(): ReadonlyArray<Visibility.ListEntry> {
    if (this._todoSetup.kind === 'none') return NO_LIST_ENTRIES;
    const source = this.overlayFrame?.todos?.lists ?? this.config.todo_lists;
    const cache = this._listEntriesCache;
    if (cache && cache.source === source) return cache.lists;
    const lists = this.overlayFrame?.todos?.lists ?? TodoConfig.listVisibility(source);
    this._listEntriesCache = { source, lists };
    return lists;
  }

  /**
   * Every id the visibility conditions take off the card for this viewer: the calendars every
   * entry of which they hide, and the lists they hide (backlog item 671). The filter neither
   * lists nor counts them, and keeps what it was set to for when they show again.
   */
  private get _goneIds(): ReadonlySet<string> {
    const visibility = this._visibility;
    if (visibility.lists.size === 0 && visibility.hidden.size === 0) return visibility.calendars;
    const cache = this._goneIdsCache;
    if (cache?.visibility === visibility && cache.entities === this.config?.entities) {
      return cache.ids;
    }
    const ids = new Set([...visibility.calendars, ...visibility.lists]);
    this._identitiesGone(visibility, ids);
    this._goneIdsCache = { visibility, entities: this.config?.entities, ids };
    return ids;
  }

  /**
   * Adjusts the gone ids to the filter's units: a profile's unit is gone once every entry in it is
   * hidden by conditions, and back once one shows.
   */
  private _identitiesGone(visibility: Visibility.EntryVerdicts, ids: Set<string>): void {
    const entities = this.config?.entities;
    if (!Profiles.hasOwnedEntries(entities)) return;
    for (const unit of Profiles.filterUnits(entities)) {
      const visible = new Set(
        unit.entries
          .filter(
            (entry) =>
              !Visibility.configEntryHidden(entry as Types.EntityConfig | string, visibility),
          )
          .map((entry) =>
            typeof entry === 'string' ? entry : (entry as Types.EntityConfig | null)?.entity,
          ),
      );
      if (visible.size === 0) ids.add(unit.key);
      else ids.delete(unit.key);
      if (unit.profile !== undefined && unit.entityIds.length > 1) {
        for (const entity of unit.entityIds) {
          if (!visible.has(entity)) ids.add(Profiles.sourceKey(unit.key, entity));
        }
      }
    }
  }

  /**
   * Whether this viewer sees a list of the card: one its visibility conditions do not hide. A card
   * whose conditions hide every list draws no sidebar, `◧` or To-dos view for them, as a card
   * without lists would not (backlog item 671).
   */
  private get _listsShown(): boolean {
    const gone = this._visibility.lists;
    return gone.size === 0 || this._todoSetup.lists.some((id) => !gone.has(id));
  }

  /**
   * The calendars the card shows: every one on it, without those whose every entry its
   * visibility conditions hide.
   *
   * @returns Their entries, in the configured order
   */
  private get _shownEntries(): Array<string | Types.EntityConfig> {
    const hidden = this._visibility.calendars;
    if (hidden.size === 0) return this.config.entities;
    return this.config.entities.filter(
      (entry) => !hidden.has(typeof entry === 'string' ? entry : entry.entity),
    );
  }

  /**
   * The configuration a layout's width is fitted against: the card's, with only the entries its
   * visibility conditions show this viewer, so a lane hidden from someone takes no room on their
   * card (`ViewConfig.laneFit`), and its lists reduced to the lanes they make their own
   * (`_lanes.seenLaneLists`), so the fit counts the lanes `_lanes.lanesDrawn` draws, and how many of
   * Grid's the calendar filter leaves (`_lanes.gridLanesFitted`). The card's own configuration
   * wherever no layout asks for lanes, or Grid does not, nothing hides an entry and the card has no
   * list, so the fit of such a card reads exactly what it always did.
   *
   * What docks beside the calendar is decided by this alone. What the calendar draws reads
   * `_fitConfig`.
   */
  private get _widthConfig(): Types.Config {
    const config = this._lanesConfig;
    // Said of no other card, whose configuration stays the very one it was.
    return this.config.column?.arrange === 'two_rows' && this._holdsSectionsSlot
      ? hostedConfig(config)
      : config;
  }

  /** `_widthConfig`, before what the card's host says. */
  private get _lanesConfig(): Types.Config {
    const config = this.config;
    const visibility = this._visibility;
    if (!ViewConfig.asksForLanes(config)) return config;
    const lists = this._lanes.laneLists(config);
    const gridLanes = this._lanes.gridLanesFitted(this._calendarFilter.menuOpen);
    const timeFont = this._gridTimeFontPx;
    if (
      visibility === Visibility.NO_VERDICTS &&
      lists === config.todo_lists &&
      gridLanes === null &&
      timeFont === undefined
    ) {
      return config;
    }

    const cache = this._widthConfigCache;
    if (
      cache?.config === config &&
      cache.visibility === visibility &&
      cache.gridLanes === gridLanes &&
      cache.timeFont === timeFont
    ) {
      return cache.fitted;
    }

    const fitted = this._fittedTo(config, gridLanes);
    this._widthConfigCache = { config, visibility, gridLanes, timeFont, fitted };
    return fitted;
  }

  /**
   * A configuration as a layout's width is fitted to it (`_widthConfig`).
   *
   * @param config - The card's, or one this viewer could pick in the mode menu
   * @param gridLanes - How many lanes Grid gives room, or null where it draws none
   */
  private _fittedTo(config: Types.Config, gridLanes: number | null): Types.Config {
    const visibility = this._visibility;
    const timeFont = this._gridTimeFontPx;
    return {
      ...config,
      ...(gridLanes !== null && { _gridLanes: gridLanes }),
      ...(timeFont !== undefined && { _gridTimeFontPx: timeFont }),
      entities:
        visibility.hidden.size === 0
          ? config.entities
          : config.entities.filter((entry) => !Visibility.configEntryHidden(entry, visibility)),
      todo_lists: this._lanes.seenLaneLists(config),
    };
  }

  /** Whether List draws lanes at a width, once they are on: not where it gives them up. */
  private _listLanesFit(widthPx: number | null): boolean {
    const list = { ...this.config.list, lanes: true };
    const config = this._fittedTo({ ...this.config, list } as Types.Config, null);
    const mode = ViewConfig.resolveListLaneMode(config, widthPx, null);
    return mode !== null && mode !== 'list';
  }

  /** The sizes Grid is drawn in that only the page can say, and their pixels as it changes them. */
  private readonly _fontProbe = new FontProbe(() => this._scheduleGridScaleSync());

  /** What the hours are drawn at where Grid's lanes share what they leave (`_gridTimeFontPx`). */
  private _gridTimeFontPx: number | undefined;

  /** The card's size as its observer last told, by which it knows a change from the first word. */
  private _sizeSeen?: string;

  /**
   * Has the boxes that hold a line of text, and List's dates, grow with text a device enlarges by itself.
   *
   * @param anew - Whether the text's size may be another by now
   */
  private _syncTextZoom(anew = false): void {
    if (anew) forgetTextZoom();
    // Days and dates are all that ask for it, so a card still loading has nothing laid out for it.
    if (this.isInitialLoad && this._todoSetup.kind === 'none' && !this._yearDrawn) return;
    syncTextZoom(this.renderRoot.querySelector('ha-card'));
  }

  /**
   * Says how tall an hour is and what stays over the hours, before anything on them is measured.
   *
   * Every event goes by both, and neither is known before the dates are laid out. So where a new grid
   * scrolls through the whole day its hours stay out of the first layout, or the browser would style
   * all of them for it and once more after it.
   */
  private _sizeHours(): void {
    const grid = this.renderRoot.querySelector('.grid-container.whole-day');
    const area = grid?.closest('.content-container');
    if (!grid || !area || !this._scroll.isNew(grid)) {
      this._gridRoom.fitHours();
      return;
    }
    grid.toggleAttribute('data-unlaid', true);
    this._gridRoom.fitHours((given) =>
      this._scroll.syncHeadPin(given ? area.clientHeight : Number.MAX_SAFE_INTEGER),
    );
    grid.removeAttribute('data-unlaid');
  }

  /** After every update: measures those sizes where the card can draw Grid with one. */
  private _syncFontProbe(): void {
    const { config } = this;
    const grid =
      this.effectiveView === 'grid' || ViewConfig.reachableViews(config).includes('grid');
    const { time, title } = grid ? ViewConfig.relativeGridFonts(config) : {};
    this._fontProbe.sync(
      this.renderRoot.querySelector('ha-card'),
      [time, title].filter((size) => size !== undefined),
    );
    this._readGridTimeFont();
  }

  /** Fits the card again where its hours are drawn at another size than it was fitted with. */
  private _readGridTimeFont(): void {
    const { time } = ViewConfig.asksForLanes(this.config, 'grid')
      ? ViewConfig.relativeGridFonts(this.config)
      : {};
    const px = time === undefined ? undefined : this._fontProbe.px(time);
    if (px === this._gridTimeFontPx) return;
    this._gridTimeFontPx = px;
    if (this._cardWidthPx === null) return;
    // As a card that opens with it would decide the sidebar.
    this._sidebarDecided = false;
    this._handleWidthMeasured(this._cardWidthPx);
    this.requestUpdate();
  }

  /**
   * The configuration a layout is fitted against: `_widthConfig`, marked where the height is too low
   * for Day Cards (`DayCardsFit`), and where an open to-do sidebar has the layout hold its days
   * (`BesideLists.besideListsConfig`), so all that asks what is drawn, or would be, gets one answer.
   */
  private get _fitConfig(): Types.Config {
    return this._besideLists(this._sidebarLayout, this._cardFitConfig);
  }

  /** `_fitConfig` for the card's whole width, the lists open or not. */
  private get _cardFitConfig(): Types.Config {
    return this._dayCards.low ? lowConfig(this._widthConfig) : this._widthConfig;
  }

  /** A configuration as a layout is fitted against it, beside the sidebar where that is open. */
  private _besideLists(view: Types.EffectiveView, config: Types.Config): Types.Config {
    const cardPx = this._cardWidthPx;
    if (cardPx === null || !this._docked || !this._sidebarShown) return config;
    return BesideLists.besideListsConfig(view, config, cardPx, this._fits.card ?? this._fitDrawn);
  }

  /** The line an option has for Grid's Day, which a day opened in place goes by. */
  private _gridDayLine(key: string): ReturnType<typeof ResolveV8.nearest> {
    return ResolveV8.nearest(this._upgrade.config, { layout: 'time_grid', mode: 'day' }, key);
  }

  /** Ends the watch that keeps presses off days waiting for another page. */
  private _staleWatch?: () => void;

  /** Keeps presses off the days drawn while they wait for another page's events. */
  private _refuseStale(): void {
    if (this._pages.drawsOtherPage === !!this._staleWatch) return;
    this._staleWatch?.();
    this._staleWatch = this._staleWatch ? undefined : refuseStalePresses(this.renderRoot);
  }

  /**
   * Opens the page on the day being read, where the one asked for would leave it out. A search
   * result's ring goes along, for what is left of its time.
   */
  private _keepDayRead(day: string | null): void {
    if (day === null) return;
    const at = Paging.pageStart(day);
    const { start, days } = this._pages.pageRange(this._pages.pageRequested);
    if (at >= start && at < Zone.at(Zone.year(start), Zone.month(start), Zone.date(start) + days)) {
      return;
    }
    this._takeRingAlong(() => this._pages.openOnDate(at));
  }

  /** Opens another page, which ends the ring of any other, so this one stands aside meanwhile. */
  private _takeRingAlong(open: () => void): void {
    const ring = this._searchRing;
    this._searchRing = null;
    open();
    if (!ring) return;
    ring.page = this._pages.pageRequested;
    this._searchRing = ring;
  }

  /**
   * Opens the view about to be drawn on what is read: a month, a year and a page of weeks at its day,
   * and any other view on the page it was read on where that holds the day, so that a list scrolled a
   * little takes today off no other view; else on a page that starts with the day.
   *
   * @param read - What is read
   */
  private _openOnRead({ day, page }: ReadingRow): void {
    const at = Paging.pageStart(day);
    const view = this._layoutView;
    const holds =
      view !== 'month' &&
      !this._pages.turnsByWeek &&
      Paging.rangeContains(this._pages.pageRange(page), at);
    if (view === 'year') this._year.yearToDay(at);
    else if (!holds) {
      this._pages.openOnDate(at);
      // A wide month marks it as a narrow one does.
      if (view === 'month') this._month.headingSelection = this._month.monthSelection;
      return;
    }
    this._month.monthSelection = null;
    this._month.monthFocusDay = null;
    this._pages.carriedDay = null;
    this._pages.goToPage(page === null ? null : Paging.pageStart(page));
  }

  /**
   * Opens the page a layout was on as another took its place, with what was selected on it.
   *
   * @param on - The page and the selection
   * @param day - The day being read, or undefined where none is
   * @returns Whether it is that page still, and not home by now, nor moved on past the day
   */
  private _openStand(on: PageStand, day: string | undefined): boolean {
    const page = on.page === null ? null : Paging.pageStart(on.page);
    if (
      day !== undefined &&
      this._layoutView !== 'year' &&
      this._pageMoved(on) &&
      !Paging.rangeContains(this._pages.pageRange(on.page), Paging.pageStart(day))
    ) {
      return false;
    }
    this._takeRingAlong(() => this._pages.goToPage(page));
    if (this._pages.pageRequested !== on.page) return false;
    this._pages.carriedDay = on.carried;
    this._month.monthSelection = on.selected;
    this._month.headingSelection = on.picked;
    this._month.monthFocusDay = null;
    return true;
  }

  /** Whether a page may begin with another day by now, as home and Year do past midnight. */
  private _pageMoved({ page, seen }: PageStand): boolean {
    return page === null && !Zone.sameDay(seen, new Date());
  }

  /** Draws Day Cards again, or List in their place, as the height for them came or went. */
  private _fitDayCards(): void {
    const layout = this._previewLayout;
    if (this._previewFit) {
      this._previewFit = ViewConfig.resolveColumnFitIfPicked(
        layout,
        this._fitConfig,
        this._measuredWidthPx,
      );
    }
    const fit = ViewConfig.resolveColumnFitIfPicked(
      this.requestedView,
      this._fitConfig,
      this._measuredWidthPx,
    );
    if (!this._redrawFit(fit)) this._reading.hold();
    this.requestUpdate();
  }

  /**
   * Fits Grid's days anew once the calendar filter leaves it more or fewer lanes, so hiding someone
   * brings back days asked for, and showing them again gives their lane its room. The first day in
   * view stays the first, or the day a switch carried there stays in view (`_refitPage`).
   */
  private _syncGridLanes(): void {
    const lanes = ViewConfig.laneFit(this._fitConfig, 'grid')?.count ?? null;
    if (lanes === this._gridLanesFitted) return;
    const first = this._gridLanesFitted === null || lanes === null;
    this._gridLanesFitted = lanes;
    if (first || this._effectiveView !== 'grid' || this._measuredWidthPx === null) return;
    const fit = ViewConfig.resolveColumnFitIfPicked('grid', this._fitConfig, this._measuredWidthPx);
    if (fit.columns === this._columnCount || fit.view !== 'grid') return;
    this._takeFit(fit);
    this._refitPage();
  }

  /**
   * The calendars that could not be loaded and that the card shows: the failures a viewer is
   * told about, and the only ones that keep the card from hiding, or from drawing its empty days
   * where nothing it shows answered (`_drawsDaysBesideFailures`).
   * Fetching, the cache and the next attempt read every failure (`_failedEntities`). Year has a load
   * of its own, and failures of its own.
   */
  private get _shownFailures(): string[] {
    if (this._yearDrawn) return [...this._year.yearFailures];
    const hidden = this._visibility.calendars;
    if (hidden.size === 0) return this._failedEntities;
    return this._failedEntities.filter((id) => !hidden.has(id));
  }

  /**
   * The same with those that failed for days in view past the card's page, where the days scroll on: what
   * the notice names, and a refresh that was asked for is judged by.
   */
  private get _namedFailures(): string[] {
    const beyond = this._yearDrawn ? [] : (this._endless?.failedInView ?? []);
    return [...new Set([...this._shownFailures, ...beyond])];
  }

  /**
   * Whether an event was kept from before its calendar failed, by the load it came from: that of the card's
   * page, or one beside it where the days scroll on. Such a one is neither changed nor deleted here.
   */
  private _isKept(event: Types.CalendarEventData): boolean {
    return this._endless?.hasFailed(event) ?? this._failedEntities.includes(event._entityId ?? '');
  }

  /** Whether none of the calendars this viewer sees loaded, which one row says for all. */
  private get _everyCalendarFailed(): boolean {
    const failed = this._shownFailures;
    const hidden = this._visibility.calendars;
    return (
      failed.length > 0 &&
      EventUtils.calendarEntityIds(this.config.entities).every(
        (id) => hidden.has(id) || failed.includes(id),
      )
    );
  }

  /**
   * What the lanes may say of the calendars that failed (`LanesController.tellFailures`). One Home
   * Assistant does not know is left to the notice, which shows its id.
   */
  private _laneFailures(): LaneFailures | null {
    const failed = this._shownFailures.filter((id) => this.hass?.states?.[id] !== undefined);
    if (failed.length === 0 || this._everyCalendarFailed) return null;
    return {
      failed: new Set(failed),
      known: (id) => this._drawnLoadedAt[id] !== undefined,
      note: (name, ids, aloud) =>
        Render.renderLaneFailure(
          name,
          ids,
          this.effectiveLanguage,
          this._refreshPhase !== 'idle',
          this._failuresSaid,
          aloud,
          () => this._retryFailed(),
        ),
    };
  }

  /**
   * Whether the days are drawn beside the notice naming the calendars that failed, rather than the
   * notice alone, when no shown calendar answered (`_shownCalendarAnswered`): they draw an
   * event kept from an earlier load (`_drawsShownEvent`). One the filter hides or the days no
   * longer draw, such as one that has ended, does not count (backlog items 863 and 877).
   *
   * Except where the days drawn hold to-dos: the lists answer apart from the calendars, so those
   * days are drawn with the to-dos on them whatever the calendars did, even where none answered
   * at all, and under Only Not Assigned too, which hides every calendar. The notice beside them
   * still names what failed.
   *
   * @param grouped - The card's days, grouped once for this draw (`groupedEvents`)
   * @param onScreen - The days the card would draw, to-dos composed in; asked only where the
   *   answer turns on them, and then what the card draws
   * @returns True to draw the days
   */
  private _drawsDaysBesideFailures(
    grouped: () => Types.EventsByDay[],
    onScreen: () => Types.EventsByDay[],
  ): boolean {
    return this._drawsShownEvent(grouped) || this._drawsTodosOnDays(onScreen);
  }

  /**
   * Whether the days the card would draw hold a to-do of a list shown.
   *
   * @param onScreen - Those days, to-dos composed in; asked only on a card that draws to-dos on them
   * @returns True where one does
   */
  private _drawsTodosOnDays(onScreen: () => Types.EventsByDay[]): boolean {
    return this._todoAxis && onScreen().some((day) => day.todos !== undefined);
  }

  /**
   * Whether the days the card would draw show an event, by the render's own tests: one of an
   * entry neither the filter nor its visibility conditions hide (`_shownEvents`), that has not
   * ended where past events are hidden, on a day the card draws and, in Grid, within its hours
   * (`Render.drawsEvent`), or Grid's "+N more" standing for such events (`Render.drawsMore`). A
   * narrow Month draws its marks and Day List from a day model of its own over the whole page
   * (`MonthDay.monthDayLists`), so it is asked that model.
   * Folded, an event the compact limits hold back until the card is unfolded counts too, as the
   * unfolded days would draw it, but only where a tap or hold can unfold the card
   * (`_hasExpandAction`): elsewhere nothing reaches it. Asked of the days before to-dos join them, which add none.
   *
   * @param grouped - The card's days (`groupedEvents`)
   * @returns True where they draw one
   */
  private _drawsShownEvent(grouped: () => Types.EventsByDay[]): boolean {
    if (this._shownEvents.length === 0) return false;
    const view = this.effectiveView;
    const config = this.effectiveConfig;
    const draws = (days: Types.EventsByDay[]): boolean => {
      const onScreen = this._daysOnScreen(days, this._pages.pageShown);
      return Render.drawsEvent(view, onScreen, config) || Render.drawsMore(view, onScreen, config);
    };
    if (draws(grouped())) return true;
    if (this._month.drawsNarrowMonth) {
      const lists = MonthDay.monthDayLists(
        this._shownEvents,
        config,
        this._month.monthRowsStart(this._pages.pageShown),
        this._month.monthPageDays,
        this.effectiveLanguage,
        this.hass,
      );
      if (lists.some((list) => list.length > 0)) return true;
    }
    if (this.isExpanded || !this._hasExpandAction || !this.hasCompactModeLimits()) return false;
    const unfolded = EventUtils.groupEventsByDay(
      this._shownEvents,
      config,
      true,
      this.effectiveLanguage,
      view,
      this.hass,
    );
    return draws(unfolded);
  }

  /**
   * Whether a calendar the card shows did not fail its last load: it answered, empty or not, or
   * its answer is still current. A calendar its visibility conditions hide does not count, and
   * neither does one the filter hides, read through the calendars its keys hide, a profile's and
   * one calendar of a profile's included (`_addEventHiddenIds`).
   *
   * @returns True where one answered
   */
  private _shownCalendarAnswered(): boolean {
    const failed = new Set(this._failedEntities);
    return this._calendarsShown.some((entityId) => !failed.has(entityId));
  }

  /** The calendars neither a visibility condition nor the filter keeps off the card. */
  private get _calendarsShown(): string[] {
    const hidden = this._visibility.calendars;
    const filterHides = this._addEventHiddenIds;
    return EventUtils.calendarEntityIds(this.config.entities).filter(
      (entityId) => !hidden.has(entityId) && !filterHides.has(entityId),
    );
  }

  /**
   * Notes whether the storage took a choice. What it did not take stays on screen for as long as
   * the page does, and nothing read from the storage afterwards may put it back.
   *
   * @param stored - Whether it did
   * @returns The same
   */
  private _kept(stored: boolean): boolean {
    if (!stored) this._holdsChoices = true;
    return stored;
  }

  /** Whether the card shows a choice the storage did not take. */
  private _holdsChoices = false;

  /**
   * Records a viewer's to-do choice on this device; never while the card is edited or in the
   * overlay, which remembers nothing, nor for what a search opens to show its result.
   *
   * @param patch - The members to change
   * @returns Whether storage took it
   */
  private _storeTodoChoice(patch: TodoChoice.TodoChoice): boolean {
    if (this._choosing === null || this._isBeingEdited || this._finding) return false;
    return this._kept(
      DeviceChoices.rememberTodos(this._choosing, patch, { narrow: this._modes.startsNarrow }),
    );
  }

  /**
   * A card's days with its to-dos composed in, by `todos.js` where the calendar's days take them
   * (spec §4.1); the days as they are anywhere else, which nothing else changes.
   *
   * @param days - The days drawn
   * @returns The days, each with a `todos` member where it holds to-dos
   */
  private _composeTodoDays(days: Types.EventsByDay[]): Types.EventsByDay[] {
    return this._todoDays && this._todos?.composeTodoDays
      ? this._todos.composeTodoDays(days, this._todoHost)
      : days;
  }

  /**
   * Whether the calendar's days take to-dos: on a card with lists and calendars. A card
   * that dropped its lists keeps the runtime, and asks it for nothing more.
   */
  private get _todoDays(): boolean {
    return this._todoSetup.kind === 'mixed';
  }

  /**
   * The to-dos of days from their first day, as the narrow month and the Day Panel hold them;
   * `todos.js`'s, where the calendar's days take to-dos.
   *
   * @param start - The first day's local midnight
   * @param days - How many days
   * @returns Each day's to-dos, or undefined
   */
  private _todosOn(start: Date, days: number): unknown[] | undefined {
    return this._todoDays ? this._todos?.todosOn?.(start, days, this._todoHost) : undefined;
  }

  /**
   * Whether a Month day's rows stand on the to-do axis, the Day Panel's and the Day List's
   * (`DayLine.DAY_AXIS_CLASS`): while the calendar's days take to-dos and the lists put any there,
   * on any day, so every day and page of the card stands alike, and a card whose lists put nothing
   * there draws its days as one without lists.
   */
  private get _todoAxis(): boolean {
    return this._todoDays && !!this._todos?.projects?.(this._todoHost);
  }

  /**
   * Shows the To-dos view in the calendar's place, or the calendar again, and remembers it on this
   * device; the layout underneath, and its date in view, stay as they were.
   *
   * @param shown - Whether the To-dos view shows
   * @param also - What a handoff remembers with it, in the same write (spec §8.8)
   * @param side - Where an explicit horizontal switch presses, absent on a handoff
   */
  private _showTodos(shown: boolean, also?: TodoChoice.TodoChoice, side?: SwitchSide): void {
    const was = this._todosShown;
    // The year is what the to-dos are left for again.
    if (shown) this._visit.dropMonth();
    // The outer height is held across the swap (spec §7.9): measured before it, in a host whose
    // height is intrinsic; released on the way back, the cold start's height with it.
    if (shown && !was) this._holdTodoHeight();
    if (!shown) {
      this._todoHold = null;
      this._todoCold = false;
    }
    if (shown !== was) this._swipe.queueBodyArrival(side);
    this._todosShown = shown;
    this._storeTodoChoice({ surface: shown ? 'todos' : 'calendar', ...also });
    this._reconcileDock();
    // Back on the calendar, the card fits its current width once (spec §8.5): the layout's
    // measurements and fits waited while To-dos showed.
    if (was && !shown && this._cardWidthPx !== null) this._handleWidthMeasured(this._cardWidthPx);
    // The chips' unfold is judged on the calendar's heading row alone (`FilterController.syncLegendFit`).
    if (was && !shown) this._calendarFilter.scheduleLegendFit();
    this.requestUpdate();
  }

  /**
   * Measures `ha-card`'s border box before the To-dos view takes the calendar's place, to hold it
   * while the view shows: nothing below the card moves (spec §7.9). A host that fixes the height
   * already, a Sections slot or a card height of its own, holds nothing.
   */
  private _holdTodoHeight(): void {
    this._todoCold = false;
    this._todoHold = null;
    if (this._todoSetup.kind !== 'mixed' || this._definiteTodoHeight) return;
    const height = this.shadowRoot?.querySelector('ha-card')?.getBoundingClientRect().height ?? 0;
    if (height > 0) this._todoHold = height;
  }

  /**
   * Whether something other than the card's content fixes its outer height: a Sections slot, the
   * overlay, or a whole-card height of the layout underneath (spec §7.9).
   */
  private get _definiteTodoHeight(): boolean {
    if (this._holdsSectionsSlot) return true;
    const height = this.getCustomStyles().height;
    return height !== undefined && height !== 'auto';
  }

  /**
   * Whether the To-dos view fills a height the card has rather than growing it (spec §7.9): one
   * that something other than the content fixes, or the height held across the swap. The card
   * writes it as the view's flex basis, and hands it to `todos.js` (`TodoHost.fillsHeight`),
   * whose All board reads it during the draw, before that basis is committed (backlog item 545).
   */
  private get _todoFills(): boolean {
    if (!this._showsTodos) return false;
    if (this._definiteTodoHeight) return true;
    return (
      this._todoSetup.kind === 'mixed' &&
      !this._isBeingEdited &&
      (this._todoHold !== null || this._todoCold)
    );
  }

  /**
   * A to-do surface, made the first time it is asked for once `todos.js` is here. Never made while
   * the card is detached: a render queued before it was removed would make one nothing disposes
   * (`connectedCallback`).
   *
   * @param form - Which surface
   * @returns The surface, or undefined until it can be made
   */
  private _todoSurfaceOf(form: 'sidebar' | 'view'): TodoSurfaceHandle | undefined {
    const runtime = this._todos;
    if (!runtime?.createSurface || !this.isConnected) return undefined;
    let surface = this._todoSurfaces.get(form);
    if (!surface)
      this._todoSurfaces.set(form, (surface = runtime.createSurface(this._todoHost, form)));
    return surface;
  }

  /**
   * A to-do surface's markup; empty until `todos.js` is here, its region held at its size.
   *
   * @param form - Which surface
   * @param heading - The To-dos view's heading row, which the view draws over its pane; drawn here
   * itself while there is no view to draw it
   * @returns Its markup
   */
  private _todoSurface(
    form: 'sidebar' | 'view',
    heading?: TemplateResult,
    separator?: TemplateResult,
  ): TemplateResult {
    // Missing, stale or refused: said in the body, which a layout press still leaves (spec §7.11).
    if (this._todoLoadFailed) {
      return html`${heading ?? nothing}
        <p class="todo-load-failed">
          ${Localize.getTranslations(this.effectiveLanguage).loadFailed}
          ${this._haString('panel.todo') ?? 'To-do lists'}
        </p>`;
    }
    return this._todoSurfaceOf(form)?.render(heading, separator) ?? html`${heading ?? nothing}`;
  }

  /**
   * The to-do surfaces' type: the card's own event and time sizes in every layout, never a
   * layout's, written on their regions and on a sidebar block's peek. A CSS-wide keyword other than
   * initial reaches for the value the host inherits (todos/styles.ts), as it does on ha-card where
   * no layout's applies.
   *
   * @returns The custom properties
   */
  private _todoSurfaceType(): Record<string, string> {
    const surfaceType: Record<string, string> = {};
    for (const [key, property, host] of [
      ['event_font_size', '--calendar-card-font-size-event', '--todo-host-font-size-event'],
      ['time_font_size', '--calendar-card-font-size-time', '--todo-host-font-size-time'],
    ] as const) {
      const value = this.config[key];
      if (!value) continue;
      surfaceType[property] = !isCssWideKeyword(value)
        ? value
        : value.trim().toLowerCase() === 'initial'
          ? 'initial'
          : `var(${host})`;
    }
    return surfaceType;
  }

  /**
   * What a card with lists draws beside or in place of the calendar: the docked sidebar's region,
   * the To-dos view while it shows, and the title row holding + and the minimal switcher where no
   * toolbar draws one. Undefined on a card without lists, which keeps the card's own template.
   *
   * @returns The structure, or undefined
   */
  private _todoStructure(): Render.TodoStructure | undefined {
    if (this._todoSetup.kind === 'none') return undefined;
    const name = this._haString('panel.todo') ?? 'To-do lists';
    const showing = this._showsTodos;
    const cardPx = this._cardWidthPx ?? 0;
    const dock = this._drawsSidebar;
    const pane = showing ? 'todos' : this._sidebarLayout;
    const sidebar = showing || dock ? this._sidebarWidthAt(cardPx, pane) : undefined;
    let separator: TemplateResult | undefined;
    if (sidebar && !this._isBeingEdited && sidebar.max > SIDEBAR_MIN_WIDTH) {
      this._sidebarResize ??= this._todos?.sidebarResize?.(this._todoHost, (width, phase) =>
        this._changeSidebarWidth(width, phase),
      );
      separator = this._sidebarResize?.render(showing ? 'todo-rail' : 'todo-sidebar', sidebar);
    }
    const surfaceType = this._todoSurfaceType();
    const style: Record<string, string> = {};
    const classes: string[] = [];
    if (showing && this._todoSetup.kind === 'mixed' && !this._isBeingEdited) {
      if (this._todoHold !== null) style.height = `${this._todoHold}px`;
      else if (this._todoCold && !this._definiteTodoHeight) classes.push('todo-cold');
    }
    // A height the card has, the view fills and scrolls inside, rather than growing it: a Month
    // in a Sections slot fills through its own rule, which the view does not read (spec §7.9).
    if (this._todoFills) style['--calendar-card-content-flex'] = '1 1 0';
    // The rail takes the docked sidebar's width, so the left column keeps it across a switch
    // (backlog item 559): the sidebar's own figure, read off the card, not 29% of the view.
    if (showing && sidebar) style['--todo-rail-size'] = `${sidebar.value}px`;
    // A to-do-only card from 720 px reaches a 360 px body, under both caps (spec §7.9, §8.5).
    if (
      this._todoSetup.kind === 'todo-only' &&
      (this._cardWidthPx ?? 0) >= TodoConfig.DOCK_MIN_WIDTH &&
      !this._definiteTodoHeight
    ) {
      classes.push('todo-floor');
      style['--todo-chrome-block-size'] = `${this._todoChromePx}px`;
      const cap = this.config.card_max_height;
      if (cap && cap !== 'none') style['--todo-cap'] = cap;
    }
    // The day line's stylesheet, in `todos.js`, draws only under this class (`DayLine`), and its
    // stem form among tinted events under the next, which follows the tint the custom properties
    // are written for; every card whose List or Columns events are tinted says so after both
    // (`events-tinted`, renderMainCardStructure).
    if (this.effectiveConfig._dayLine) {
      classes.push('day-line');
      if (this.effectiveConfig.event_background_opacity > 0) {
        classes.push(DayLine.DAY_STEMS_CLASS);
      }
    }
    // Where the lists put to-dos on the days, a lane starts later by what a ring reaches past an
    // accent bar, which the to-do stylesheet reads off the event font as a length (backlog item
    // 619). An untinted event's washes there start where a to-do's do, and a tinted one keeps its
    // tint's box (backlog item 864), which the stylesheet tells apart by `events-tinted`.
    if (this._todoDays && this._todoSetup.onCalendarDays) {
      classes.push(DayLine.TODO_DAYS_CLASS);
      style[DayLine.DAY_AXIS_EVENT_SIZE] = DayLine.eventSizeLength(
        this.effectiveConfig.event_font_size,
      );
      const ringScale = this.effectiveConfig._todoDays?.scale ?? 1;
      if (ringScale !== 1) style[DayLine.DAY_AXIS_RING_SCALE] = String(ringScale);
    }
    return {
      style,
      className: classes.join(' '),
      sidebar:
        dock && sidebar
          ? html`<aside
              class="todo-sidebar"
              id="todo-sidebar"
              ?data-narrow=${sidebar.value <= 200}
              role="region"
              aria-label=${name}
              aria-busy=${this._todos === undefined && !this._todoLoadFailed ? 'true' : 'false'}
              style=${styleMap({
                'inline-size': `${sidebar.value}px`,
                ...surfaceType,
              })}
            >
              ${this._todoSurface('sidebar')}
            </aside>`
          : undefined,
      sidebarSeparator: dock ? separator : undefined,
      // The toolbar's heading row, the title over the pane's heading, is drawn in the pane, as the
      // dock draws it over the calendar, so it sits beside the rail and moves when the rail does.
      view: showing ? (heading) => this._todoSurface('view', heading, separator) : undefined,
      surfaceType,
      titleRow: Config.resolveToolbar(this.config).show ? undefined : this._titleRow(),
      status: this._todoStatus,
    };
  }

  /**
   * What the title row of a card with lists drawn without a toolbar holds at its end: the minimal
   * switcher on a mixed card, and the overlay's Close last, which then makes no toolbar of its own.
   * It holds no +: without a toolbar the card adds as it did before it had lists, through
   * `day_tap_action: add-event`, and every list adds from its own card, page and Today's sections
   * (#1352).
   *
   * @returns Its controls, or undefined where no title row is drawn
   */
  private _titleRowParts():
    { switcher?: Toolbar.ViewSwitcher; close?: Toolbar.CloseButton } | undefined {
    if (this._todoSetup.kind === 'none') return undefined;
    if (Config.resolveToolbar(this.config).show) return undefined;
    const switcher = this._switcher.minimalSwitcher();
    const close = this._closeButton();
    if (!switcher && !close) return undefined;
    return { switcher, close };
  }

  /**
   * The title row of a card with lists drawn without a toolbar (`_titleRowParts`).
   *
   * @returns The row's builder, or undefined where the title stands alone
   */
  private _titleRow(): Render.TodoStructure['titleRow'] {
    const parts = this._titleRowParts();
    if (!parts) return undefined;
    return (title, wayBack) => Toolbar.renderTitleRow(title, parts.switcher, parts.close, wayBack);
  }

  /**
   * `◧`, the to-do sidebar's button: drawn exactly where it does something, on a card with lists
   * whose toolbar keeps it, where the sidebar docks (spec §9.1).
   *
   * @returns The button, or undefined for none
   */
  private _todosButton(): Toolbar.TodosButton | undefined {
    // The calendar body's, whichever body shows: one fold plan serves both (spec §7.10), and the
    // To-dos body draws its rail's `◧` in its place (`_todosBodyToolbar`).
    if (!this._drawsTodosButton) return undefined;
    return {
      pressed: this._sidebarShown,
      name: this._haString('panel.todo') ?? 'To-do lists',
      overdue: this._overdueOn('button'),
      controls: 'todo-sidebar',
      inert: this._isBeingEdited,
      onActivate: () => this._toggleLeft(),
    };
  }

  /**
   * The overdue to-dos in the shown lists, "2 overdue", for the one control that says them and
   * carries their dot (spec §9.1, backlog item 1028): whatever opens the to-dos, which is `◧` where
   * it is drawn and the switcher's To-do otherwise, in every form either takes. Neither does while
   * the sidebar or the To-dos view is open.
   *
   * @param control - Who asks: `◧`, or the switcher for its To-do
   * @returns The words, or undefined where that control has none to say
   */
  private _overdueOn(control: 'button' | 'entry'): string | undefined {
    if (this._todoSetup.kind === 'none' || this._showsTodos || this._drawsSidebar) return undefined;
    if (control !== (this._drawsTodosButton ? 'button' : 'entry')) return undefined;
    const chrome = this._todos?.chrome?.(this._todoHost);
    return chrome?.overdue ? chrome.overdueText : undefined;
  }

  /**
   * `◧`'s press, in either body: opens or closes the left column, the sidebar beside the calendar
   * and the rail beside the To-dos view alike, and remembers it on this device (spec §6.3, §9.1).
   */
  private _toggleLeft(): void {
    if (this._isBeingEdited) return;
    // Measured before it changes, so it slides from where it is (backlog item 459).
    this._todos?.slideLeft?.(this._todoHost);
    // Before it changes too, since a year tells its form from the width it is left.
    this._modes.listsPressed(this._docked && !this._sidebarShown && !this._showsTodos);
    this._sidebarShown = this._storedSidebar = !this._sidebarShown;
    this._storeTodoChoice({ sidebarOpen: this._sidebarShown });
    this._reconcileLeft();
    this.requestUpdate();
  }

  /**
   * Closes the lists beside the calendar as a press on `◧` does, for a mode picked that they leave no
   * room. Whoever draws that mode decides the dock again.
   *
   * @param keyed - Whether a key picked it, whose focus rings where it goes
   */
  private _closeLists(keyed: boolean): void {
    this._todos?.slideLeft?.(this._todoHost);
    this._listsGaveWay = true;
    this._pickRings = keyed;
    this._sidebarShown = this._storedSidebar = false;
    this._storeTodoChoice({ sidebarOpen: false });
  }

  /** Whether the lists just closed for a mode, which is said: nobody pressed `◧`. */
  private _listsGaveWay = false;
  /** Whether the pick that closed them came from the keyboard, whose focus rings where it goes. */
  private _pickRings = false;

  /**
   * Decides the dock again after the viewer opened or closed the left column, by `◧` or the
   * overdue entry, and has a month whose form that changed fade its new form in as the column
   * slides (`_swipe.syncFormFade`, backlog item 607).
   */
  private _reconcileLeft(): void {
    const narrow = this._month.monthNarrow;
    this._reconcileDock();
    if (this._month.monthNarrow !== narrow && this.effectiveView === 'month')
      this._swipe.formFade = true;
  }

  /**
   * Whether the action row keeps `◧`'s room where the calendar body draws no `◧` but the To-dos
   * view's may: on a card whose To-dos view is reachable, from 720 px, its toolbar keeping the
   * button. Read from the width alone, so a change of height never moves the plan (spec §7.10).
   */
  private get _reservesTodosSlot(): boolean {
    const setup = this._switcher.viewerTodoSetup;
    const toolbar = Config.resolveToolbar(this.config);
    if (this._drawsTodosButton || !toolbar.show || !toolbar.todos) return false;
    const reachable = setup.kind === 'todo-only' || (setup.kind === 'mixed' && setup.reachable);
    return reachable && (this._cardWidthPx ?? 0) >= TodoConfig.DOCK_MIN_WIDTH;
  }

  /**
   * A to-do-only card's +, "Add to-do": the add form, once a list can take a to-do (spec §8.5).
   *
   * @returns The button, or undefined for none
   */
  private _todoOnlyAddButton(): Toolbar.AddEventButton | undefined {
    const toolbar = Config.resolveToolbar(this.config);
    if (!toolbar.show || !toolbar.addEvent) return undefined;
    if (this._todos?.chrome?.(this._todoHost).canAdd === false) return undefined;
    return this._todoAddButton();
  }

  /**
   * + as the To-dos view draws it: the add form in To-do mode, shared with a new event where the
   * card can add one (spec §7.10, §8.5, §10.3), named as + is (`_addName`).
   */
  private _todoAddButton(): Toolbar.AddEventButton {
    return {
      label: this._addName(true),
      onActivate: (button, pressed) => {
        if (this._isBeingEdited) return;
        if (pressed) this._releasePressFocus();
        this._todos?.add?.(this._todoHost, button);
      },
    };
  }

  /**
   * The toolbar as the To-dos view's body draws it (spec §7.10): the calendar body's controls and
   * fold plan, unchanged, the filter included, which hides lists here too (backlog item 670) and is
   * drawn as its button alone (backlog item 708, `Toolbar.drawsLegendChips`); the heading row
   * holding the title, `◧` toggling the rail where it can show, + adding a to-do where a shown list
   * can take one, and search finding the to-dos (backlog item 530).
   *
   * @param toolbar - The calendar body's toolbar
   * @returns The To-dos body's
   */
  private _todosBodyToolbar(toolbar: Toolbar.HeaderToolbar): Toolbar.HeaderToolbar {
    // The view first, so `◧` reads its rail in the frame that draws the view.
    this._todoSurfaceOf('view');
    const chrome = this._todos?.chrome?.(this._todoHost);
    const rail = chrome?.rail;
    const name = this._haString('panel.todo') ?? 'To-do lists';
    return {
      ...toolbar,
      body: 'todos',
      // How a calendar's layout is drawn is nothing of this view's.
      modes: undefined,
      heading: undefined,
      navigation: undefined,
      titled: !!this.effectiveTitle?.trim(),
      railButton:
        rail?.fits && Config.resolveToolbar(this.config).todos
          ? {
              pressed: rail.open,
              name,
              controls: 'todo-rail',
              inert: this._isBeingEdited,
              onActivate: () => rail.toggle(),
            }
          : undefined,
      todoAdd:
        (toolbar.addEvent || toolbar.addSlot) && this._listsTakeTodos
          ? this._todoAddButton()
          : undefined,
    };
  }

  /**
   * Whether the action row keeps +'s room on a mixed card that has no calendar to write to, for
   * the To-dos view's + (spec §7.10): its toolbar asks for +, and a list can take a to-do, or may
   * before `todos.js` has counted.
   */
  private get _keepsTodoAddRoom(): boolean {
    const setup = this._switcher.viewerTodoSetup;
    if (setup.kind !== 'mixed' || !setup.reachable) {
      return false;
    }
    const toolbar = Config.resolveToolbar(this.config);
    return (
      toolbar.show && toolbar.addEvent && this._todos?.chrome?.(this._todoHost).canAdd !== false
    );
  }

  /** Whether the sidebar is drawn: docked and open, beside the calendar body. */
  private get _drawsSidebar(): boolean {
    return this._docked && this._sidebarShown && !this._showsTodos;
  }

  /** The layout the sidebar stands beside, not the fallback it might be drawing. */
  private get _sidebarLayout(): Types.EffectiveView {
    return this._isBeingEdited ? this._previewLayout : this.requestedView;
  }

  /** No local preference enters this calculation, including while a drag is in flight. */
  private _configuredSidebarWidth(
    cardPx: number,
    view: Types.EffectiveView | 'todos',
  ): number | undefined {
    return BesideLists.authoredWidth(this._todoSetup, view, this._widthConfig, cardPx);
  }

  private _sidebarWidthAt(cardPx: number, view: Types.EffectiveView | 'todos') {
    const configured = this._configuredSidebarWidth(cardPx, view);
    const max = BesideLists.widestSidebar(view, this._widthConfig, cardPx);
    const baseline = configured ?? TodoConfig.sidebarWidth(cardPx);
    const chosen = this._isBeingEdited
      ? undefined
      : this._sidebarWidthDraft === undefined
        ? this._storedSidebarWidth
        : (this._sidebarWidthDraft ?? undefined);
    return {
      baseline,
      max,
      value: chosen === undefined ? baseline : Math.min(chosen, max),
      configured: configured !== undefined,
      custom: chosen !== undefined,
    };
  }

  /** Preview every frame, but persist only a committed drag or a pause in repeated key presses. */
  private _changeSidebarWidth(
    width: number | null | undefined,
    phase: 'preview' | 'pointer' | 'keyboard',
  ): void {
    if (phase === 'preview') {
      if (this._sidebarWidthDraft === width) return;
      this._sidebarWidthDraft = width;
    } else {
      if (this._isBeingEdited) return;
      this._sidebarWidthDraft = undefined;
      this._storedSidebarWidth = width ?? undefined;
      clearTimeout(this._sidebarWidthTimer);
      this._sidebarWidthTimer = undefined;
      if (phase === 'keyboard' && this._sidebarWidthPlace !== undefined) {
        this._sidebarWidthTimer = setTimeout(() => this._flushSidebarWidth(), 400);
      } else {
        this._saveSidebarWidth();
      }
    }
    this._reconcileDock();
    this.requestUpdate();
  }

  private _saveSidebarWidth(): void {
    const place = this._sidebarWidthPlace;
    if (place === undefined) return;
    const { card, path } = place;
    if (!this._kept(DeviceChoices.rememberWidth(card, path, this._storedSidebarWidth))) {
      Logger.debug('Could not save the sidebar width; keeping it on this card until reload');
    }
  }

  private _flushSidebarWidth(): void {
    if (this._sidebarWidthTimer === undefined) return;
    clearTimeout(this._sidebarWidthTimer);
    this._sidebarWidthTimer = undefined;
    this._saveSidebarWidth();
  }

  /** Whether the calendar body draws `◧`: where the sidebar docks, on a toolbar that keeps it. */
  private get _drawsTodosButton(): boolean {
    const toolbar = Config.resolveToolbar(this.config);
    return (
      this._todoSetup.kind === 'mixed' &&
      this._listsShown &&
      this._docked &&
      toolbar.show &&
      toolbar.todos
    );
  }

  /**
   * Decides whether the sidebar docks at a card width, and whether it shows there (spec §6.2,
   * §6.3), by the layout the card asks for, never a fallback it draws; on a mixed card whose sidebar
   * is on. The first decision for a configuration takes the policy's line itself; later ones its
   * hysteresis.
   *
   * @param widthPx - The card's width
   * @returns Whether either changed
   */
  private _syncDock(widthPx: number): boolean {
    const setup = this._todoSetup;
    this._dockDecidedEditing = this._isBeingEdited;
    const before = `${this._docked}${this._sidebarShown}`;
    // The left column is the sidebar beside the calendar and the rail beside the To-dos view, one
    // state for both, so a switch moves neither it nor the title over the pane (spec §6.3, §7.2).
    // Nothing docks for a viewer whose conditions hide every list (backlog item 671).
    const docks = setup.kind === 'mixed' && this._listsShown;
    const rails = setup.kind !== 'none' && this._listsShown;
    if (!docks && !rails) {
      this._docked = this._sidebarShown = false;
      return before !== 'falsefalse';
    }
    // The configured layout while the card is being edited, which is what it draws then
    // (`effectiveView`), whatever the switcher picked. A card of lists alone has none, and its
    // rail starts as any layout but Month's would.
    const view = setup.kind === 'todo-only' ? 'list' : this._sidebarLayout;
    const { docked, shown } = this._dockAt(view, widthPx, (calendarPx) =>
      this._layoutRoomy(view, calendarPx),
    );
    this._docked = docks && docked;
    this._sidebarShown = shown;
    this._sidebarDecided = true;
    return before !== `${this._docked}${this._sidebarShown}`;
  }

  /**
   * Whether the sidebar would dock beside a layout at a card width, and show there.
   *
   * @param view - The layout
   * @param widthPx - The card's width
   * @param roomy - Whether that layout keeps enough beside it for `auto` to open it
   */
  private _dockAt(
    view: Types.EffectiveView,
    widthPx: number,
    roomy: (calendarPx: number) => boolean,
  ): { readonly docked: boolean; readonly shown: boolean } {
    const setup = this._todoSetup;
    const baseline = this._configuredSidebarWidth(widthPx, view);
    const docked = TodoConfig.dockFits(widthPx);
    const toolbar = Config.resolveToolbar(this.config);
    // The overlay's card takes its opener's state whatever its own toolbar draws (spec §8.6).
    const choice =
      this.overlayFrame?.todos || (toolbar.show && toolbar.todos && !this._isBeingEdited);
    // A card of lists alone has no sidebar, and `todos.sidebar` is not offered for it: its rail
    // starts open, as Automatic opens one.
    const shown = TodoConfig.sidebarOpens(
      setup.kind === 'todo-only' ? { ...setup, sidebar: 'auto' } : setup,
      view,
      widthPx,
      choice ? this._storedSidebar : undefined,
      this._sidebarDecided ? this._sidebarShown : true,
      roomy,
      baseline,
      this._monthOpensSidebarFrom,
    );
    return { docked, shown };
  }

  /** From which card a month opens the sidebar by itself: later where a list stands beside its weeks. */
  private get _monthOpensSidebarFrom(): number {
    return BesideLists.monthOpensFrom(
      ViewConfig.monthMode(this.config) === 'day_list' || this._month.monthTooLow,
    );
  }

  /**
   * Whether a layout keeps enough at a calendar column this wide for the sidebar's `auto` to open it
   * beside it: Day Cards and Grid their days (`config/beside-lists.ts` › `keepsDays`), and a list its
   * columns, where it has any.
   *
   * @param view - The layout asked for, or the configured one while the card is being edited
   * @param calendarPx - The calendar column's width
   * @returns Whether it does
   */
  private _layoutRoomy(view: Types.EffectiveView, calendarPx: number): boolean {
    if (view === 'list') {
      const cardPx = this.offsetWidth;
      return (
        this._todoSetup.kind !== 'mixed' ||
        BesideLists.keepsListColumns(this.config, cardPx, calendarPx)
      );
    }
    if (view !== 'column' && view !== 'grid') return true;
    return BesideLists.keepsDays(view, this._widthConfig, calendarPx);
  }

  /**
   * The layout the card draws at a width, from where it is now: what `_handleWidthMeasured`
   * fits, and the dock's fit check asks of the calendar column's width.
   *
   * @param widthPx - The width the layout would have
   * @param measured - The width it had, null before the first
   * @param before - What it drew at that width, whose margin the answer keeps
   * @param config - What it is fitted against, `_cardFitConfig` for the whole card beside open lists
   * @returns The layout and its day columns
   */
  private _fitAt(
    widthPx: number,
    measured = this._measuredWidthPx,
    before = this._fitDrawn,
    config = this._fitConfig,
  ): ViewConfig.ColumnFit {
    return measured === null && this._viewChoice !== null
      ? ViewConfig.resolveColumnFitIfPicked(this.requestedView, config, widthPx)
      : ViewConfig.resolveColumnFitOnMeasurement(
          this.requestedView,
          config,
          measured,
          widthPx,
          before,
        );
  }

  /**
   * The width the layout fits: the calendar column's beside a docked, open sidebar, else the
   * card's own.
   *
   * @param cardPx - The card's width
   * @returns The layout's width
   */
  private _layoutWidth(cardPx: number): number {
    return this._showsTodos ? cardPx : this._calendarBodyWidth(cardPx);
  }

  /**
   * The width the calendar body's layout fits, whichever body shows: the calendar column's beside
   * a docked, open sidebar, else the card's own. The toolbar's heading row is drawn in it, so the
   * month's form and the legend's chips are fitted to it, and in the To-dos view too, which keeps
   * the filter's place (spec §7.10, backlog item 617). The action row spans the card in every
   * state and is planned at the card's width (`_syncToolbarLabels`). The To-dos view's rail is the
   * sidebar's state, so the calendar body this names is the one a switch back draws.
   *
   * @param cardPx - The card's width
   * @returns The calendar body's width
   */
  private _calendarBodyWidth(cardPx: number): number {
    if (!this._docked || !this._sidebarShown) return cardPx;
    return this._besideSidebar(cardPx, this._sidebarLayout);
  }

  /** What a docked, open sidebar leaves a layout. */
  private _besideSidebar(cardPx: number, view: Types.EffectiveView): number {
    const width =
      this._todoSetup.sidebarWidth === undefined &&
      this._storedSidebarWidth === undefined &&
      this._sidebarWidthDraft === undefined
        ? undefined
        : this._sidebarWidthAt(cardPx, view).value;
    return TodoConfig.calendarWidth(cardPx, width);
  }

  /**
   * Decides the dock again after something other than a width moved it: a layout switch, the
   * body, `◧`, Reset, the lists going. Where the layout's width changes with it, the layout is
   * fitted afresh to the width it now has.
   *
   * @param switchingView - The switch, rather than the width measurement, owns the carried date
   */
  private _reconcileDock(switchingView = false): void {
    const width = this._cardWidthPx;
    if (width === null) return;
    // The toolbar is planned at the card's width, which neither the dock nor `◧` moves; its
    // heading row reads the calendar body's width at render (`_monthFormShort`).
    if (this._syncDock(width) || this._layoutWidth(width) !== this._measuredWidthPx) {
      this._handleWidthMeasured(width, switchingView);
      this.requestUpdate();
    }
  }

  /**
   * Takes every to-do state off a card whose configuration lost its lists: the body, the dock,
   * the surfaces, the status, and both to-do stylesheets, so it draws and adopts what a card
   * without lists always did. Its layout is fitted to the card's width again once `setConfig`
   * has the configuration whole.
   */
  private _deactivateTodos(): void {
    this._sidebarResize?.cancel();
    this._sidebarResize = undefined;
    this._flushSidebarWidth();
    this._sidebarWidthPlace = this._storedSidebarWidth = this._sidebarWidthDraft = undefined;
    this._todosShown = false;
    this._storedSidebar = undefined;
    this._heldSidebarMode = this._heldSidebarList = undefined;
    this._sidebarDecided = false;
    for (const surface of this._todoSurfaces.values()) surface.dispose();
    this._todoSurfaces.clear();
    this._todos?.release?.(this._todoHost);
    this._todoHold = null;
    this._todoCold = false;
    this._todoStatus = '';
    if (this.shadowRoot) {
      // Each is taken off by its own identity, so the root holds the sheets as written meanwhile;
      // the next update draws the card's answers again (`_drawPointerFeedback`).
      PointerFeedback.applyPointerFeedback(this.shadowRoot, PointerFeedback.FULL_FEEDBACK);
      releaseTodoSeams(this.shadowRoot);
      this._todos?.detachStyles(this.shadowRoot);
    }
  }

  /**
   * The view the dashboard asks for, before any width-based fallback: this device's
   * switcher choice, or the configured `view`.
   *
   * Editing never changes it. The card shows `view` while it is being edited (see
   * `effectiveView`), but the fit this drives is the dashboard's, and it must still be
   * there when editing ends; a width measured in edit mode keeps fitting this view.
   */
  get requestedView(): Types.EffectiveView {
    return this._viewChoice ?? this.config.view;
  }

  /**
   * The view that will actually render: Grid while a day is open, over the view behind it.
   */
  get effectiveView(): Types.EffectiveView {
    return this._day.dayIsOpen && !this._isBeingEdited ? 'grid' : this._layoutView;
  }

  /** The view on screen, or behind the day opened over it. */
  private get _layoutView(): Types.EffectiveView {
    if (this._isBeingEdited) {
      if (this._previewCanSwitch || this._editedInPlace) {
        return (
          this._previewFit?.view ??
          (this.requestedView === this.config.view
            ? this._effectiveView
            : ViewConfig.resolveColumnFit(
                this.config.view,
                this._fitConfig,
                this._measuredWidthPx,
                null,
              ).view)
        );
      }
      return this.config.view;
    }

    return this._effectiveView;
  }

  /**
   * Day columns this render draws, `0` for as many as there are days.
   *
   * While the card is being edited it shows `view` rather than the view the dashboard asks
   * for. When the two differ, the count is fitted for that display alone, without
   * hysteresis, and the dashboard's own fit is left untouched for when editing ends.
   *
   * The editor's preview shows `view` even where a card that size falls back to List, so there it
   * takes a fit of its own (`resolveColumnFitHeld`): List's draws every day, whatever the width. It
   * asks the width alone, as a preview is no taller for the days it draws. A card in its place on the
   * dashboard falls back while that is edited as it does otherwise.
   */
  private get _shownFit(): ViewConfig.ColumnFit {
    if (this._previewCanSwitch && this._previewFit) return this._previewFit;
    if (!this._isBeingEdited) return this._fitDrawn;

    const { view } = this.config;
    const fit =
      this.requestedView === view
        ? this._fitDrawn
        : ViewConfig.resolveColumnFit(view, this._fitConfig, this._measuredWidthPx, null);
    return !this._previewCanSwitch && !this._editedInPlace && fit.view !== view
      ? ViewConfig.resolveColumnFitHeld(view, this._widthConfig, this._measuredWidthPx)
      : fit;
  }

  /** The days the layout on screen draws, `0` for as many as there are. */
  private get _shownColumnCount(): number {
    return this._shownFit.columns;
  }

  /** Whether Year is what is on screen: a day opened over it isn't. */
  private get _yearDrawn(): boolean {
    return this._year.yearShown && !this._day.dayIsOpen;
  }

  /**
   * The configuration the card's event rows are drawn with, which the title fits and the title
   * scroll read: the view's own, and in month view its day list's (`MonthDay.monthRowsConfig`),
   * whose times are beside their titles whatever `time_position` says, and each part of a row on
   * one line under a narrow month's weeks.
   */
  private get _rowsConfig(): Types.Config {
    return this.effectiveView === 'month'
      ? MonthDay.monthRowsConfig(this.effectiveConfig, this._month.drawsNarrowMonth)
      : this.effectiveConfig;
  }

  /**
   * The configuration as it applies to the view currently on screen.
   */
  get effectiveConfig(): Types.Config {
    const day = !this._isBeingEdited && this._day.dayConfig;
    if (day) return day;
    const config = this._layoutConfig;
    return this._layoutView === 'grid' ? this._gridRoom.limited(config) : config;
  }

  /** The configuration as it applies to the view on screen, or behind the day opened over it. */
  private get _layoutConfig(): Types.Config {
    const view = this._layoutView;
    const page = this._pages.pageShown;
    const config = this._pages.configForPage(page);
    const loaded = this._pages.loadedWindowShown;
    const now = new Date();
    // A month's rows follow the day and the first weekday, and so does a clamp against a load
    // that spans a month; nothing else here does.
    let dayKey = view === 'month' || loaded?.spansMonth ? this._dayKey(now) : '';
    // And a Grid that starts with the next day names the day it does.
    if (page === null && this._nextDay.startsNextDay(now)) dayKey = this._dayKey(now) + '|next';
    // A list too narrow for its lanes under `lanes_fallback: list` draws as one without them.
    const laneMode = this._lanes.listLaneMode;
    // A month drawn small reads what `day_list:` says of it, whichever mode it was asked for.
    const small = view === 'month' && this._month.monthNarrow;
    const phone = view === 'grid' && isPhone();
    // A low card's list in place of Day Cards has its date at the top of a day, where it shows: in the
    // middle of a full day it would be below the card.
    const standsIn = view === 'list' && this.requestedView === 'column' && this._dayCards.low;
    const cache = this._effectiveConfigCache;

    if (
      cache &&
      cache.config === config &&
      cache.view === view &&
      cache.loaded === loaded &&
      cache.dayKey === dayKey &&
      cache.standsIn === standsIn &&
      cache.laneMode === laneMode &&
      cache.small === small &&
      cache.phone === phone
    ) {
      return cache.resolved;
    }

    let resolved = this._pages.drawnConfig(page, view, now);
    const configuredDays = resolved.days_to_show;
    // Days past those the events were loaded for are drawn once a load covering them lands.
    const room = loaded === null ? null : this._pages.loadedRoom(loaded, page, view, now);
    if (room !== null && configuredDays > room) {
      resolved = { ...resolved, days_to_show: room };
    }

    if (view === 'grid') resolved = ViewConfig.wholeDay(resolved, phone);
    if (standsIn && resolved.date_vertical_alignment === 'middle') {
      resolved = { ...resolved, date_vertical_alignment: 'top' };
    }

    this._effectiveConfigCache = {
      config,
      view,
      loaded,
      dayKey,
      standsIn,
      laneMode,
      small,
      phone,
      resolved,
      configuredDays,
    };

    return resolved;
  }

  /** The first day of the week, 0 for Sunday, from the configuration or the profile as it is now. */
  private get _firstDayOfWeek(): number {
    return FormatUtils.getFirstDayOfWeek(this.config.first_day_of_week, this.hass?.locale);
  }

  /**
   * The day and first weekday as one key, for what a month's rows depend on.
   *
   * @param now - The current moment
   * @returns The key
   */
  private _dayKey(now: Date): string {
    return `${FormatUtils.getLocalDateKey(now)}|${this._firstDayOfWeek}`;
  }

  /**
   * Swiping needs date arrows and a visible calendar outside the editor, whose own days or months no finger
   * scrolls sideways: Year's do, unless a day lies over them.
   */
  private get _canSwipeDates(): boolean {
    return (
      this._pages.wantsNavigation &&
      !this._isBeingEdited &&
      !this._showsTodos &&
      !(this._yearDrawn && this._year.yearScrollsSideways)
    );
  }

  /** Day columns this render draws while the layout drops some, `0` when it draws them all. */
  private get _shedColumns(): number {
    return this._layoutView === 'list' ? 0 : this._shownColumnCount;
  }

  /** The days on screen: the opened day, else the page's. */
  private get _drawnRange(): Paging.PageRange {
    if (this._composedRange) return this._composedRange;
    const start = this._day.dayDrawn;
    return start ? { start, days: 1 } : this._pages.pageRange(this._pages.pageShown);
  }

  /**
   * Title to display, with templates resolved.
   */
  get effectiveTitle(): string | undefined {
    if (!Templates.isTemplate(this.config.title)) {
      return this.config.title;
    }

    return this.renderedTitle ?? '';
  }

  /**
   * True while a templated title is waiting for its first rendered value.
   */
  get isTitlePending(): boolean {
    return Templates.isTemplate(this.config.title) && this.renderedTitle === undefined;
  }

  /**
   * Number of real events the card would show across its full configured range.
   */
  get visibleEventCount(): number {
    const language = this.effectiveLanguage;
    const view = this.effectiveView;
    const firstWeekday = FormatUtils.getFirstDayOfWeek(
      this.config.first_day_of_week,
      this.hass?.locale,
    );
    const weekendDaysKey = FormatUtils.getWeekendDays(this.hass).join(',');
    // Expiry and relative date windows can change without new events or configuration.
    const evaluatedAt = Date.now();
    const cache = this._visibleCountCache;
    const events = this._shownEvents;

    if (
      cache &&
      cache.events === events &&
      cache.config === this.config &&
      cache.view === view &&
      cache.language === language &&
      cache.firstWeekday === firstWeekday &&
      cache.weekendDaysKey === weekendDaysKey &&
      cache.evaluatedAt === evaluatedAt
    ) {
      return cache.count;
    }

    const count = events.length
      ? countRealEvents(
          EventUtils.groupEventsByDay(
            events,
            this.effectiveConfig,
            true,
            language,
            view,
            this.hass,
          ),
        )
      : 0;

    this._visibleCountCache = {
      events,
      config: this.config,
      view,
      language,
      firstWeekday,
      weekendDaysKey,
      evaluatedAt,
      count,
    };

    return count;
  }

  /**
   * Whether the card has an event to draw at home, for `hide_when_empty`: judged by the view on
   * screen, so a card whose view is empty hides though another view it can switch to would draw
   * one, as a card without the toolbar always has.
   *
   * A view picked with the switcher (`_viewChoice`) is not the only judge: the configured view
   * having an event keeps the card too, or a device that picked an empty view would hide the
   * switcher that leads back.
   *
   * @returns True when the card has an event to draw
   */
  private _homeHasEvents(): boolean {
    const shown = this.effectiveView;
    if (this._viewHasEvents(shown, true)) return true;
    return (
      this._viewChoice !== null &&
      this.config.view !== shown &&
      this._viewHasEvents(this.config.view, false)
    );
  }

  /**
   * Whether a view would draw an event in its home range.
   *
   * A view not on screen is grouped from the raw configuration and resolves its own block there.
   * Never from `effectiveConfig`: that already carries the view on screen's hoisted values, so a
   * view without an override of its own would inherit them, and a list with no count of its own
   * would draw the grid's seven days instead of the card's fourteen. Home only, as its one caller
   * is, so the raw configuration is home's.
   *
   * Month counts only from the day its home is the month of on (`_monthCountConfig`), so the weeks
   * of the month before it never keep an otherwise empty card visible. So it never answers from
   * the count on screen, which covers those weeks.
   *
   * @param view - The view
   * @param onScreen - Whether it is the view on screen, whose count is kept (`visibleEventCount`)
   * @returns True when it has an event to draw
   */
  private _viewHasEvents(view: Types.EffectiveView, onScreen: boolean): boolean {
    // What Year holds is known once it was opened, so it never hides the card.
    if (view === 'year') return true;
    if (onScreen && view !== 'month') return this.visibleEventCount > 0;

    const events = this._shownEvents;
    if (events.length === 0) return false;

    return (
      countRealEvents(
        EventUtils.groupEventsByDay(
          events,
          view === 'month' ? this._monthCountConfig() : this.config,
          true,
          this.effectiveLanguage,
          view,
          this.hass,
        ),
      ) > 0
    );
  }

  /**
   * Home's month, as `hide_when_empty` counts it: Month's own options, from the day its home is
   * the month of (`_month.monthHomeDay`: the start date, or today for Tomorrow and Start of Week) to the
   * end of its weeks, so an event in the weeks before that day does not count.
   *
   * @returns The configuration to count Month's events with
   */
  private _monthCountConfig(): Types.Config {
    const now = new Date();
    const start = this._month.monthHomeDay(now);
    const end = Dates.addDays(this._month.monthRowsStart(null, now), this._month.monthPageDays);
    return {
      ...ViewConfig.resolveEffectiveConfig(this.config, 'month'),
      start_date: FormatUtils.getLocalDateKey(start),
      days_to_show: FormatUtils.getCalendarDayDiff(start, end),
    };
  }

  //-----------------------------------------------------------------------------
  // STATIC PROPERTIES
  //-----------------------------------------------------------------------------

  static get styles() {
    return Styles.cardStyles;
  }

  //-----------------------------------------------------------------------------
  // LIFECYCLE METHODS
  //-----------------------------------------------------------------------------

  constructor() {
    super();
    Logger.initializeLogger(Constants.VERSION.CURRENT);
  }

  /**
   * Loads `todos.js` for a card with lists, in parallel with the calendars' first load. A refusal
   * is said where the card draws its to-dos (`_todoSurface`), else at its foot
   * (`_renderFetchErrorNotice`), and asked again when the card connects again.
   */
  private _loadTodos(): void {
    // Asked again after a refusal, it is pending once more; a runtime already here stays drawn.
    if (this._todos === null) this._todos = undefined;
    if (this._todos === undefined && !this._todoLoadTimedOut && this._todoLoadTimer === undefined) {
      this._todoLoadTimer = setTimeout(() => {
        this._todoLoadTimer = undefined;
        this._todoLoadTimedOut = true;
        Logger.warn('todos.js has not loaded after 10 seconds');
        if (this.isConnected && this._todoSetup.kind !== 'none') this.requestUpdate();
      }, LANGUAGE_FILE_TIMEOUT);
    }
    const settled = () => {
      clearTimeout(this._todoLoadTimer);
      this._todoLoadTimer = undefined;
      this._todoLoadTimedOut = false;
    };
    const installed = TodosLoader.loadTodos(TodosLoader.todosModuleUrl(import.meta.url)).then(
      (runtime) => {
        settled();
        this._todos = runtime;
        setTodoLeaves(runtime.leaves);
        PointerFeedback.noteSources(runtime.styles);
        // The configuration may have lost its lists while the file loaded. A card removed
        // meanwhile draws nothing now; connecting again attaches and draws (`connectedCallback`).
        if (this._futureConfig || this._todoSetup.kind === 'none' || !this.isConnected) return;
        if (this.shadowRoot) runtime.attachStyles(this.shadowRoot);
        runtime.sync?.(this._todoHost);
        this.requestUpdate();
      },
      (error) => {
        settled();
        this._todos = null;
        Logger.error('todos.js could not be loaded:', error);
        if (this.isConnected) this.requestUpdate();
      },
    );
    this._todoInstall = installed;
    // Settled once the runtime is installed or refused above, or its handler threw. A runtime
    // already here, or refused, holds nothing.
    if (this._todos === undefined) this._holdFirstPaint('todos', installed);
  }

  private get _todoLoadFailed(): boolean {
    return this._todos === null || this._todoLoadTimedOut;
  }

  /**
   * Holds the card's first draw until `settles` settles, or `FIRST_PAINT_HOLD` has passed since
   * the first hold began, whichever is first: one timeout, however many parts join. A hold of 0
   * holds nothing. A part asked for again joins the hold as a second chance to end it, as a
   * configuration set twice asks. A part asked for after the hold ended, as a language a late
   * `hass` names once `todos.js` is in, begins a hold again, for what is left of that timeout.
   *
   * @param part - What is waited for
   * @param settles - Settles once that part is in or refused
   */
  private _holdFirstPaint(
    part: FirstPaintPart,
    settles: Promise<unknown>,
    current: () => boolean = () => true,
  ): void {
    const cap = Constants.TIMING.FIRST_PAINT_HOLD;
    if (cap <= 0 || this.hasUpdated) return;
    if (!this._releaseFirstPaint) {
      this._firstPaintDeadline ??= Date.now() + cap;
      const wait = this._firstPaintDeadline - Date.now();
      if (wait <= 0) return;
      // Ended at once, not once `scheduleUpdate` next looks: a part asked for in between begins a
      // hold of its own, which that look then waits for.
      const hold: Promise<void> = new Promise<void>((resolve) => {
        const release = () => {
          clearTimeout(timer);
          if (this._releaseFirstPaint === release) {
            this._releaseFirstPaint = undefined;
            this._firstPaintWaits.clear();
          }
          if (this._firstPaintHold === hold) this._firstPaintHold = undefined;
          resolve();
        };
        const timer = setTimeout(release, wait);
        this._releaseFirstPaint = release;
      });
      this._firstPaintHold = hold;
    }
    const release = this._releaseFirstPaint!;
    this._firstPaintWaits.add(part);
    // A request the card has since moved on from ends nothing: the part's newer request does.
    const done = () => current() && this._endFirstPaintWait(part, release);
    void settles.then(done, done);
  }

  /**
   * Stops the first draw waiting for one part, ending the hold once it waits for nothing.
   *
   * @param part - The part no longer waited for
   * @param release - The hold the part joined; a later hold is left alone
   */
  private _endFirstPaintWait(part: FirstPaintPart, release = this._releaseFirstPaint): void {
    if (!release || release !== this._releaseFirstPaint) return;
    this._firstPaintWaits.delete(part);
    if (this._firstPaintWaits.size === 0) release();
  }

  /**
   * Asks for the file of the language the card is to draw in, as soon as that language is known:
   * from `language:` in `setConfig`, else from the first `hass`. Its first draw waits for it
   * (`_holdFirstPaint`), and once it is in the card draws again, in it (`_adoptLanguage`). English,
   * and a language already here, ask for nothing, and end a wait for a language asked for before.
   */
  private _askLanguage(): void {
    if (!this.hass && !this._languageOption) return;
    const language = this._wantedLanguage();
    if (language === this._languageAsked) return;
    this._languageAsked = language;
    if (CardLanguageFiles.cardLanguageReady(language)) {
      this._endFirstPaintWait('language');
      return;
    }
    const load = CardLanguageFiles.loadCardLanguage(language);
    this._holdFirstPaint('language', load, () => this._languageAsked === language);
    if (this._languageAwaited === language) return;
    this._languageAwaited = language;
    void load.then(() => this.requestUpdate());
  }

  /**
   * Asks for the time zone the card draws in (`zone-loader.ts`), on every `hass`: the browser's own,
   * or, where Home Assistant's profile asks for the server's zone and it is not the browser's, that
   * zone once `zone.js` is in. A first draw waits for it under the same hold as the language file.
   * While `ZoneLoader.SERVER_ZONE` is off it reads nothing and asks for nothing.
   */
  private _askZone(): void {
    const zone = ZoneLoader.cardZone(this.hass);
    if (zone === null) return;
    const load = ZoneLoader.wantZone(zone);
    if (ZoneLoader.zoneReady()) {
      this._endFirstPaintWait('zone');
      return;
    }
    this._holdFirstPaint('zone', load, () => ZoneLoader.zoneWanted() === zone);
  }

  /** Stops drawing again whenever the card's zone changes (`Zone.onChange`). */
  private _stopZoneWatch?: () => void;

  /** The zone revision (`Zone.currentRevision`) the card's days were last worked out under. */
  private _zoneRevision = Zone.currentRevision();

  /**
   * Lets go of everything worked out in the zone the card drew in before (backlog item 900), as a
   * change of Home Assistant's first weekday does for its weeks: a move or a new event being
   * drawn ends without writing, since their wall times were read in the old zone (an open
   * popover closes itself the same way); an open search closes; the timers forget the day and
   * the boundary they were set for; the forecast is asked for again, since its keys are days and
   * hours; the to-do lists read their dues again from the snapshots they hold, in the store, without
   * subscribing afresh, which would end a write under way (`todos/store.ts` › `inZone`); and the
   * events are worked out again, from the cache under the new zone's key or
   * the network, around the day on screen.
   */
  private _zoneMoved(): void {
    this._edits.endMove();
    if (this._edits.heldDraft) this._edits.endDraft();
    this._edits.pointerDraftFrom = null;
    this._gridRoom.placeAgain();
    this._search?.close();
    // Its day is a midnight of the old zone, and its title, rows and Add all read it.
    this._dayPanel?.close();
    this._midnightArmedDay = null;
    this._nowBoundaryEvents = null;
    this.weatherForecasts = { daily: {}, hourly: {} };
    this._weatherCurrentAt = {};
    this._weatherSetupVersion++;
    this._cleanupWeatherSubscriptions();
    if (this.hass) this._scheduleWeatherSetup();
    if (this._pages.pageRequested !== null) {
      // Weeks scrolled on from the page stay where they are, and the page they left with them; so does
      // a day read or pressed in Month, which is a date.
      const { weeksAway, monthSelection } = this._month;
      const chosen =
        this.effectiveView === 'month' && monthSelection?.page === this._pages.pageRequested;
      if (!weeksAway && !chosen) {
        this._pages.openAgain();
      }
      // Loaded again whether or not the page's key moved: a request for the old zone's window
      // still in flight must not be drawn, and every load supersedes the one before.
      this.updateEvents('page');
    } else if (!this._appearLoadPending) {
      this.updateEvents('cache');
    }
  }

  /** The browser's frame the card last drew in, and how often it has drawn in it. */
  private _drawnIn: { frame: unknown; times: number } = { frame: undefined, times: 0 };
  /**
   * Whether the update running is one `_drawInNextFrame` put off. Such an update that draws uses
   * up the frame's budget, so a card still asking draws once a frame; one that `shouldUpdate`
   * skips uses none of it.
   */
  private _drawDeferred = false;
  private _saidEndless = false;

  /**
   * Whether the card has drawn `DRAWS_PER_FRAME` times without the browser getting a frame: two
   * measurements that undo each other, each asking for the next draw. Lit runs one draw after
   * another without a pause, so the page would hang.
   *
   * Only draws count (`_countDraw`), and only an update that will draw waits
   * (`_pendingDraws`), never one `shouldUpdate` skips: after a long frame Home Assistant hands
   * every card its queued `hass` changes at once, a few dozen in one frame, and those draw
   * nothing.
   *
   * @returns Whether the next draw has to wait
   */
  private _drawsWithoutEnd(): boolean {
    const drawn = this._drawsInFrame();
    return drawn !== undefined && drawn.times >= Constants.UI.DRAWS_PER_FRAME;
  }

  /**
   * The draws counted in the current frame, started afresh in a new one.
   *
   * @returns The count, or undefined where the browser reports no frame
   */
  private _drawsInFrame(): { frame: unknown; times: number } | undefined {
    // The time of the current frame, the same however often it is read before the next one.
    const frame = document.timeline?.currentTime;
    if (typeof frame !== 'number') return undefined;
    if (this._drawnIn.frame !== frame) this._drawnIn = { frame, times: 0 };
    return this._drawnIn;
  }

  /** Counts a draw toward `DRAWS_PER_FRAME`, from `willUpdate`, which no skipped update reaches. */
  private _countDraw(): void {
    const deferred = this._drawDeferred;
    this._drawDeferred = false;
    // Said once a put-off update draws, never for one that ends up drawing nothing.
    if (deferred && !this._saidEndless && !document.hidden) {
      this._saidEndless = true;
      Logger.warn('The card keeps asking to be drawn again; drawing once per frame from here on');
    }
    const drawn = this.hasUpdated ? this._drawsInFrame() : undefined;
    if (!drawn) return;
    drawn.times = deferred ? Math.max(drawn.times, Constants.UI.DRAWS_PER_FRAME) : drawn.times + 1;
  }

  /**
   * Whether the batch waiting will draw, as `shouldUpdate` will judge it once the card is drawn:
   * anything but a `hass` alone, or a `hass` that changes something drawn. A name requested
   * without a change Lit records counts as a change, so this errs toward drawing.
   *
   * @returns Whether the update scheduled now draws
   */
  private _pendingDraws(): boolean {
    const names = this._pendingNames;
    if (this._futureConfig || this._bareUpdatePending || !names) return true;
    if (names.size !== 1 || !names.has('hass')) return true;
    return this._hassChangeDraws(this._pendingHassBefore);
  }

  /**
   * Whether the batch waiting only brings news nobody pressed for: another `hass`, or events and
   * forecasts that arrived.
   */
  private _bringsNews(): boolean {
    const names = this._pendingNames;
    return !this._bareUpdatePending && !!names && [...names].every((name) => NEWS.has(name));
  }

  /**
   * Whether Lit records a property request as a change, by Lit's own test: a write of the value a
   * property already holds is dropped, and must not make `_pendingDraws` think the batch draws.
   * A property that reflects its default counts as changed either way, as Lit may record it.
   *
   * @param args - The arguments of `requestUpdate`
   * @returns Whether the request changes the property
   */
  private _changesProperty(args: Parameters<LitElement['requestUpdate']>): boolean {
    const [name, oldValue, given, useNewValue, newValue] = args;
    if (name === undefined) return false;
    const options = given ?? (this.constructor as typeof LitElement).getPropertyOptions(name);
    if (options.useDefault && options.reflect) return true;
    // As Lit does: a decorated property is compared by the value it was handed, not as it reads.
    const value = useNewValue ? newValue : (this as unknown as Record<PropertyKey, unknown>)[name];
    return (options.hasChanged ?? notEqual)(value, oldValue);
  }

  /**
   * Whether a batch whose only change is `hass` changes anything the card draws.
   *
   * @param before - The `hass` before the batch
   * @returns Whether it draws
   */
  private _hassChangeDraws(before: Types.Hass | undefined): boolean {
    const watched = HassRelevance.watchedEntityIds(this.config, this.hass);
    // An overlay's lists are its opener's, as the opener read them: a linked list's label can name
    // a person or a calendar the overlay's own `entities` do not (backlog item 481).
    const lists = this.overlayFrame?.todos?.lists;
    return HassRelevance.hassChangeIsVisible(
      before,
      this.hass,
      lists === undefined
        ? watched
        : new Set([...watched, ...HassRelevance.configEntityIds(lists)]),
    );
  }

  /**
   * Draws once the browser has had a frame, or after `FRAME_WAIT` where it gives none. While the
   * card goes on asking, every further draw waits as well, one a frame.
   *
   * @returns Resolves once drawn
   */
  private async _drawInNextFrame(): Promise<void> {
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, Constants.TIMING.FRAME_WAIT);
      requestAnimationFrame(() => {
        clearTimeout(timer);
        resolve();
      });
    });
    this._drawDeferred = true;
    super.scheduleUpdate();
  }

  /**
   * Draws the card, and measures it, with the step into a day or a month or out of it out of the way, or
   * begins it.
   */
  protected override performUpdate(): void {
    // What a draw measures has its boxes.
    if (this._far.rests && this._pendingDraws()) this._far.wake();
    this._relay.drawing();
    try {
      this._relay.atRest(() => super.performUpdate());
      this._swipe.syncPieces();
    } catch (error) {
      // What was taken out of the card for this draw is all it has left to show.
      this._relay.stop();
      throw error;
    }
    this._relay.drawn(this.isUpdatePending && !this._bringsNews());
    this._far.drawn();
  }

  /**
   * Holds the card from drawing for the first time until what it waits for is in, or
   * `FIRST_PAINT_HOLD` has passed: its language's file, and `todos.js` on a card with lists. So the
   * card appears once, in its language, its events and, from the to-do cache, its to-dos in the
   * same frame, with its sidebar and `◧` where they dock. Drawn first and filled in, it drew in
   * English and grew as each part landed, since a file evaluates only once the dashboard's own work
   * leaves the main thread free, its own first draw included.
   *
   * Lit's own hook for deferring an update: what changes meanwhile is kept for the update the hold
   * releases, and every later update is scheduled as Lit schedules it.
   *
   * @returns What Lit waits for before the update, if anything
   */
  protected override scheduleUpdate(): void | Promise<unknown> {
    const parting = this._relay.held;
    if (parting) return parting.then(() => this.scheduleUpdate());
    const settled = this._relay.settled;
    if (settled && this._bringsNews()) {
      return Promise.race([
        settled,
        new Promise<void>((resolve) => (this._endNewsWait = resolve)),
      ]).then(() => {
        this._endNewsWait = undefined;
        return this.scheduleUpdate();
      });
    }
    if (this.hasUpdated && this._drawsWithoutEnd() && this._pendingDraws()) {
      return this._drawInNextFrame();
    }
    if (this.hasUpdated || !this.isConnected) return super.scheduleUpdate();
    this._askLanguage();
    this._askZone();
    const hold = this._firstPaintHold;
    if (!hold) {
      this._beforeFirstPaint();
      // Only now does a card that starts elsewhere where it is narrow know whether it shows Year.
      this._year.syncYear();
      return this._firstPaintHold ? this.scheduleUpdate() : super.scheduleUpdate();
    }
    // Asked again once the hold ends: a `hass` set meanwhile can name a language still to load,
    // which holds the draw for what is left of the same timeout.
    return hold.then(() => {
      if (this._firstPaintHold === hold) this._firstPaintHold = undefined;
      return this.scheduleUpdate();
    });
  }

  /**
   * Readies a card for its first draw: its to-dos read from the store, the cache with them, whatever
   * `hass` it has by now; and its width taken at once rather than after `WIDTH_SETTLE_DELAY`
   * (`_drawsAtFirstWidth`), so the layout, the mode the toolbar names, the dock, and with it `◧` and
   * the sidebar, are decided in the frame that first draws the card (spec §6.2). A width that moves
   * later is handled as it always was.
   */
  private _beforeFirstPaint(): void {
    if (this._futureConfig || !this.isConnected || !this._drawsAtFirstWidth) return;
    if (this.hass && this._todoSetup.kind !== 'none') this._todos?.sync?.(this._todoHost);
    if (this._cardWidthPx !== null) return;
    // Not on screen it has no box, and its style names a length no one measured: `100%`.
    if (!(this.getBoundingClientRect().width > 0)) return;
    const width = Number.parseFloat(getComputedStyle(this).width);
    if (!(width > 0)) return;
    this._syncToolbarLabels(width);
    this._handleWidthMeasured(width, false, false);
    this._scheduleWidthMeasurement(width);
  }

  connectedCallback() {
    super.connectedCallback();
    hearOnlyBoxes(this.renderRoot);
    speakEdges(this.renderRoot, () => this.effectiveLanguage);
    if (this._futureConfig) {
      if (!this.hasUpdated) this._languageAsked = '';
      this._askLanguage();
      this.requestUpdate();
      return;
    }
    this._startCard();
  }

  private _startCard(): void {
    Logger.debug('Component connected');
    // Every card on the page shares one zone, so one that has not seen the new `hass` yet still
    // draws again when another card's moves it.
    this._stopZoneWatch ??= Zone.onChange(() => this.requestUpdate());
    this._visit.monthAttached();
    this._day.dayAttached();
    // Put back elsewhere, it needn't draw for anything else.
    if (this.hasUpdated) this._tellScreenChrome();
    this._carryPendingChoice();
    this._watchIdle();
    this._ownHeight.watch();
    if (this.hasUpdated && this.effectiveView === 'grid') this._gridRoom.watchPhone();
    // Somebody just opened it, however long ago the last one was closed.
    if (this.overlayFrame) this._idleReturn.somebodyThere();
    // The overlay's card says so on itself, for the stylesheet: its foot keeps clear of the
    // device's home indicator, and a narrow month's list scrolls under it (`IN_OVERLAY_ATTRIBUTE`).
    this.toggleAttribute(DialogNames.IN_OVERLAY_ATTRIBUTE, this.overlayFrame !== undefined);
    if (this._todoSetup.kind !== 'none') {
      // Refused before, as on a dropped connection, it is asked for again (the loader forgets it).
      if (this._todos === null) this._loadTodos();
      else if (
        this._todos === undefined &&
        this._todoInstall &&
        !this._firstPaintWaits.has('todos')
      ) {
        this._holdFirstPaint('todos', this._todoInstall);
      }
      this._todos?.attachStyles(this.shadowRoot!);
      adoptTodoSeams(this.shadowRoot!);
      this._todos?.sync?.(this._todoHost);
      // Disconnecting disposed its surfaces, and nothing else draws them afresh.
      this.requestUpdate();
    }

    // Its events rest while it is off the page, and a draw asks for them.
    if (this.hasUpdated && this._year.yearShown) this.requestUpdate();

    // Before the first load below, so it starts at once rather than after the hold. Asked afresh
    // here rather than when removed, so a card off the page begins no hold of its own: one put
    // back before it drew waits again for a language still loading.
    if (!this.hasUpdated) this._languageAsked = '';
    this._askLanguage();
    // A first draw skipped off the page is drawn now, under the hold just begun again.
    const undrawn = this._undrawnChanges;
    this._undrawnChanges = undefined;
    for (const [name, before] of undrawn ?? []) this.requestUpdate(name, before);
    if (undrawn) this.requestUpdate();

    // A to-do-only card loads no events and keeps no refresh timer (spec §8.5).
    const calendars = this._todoSetup.kind !== 'todo-only';
    // Provisional: the load below re-arms it for the data's own deadline once it lands.
    if (calendars) this.startRefreshTimer();

    // The page URL may have moved while the card was away, unheard; read before the load below.
    this._adoptUrlStartDate();
    this._listenToUrl(this._urlStartDate !== null);

    this._appearLoadPending = calendars;
    if (calendars) this.updateEvents('navigate');

    this._scheduleWeatherSetup();

    document.addEventListener('visibilitychange', this._handleVisibilityChange);

    window.addEventListener(CalendarChanges.CALENDARS_CHANGED_EVENT, this._handleCalendarsChanged);
    window.addEventListener(Legend.LEGEND_CHANGED_EVENT, this._calendarFilter.handleLegendChanged);
    window.addEventListener('storage', this._calendarFilter.handleStorageChanged);
    // On the shadow root: a move between two of its elements never reaches the host.
    this.renderRoot.addEventListener(
      'focusout',
      this._calendarFilter.forgetFoldedChip as EventListener,
    );
    this._calendarFilter.resyncHiddenCalendars();

    // Judged again on return, its listeners and timer taken up again by that update: a condition
    // may have turned while the card was away, and nothing listened while it was.
    if (this.config?.entities?.some((entry) => typeof entry !== 'string' && entry.visibility)) {
      this.requestUpdate();
    }

    this._syncEntityColors();

    this._syncTemplateValues();

    // Full size lies over the page rather than in it.
    if (!this.overlayFrame) this._far.join();
    this._startWidthObserver();

    // Disconnect tears title-scrolling observers down, and reconnect does not
    // necessarily schedule a Lit update. Reacquire from the existing shadow DOM
    // immediately; the first connection still gets its normal post-render sync.
    this._syncTitleScroll();
    this._syncTitleFits();
    this._grid.syncGridDisclosureSafety();
    this._scroll.syncHeadPin();
    this._syncDockRadius();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this._visitFence.clear();
    this._relay.stop();
    this._onDashboard = undefined;
    this._placeTold = false;
    this._dropWaitingPress?.();
    // A card removed before it drew waits for nothing: the update it holds runs now, drawing
    // nothing off the page (`shouldUpdate`), its timer ends, and Lit is free to schedule the next
    // (`scheduleUpdate` holds no card off the page).
    // Put back before it drew, as a dashboard moving its cards does, it waits again for pending
    // files in `connectedCallback`, for what is left of the one timeout: the deadline stays.
    this._releaseFirstPaint?.();
    this._pages.dropLoadSoon();
    if (!this._futureConfig) this._stopCard();
  }

  private _stopCard(): void {
    this._far.leave();
    this._stopZoneWatch?.();
    this._stopZoneWatch = undefined;
    this._idleReturn.leaveCard();
    this._ownHeight.release();
    this._day.dayDetached();
    this._visit.monthDetached();
    // WebKit fires no blur on a card taken off the page while it holds focus, so the tab stop its
    // focus gave it is given up here (`focusCardItself`).
    Render.releaseCardItself(this.renderRoot.querySelector<HTMLElement>('ha-card'));
    this._scroll.stopAreaWatch();
    this._year.syncYear();
    if (this._previewChoice !== undefined) this._setPreviewChoice(undefined);
    this.renderRoot.removeEventListener(
      'focusout',
      this._calendarFilter.forgetFoldedChip as EventListener,
    );
    this._listenToUrl(false);

    this._stopWidthObserver();
    this._syncStartWatch();
    this._sidebarResize?.cancel();
    this._flushSidebarWidth();
    for (const surface of this._todoSurfaces.values()) surface.dispose();
    this._todoSurfaces.clear();
    // The card goes: the check-offs it made are sent now, once, and its lists let go (spec §13.1).
    this._todos?.release?.(this._todoHost);
    this._grid.stopGridDisclosureObserver();
    this._fontProbe.release();
    this._scroll.stopHeadPinObserver();
    this._listColumns?.release();
    this._daysRun?.release();
    this._gridRun.rest();
    this._weekSlide.leave();
    this._steps.forget();
    this._dayCards.release();
    if (DEV_READING_TRACE) stopReadingTrace(this.renderRoot);
    this._gridRoom.release();
    this._gridPast.release();
    this._lanes.laneScrollArea?.removeEventListener('scroll', this._lanes.markLanesBefore);
    this._lanes.laneScrollArea = null;
    this._lanes.dateColumnObserver?.disconnect();
    this._lanes.dateColumnObserver = null;
    this._lanes.dateColumnWatched = null;
    this._stopTitleScrollObserver();
    this._stopTitleFits();
    this._month.stopMonthList();
    this._month.stopMonthProbes();
    this._summary.stop();
    this._month.stopMonthRoom();
    this._month.stopMonthDays();
    this._month.stopWeekdays();
    Menu.closeMenus(this.renderRoot);
    this._search?.close();
    this._datePicker?.close();
    this._dayPanel?.close();
    this._settleSearchRing();
    this._toolbarFontsCleanup?.();
    this._toolbarFontsCleanup = null;
    this._settleResetConfirmation();
    this._pages.settleHomeConfirmation();
    this._pages.hearDates();
    this._calendarFilter.cancelLegendFit();

    this._weatherSetupVersion++;
    this._weatherSetupPending = false;

    this._cleanupWeatherSubscriptions();

    this._templateValues.stop();

    // Supersede any in-flight updateEvents. Detached setConfig can move
    // `_instanceId` while a pre-disconnect fetch is still open; without this
    // bump the late response is not superseded, and draws the old calendar's
    // events under the configuration that replaced it until the next load.
    this._eventRequestGeneration++;
    this.isLoading = false;
    this._settleRefreshPhase();

    if (this._refreshTimerId) {
      clearTimeout(this._refreshTimerId);
      this._refreshTimerId = undefined;
    }

    if (this._initialLoadRetryId) {
      clearTimeout(this._initialLoadRetryId);
      this._initialLoadRetryId = undefined;
    }

    this._endGesture();
    this._forgetDropped();
    this._derivedClick = null;
    this._spaceArmedOn = null;
    this._swipe.swipeArrival = null;
    this._swipe.stopMotion();
    this._swipe.release();
    this._relay.stop();
    this._swipe.bodyArrival = undefined;

    this._grid.stopNowLineTimer();
    this._stopMidnightTimer();
    this._nextDay.leaveNextDay();
    this._stopNowBoundaryTimer();
    this._stopClockTimer();
    this._stopVisibilityWatch();
    this._cancelPartialCommit();
    this._endWaiting();
    this._releaseLive();

    document.removeEventListener('visibilitychange', this._handleVisibilityChange);

    window.removeEventListener(
      CalendarChanges.CALENDARS_CHANGED_EVENT,
      this._handleCalendarsChanged,
    );
    this._leaveDashboard();
    window.removeEventListener(
      Legend.LEGEND_CHANGED_EVENT,
      this._calendarFilter.handleLegendChanged,
    );
    window.removeEventListener('storage', this._calendarFilter.handleStorageChanged);

    EntityColors.releaseEntityColors(this._onEntityColorsChanged);

    Logger.debug('Component disconnected');
  }

  //-----------------------------------------------------------------------------
  // WIDTH MEASUREMENT
  //-----------------------------------------------------------------------------

  /**
   * Begins observing the card's own width.
   */
  private _startWidthObserver(): void {
    if (this._resizeObserver || typeof ResizeObserver === 'undefined') {
      return;
    }

    this._resizeObserver = watchSizes((entries) => {
      if (this._far.sized()) return;
      const width = entries[0]?.contentRect?.width;
      // What moves was measured at another width. Not for a scroll bar that comes or goes with a day.
      if (width && Math.abs(width - (this._toolbarWidthPx ?? width)) > SCROLL_BAR_PX) {
        this._relay.stop();
      }

      if (typeof width === 'number' && width > 0) {
        this._boxPx = Math.round(entries[0].borderBoxSize?.[0]?.inlineSize ?? this.offsetWidth);
        // The layout is as wide as the calendar column beside a docked sidebar; the action row
        // spans the card in every state, and is planned at its width (`_syncToolbarLabels`).
        const layoutPx = this._layoutWidth(width);
        // The card moved under an open menu, which is placed by where its button was, and
        // under the search panel, whose beak points at the magnifier.
        if (this._toolbarWidthPx !== null && Math.abs(width - this._toolbarWidthPx) > 0.5) {
          Menu.closeMenus(this.renderRoot);
          this._search?.close();
          this._dayPanel?.close();
        }
        this._syncToolbarLabels(width);
        // A month's form is decided from the width alone.
        if (this._month.syncMonthForm(layoutPx, width) && this.effectiveView === 'month') {
          this.requestUpdate();
        }
        this._listColumns?.refit();
        if (this._yearDrawn) this._year.yearResized();
        this._calendarFilter.scheduleLegendFit();
        // Drawn before it had a width, as in a hidden tab, and now about to be seen.
        if (this.hasUpdated && this._cardWidthPx === null && this._drawsAtFirstWidth) {
          this._handleWidthMeasured(width, false, false);
        }
        this._scheduleWidthMeasurement(width);
      }

      // A Month line's tags and avatar give way to its title as the card narrows.
      this._fitMonthLineLabels();
      // A resize can change the time body's height, or a day column's width, without any
      // width threshold moving, so the grid's scale is re-read on every resize rather than
      // only after a re-render.
      this._scheduleGridScaleSync();
      // And whether some of a list's scrolling lanes lie under its dates.
      this._lanes.markLanesBefore();
      this._lanes.pinLaneNotice();
      // And whether the events area still scrolls up and down.
      this._scroll.syncAreaScrollStop();
      this._lines.fit(this._nowNextDrawn);

      // A narrow month's list growing under a cap watches no box of its own room, so a cap that
      // moves is heard here, where it clamps the card or lets it grow again (`_month._watchMonthList`).
      if (this._month.monthListGrows) this._month.syncMonthListFit();
      this._month.syncMonthHeights();
      const { width: across, height: down } = entries[0]?.contentRect ?? {};
      const size = `${across} ${down}`;
      if (this._sizeSeen !== undefined && this._sizeSeen !== size) this._syncTextZoom(true);
      this._sizeSeen = size;
    });

    this._resizeObserver.observe(this);
  }

  /**
   * Records the card's width for the toolbar, and re-renders at once if that moves it across the
   * width the switcher's words need, the width the month fits in full from, or a width at which
   * the start group's plan folds a control more or fewer.
   *
   * No hysteresis: a dashboard sizes the card, not the card's content, so neither the switcher's
   * words nor the month's form can feed back into the width they were chosen from, and there is
   * no loop for a band to damp. Whether the switcher shows words also depends on which controls
   * the row draws, so that is decided at render (`_toolbarLabeledFor`); this only notices a
   * threshold being crossed.
   *
   * @param widthPx - Measured card width in CSS pixels
   */
  private _syncToolbarLabels(widthPx: number): void {
    // The switcher's own threshold, the one the row drawn last needs, and the width the month
    // fits in full from. The first is there without a switcher too: a card's first measurement
    // crosses it from none, which draws the row the later measurements read.
    const views = this._switcher.switcherLayouts;
    const thresholds = [
      ToolbarFold.switcherLabelWidth(views.length > 0 ? views : LAYOUT_NAMES),
      this._toolbarLabelMinWidthPx,
    ].filter((threshold): threshold is number => typeof threshold === 'number');
    // The month is drawn in the heading row, the calendar column's beside a docked sidebar.
    const heading = this._monthFit
      ? this._sharedMonthTitle()
        ? this._sharedTitleThresholds()
        : [this._monthFit.fullFromPx, ...(this._headingFits() ?? [])]
      : [];
    const band = (width: number | null): string => {
      if (width === null) return '';
      const row = this._calendarBodyWidth(width);
      return [
        ...thresholds.map((from) => width >= from),
        ...heading.map((from) => row >= from),
        JSON.stringify(this._openedStep(row)),
      ].join();
    };
    const crossed = band(widthPx) !== band(this._toolbarWidthPx);
    const replanned = this._rowPlanKey(widthPx) !== this._rowPlanKey(this._toolbarWidthPx);
    // Words that overflowed at some width are tried again once the card grows past it.
    const overflowed = this._toolbarLabelsOverflowed;
    const outgrew =
      overflowed !== null &&
      widthPx > overflowed.widthPx &&
      (this._toolbarWidthPx ?? 0) <= overflowed.widthPx;

    // The guard's fold holds at the width it was recorded at, and only there.
    if (widthPx !== this._toolbarWidthPx) this._startFoldGuard = null;
    const shrank = widthPx < (this._toolbarWidthPx ?? 0);
    this._toolbarWidthPx = widthPx;
    const unlaid = this._headerUnlaid;
    this._headerUnlaid = false;
    if (this._wayBackName) this._syncTitleRoom();
    if ((crossed || replanned || outgrew || unlaid) && Config.resolveToolbar(this.config).show) {
      this.requestUpdate();
    } else if (shrank && this.hasUpdated) {
      // The thresholds are English's: longer words run out of room before one is crossed.
      this._syncToolbarLabelFit();
    }
  }

  /**
   * Defers acting on a measured width until the measurements stop arriving.
   *
   * @param widthPx - Measured content width in CSS pixels
   */
  private _scheduleWidthMeasurement(widthPx: number): void {
    if (this._widthSettleTimerId !== null) {
      clearTimeout(this._widthSettleTimerId);
    }

    this._widthSettleTimerId = window.setTimeout(() => {
      this._widthSettleTimerId = null;
      this._handleWidthMeasured(widthPx, false, true);
    }, Constants.TIMING.WIDTH_SETTLE_DELAY);
  }

  /** What hears how wide the card is drawn while its start waits for that (`_syncStartWatch`). */
  private _startWatch: { readonly boxes: ResizeObserver; readonly card: Element } | null = null;
  private _startTimer?: ReturnType<typeof setTimeout>;

  /**
   * Has a card whose own element has no box, as `display: contents` leaves it, start by the width of
   * what is drawn in it: its own is 0 for good, and a start that waits for one would never come. The
   * inner box is asked for this alone, and has to settle as the card's own does. It is read as finely
   * as that is, and only once it has room inside: in a place of no width its frame alone is left of it.
   */
  private _syncStartWatch(): void {
    const card =
      this._modes.startOpen &&
      this.isConnected &&
      this.shadowRoot?.querySelector<HTMLElement>('ha-card');
    if (card && this._startWatch?.card === card) return;
    this._startWatch?.boxes.disconnect();
    this._startWatch = null;
    clearTimeout(this._startTimer);
    if (!card || typeof ResizeObserver === 'undefined') return;
    const boxes = watchSizes(([{ contentRect, borderBoxSize }]) => {
      clearTimeout(this._startTimer);
      if (!(contentRect.width > 0)) return;
      const width = borderBoxSize?.[0]?.inlineSize ?? card.getBoundingClientRect().width;
      this._startTimer = setTimeout(() => {
        if (this.offsetWidth > 0 || !this._modes.decideStart(width)) return;
        this._modes.settleShown();
        // Drawn as any card without a width of its own is, with every day it is configured for.
        this._redrawFit(
          ViewConfig.resolveColumnFit(this.requestedView, this._fitConfig, null, null),
        );
        this.requestUpdate();
      }, Constants.TIMING.WIDTH_SETTLE_DELAY);
    });
    boxes.observe(card);
    this._startWatch = { boxes, card };
  }

  /** Whether the width in use was read before the dashboard settled (`_drawsAtFirstWidth`). */
  private _widthUnsettled = false;

  /** The card's width once the dashboard has settled at one, or null. */
  private get _settledWidth(): number | null {
    return this._widthUnsettled ? null : this._cardWidthPx;
  }

  /** The card's own width, its border and padding among it, as its observer last heard it. */
  private _boxPx: number | null = null;
  /** The same as read from the page before that, for the draw under way. */
  private _boxRead: number | null = null;

  /**
   * The card's width in whole pixels, as `offsetWidth` has it, and read from the page once a draw at most.
   * Year asks for it as its template is built, and a read there has the browser lay out the view that
   * leaves once more, for nobody.
   */
  private get _heardPx(): number {
    return this._boxPx ?? (this._boxRead ??= this.offsetWidth);
  }

  /**
   * Whether the card takes the first width it can read at once, for the first frame it is seen in,
   * and the settled one after `WIDTH_SETTLE_DELAY`: a card whose toolbar names what is drawn, and
   * one with lists, which dock by width. Drawn at no width first, it said one layout for a moment and
   * then another.
   */
  private get _drawsAtFirstWidth(): boolean {
    return this._todoSetup.kind !== 'none' || Config.resolveToolbar(this.config).show;
  }

  //-----------------------------------------------------------------------------
  // WHAT THE CLOCK CHANGES
  //-----------------------------------------------------------------------------

  /**
   * Whether the window the card opens with moves as days pass: no start date, or a relative
   * one. Memoized per start date, because resolving one logs and this is read after every
   * update.
   */
  private get _windowFollowsToday(): boolean {
    const startDate = this.config.start_date;
    if (this._followsTodayCache === null || this._followsTodayCache.startDate !== startDate) {
      this._followsTodayCache = {
        startDate,
        follows: EventUtils.startDateFollowsToday(startDate),
      };
    }
    return this._followsTodayCache.follows;
  }

  /**
   * Whether the card needs to hear about midnight from a timer of its own. Each reason is a
   * render that would otherwise draw a new day from the old day's events, until the next
   * refresh or an unrelated update:
   *
   * - A grid or column card shedding day columns keeps today among the ones it draws
   *   (`visibleDayWindowStart`), so its slice moves at midnight even on fixed dates.
   * - Year marks today, whatever days the card starts from.
   * - A window that follows today moves at midnight, and draws its new last day empty until
   *   new events arrive.
   *
   * A card on fixed dates drawing all of them has nothing that moves at midnight. A grid with its
   * now line hears about midnight from the line's tick as well, up to a minute later, so without
   * the timer its window would wait for the tick. Of the timer and the tick only the first to see
   * the new day loads (`_claimRollover`).
   */
  private get _wantsMidnightTimer(): boolean {
    const shedding =
      (this.effectiveView === 'grid' || this.effectiveView === 'column') &&
      this._shownColumnCount > 0 &&
      this._shownColumnCount < this.effectiveConfig.days_to_show;

    return shedding || this._windowFollowsToday || this._year.yearShown;
  }

  /**
   * Holds a timer for the next local midnight exactly while `_wantsMidnightTimer` asks for one.
   *
   * Reconciled from `updated()`, like the now-line timer, because the column count and the
   * view both change after connection. The timer re-renders once and this re-arms it for the
   * following midnight, so a card left open for a week moves its window every night.
   *
   * Set again on every render with the delay measured then, like the other display timers: a
   * timer the browser held back while the machine slept keeps the delay it had left. And where
   * the day it was set on has already ended, midnight passed while it was held back, so the
   * new day loads at once rather than waiting for the following midnight.
   */
  private _syncMidnightTimer(): void {
    if (!this.isConnected || !this._wantsMidnightTimer) {
      this._stopMidnightTimer();
      return;
    }

    const now = new Date();
    const today = FormatUtils.getLocalDateKey(now);
    const missed =
      this._midnightTimerId !== null &&
      this._midnightArmedDay !== null &&
      this._midnightArmedDay !== today;
    this._stopMidnightTimer();
    this._midnightArmedDay = today;
    if (missed) this._onMidnight();

    // One second past, so the render it causes reads the new day even if the timer fires a
    // little early. Built from local fields, so a DST night is as long as it really is.
    const nextMidnight = Zone.at(Zone.year(now), Zone.month(now), Zone.date(now) + 1, 0, 0, 1);
    this._midnightTimerId = window.setTimeout(() => {
      this._midnightTimerId = null;
      this._midnightArmedDay = null;
      this._onMidnight();
    }, nextMidnight.getTime() - now.getTime());
  }

  /** Midnight has passed: repaint, and load the new day where the window moved with it. */
  private _onMidnight(): void {
    this.requestUpdate();
    // A window that follows today moves at midnight — start_of_week only once a week — and
    // drawing the new window from the old window's events shows false empty days. A cache
    // load fetches exactly when the window it asks for has changed.
    if (this._claimRollover()) void this.updateEvents('cache');
  }

  /**
   * Whether the midnight timer is the one to load the new day.
   *
   * A card drawing its now line hears about midnight from the line too: its minute tick, and the
   * timer starting again when a hidden tab comes back, load the new day the first time they see
   * it, and record that day (`_grid.nowLineDayKey`). The timer records it the same way, so of the
   * timer and the line only the first to see the new day loads, and the other only repaints. The
   * cache cannot promise that on its own: a window with no events is kept for seconds only, and a
   * browser may keep nothing.
   *
   * @returns False where the line has already loaded the new day
   */
  private _claimRollover(): boolean {
    if (!this._grid.wantsNowLine) return true;
    const dayKey = FormatUtils.getLocalDateKey(new Date());
    if (this._grid.nowLineDayKey === dayKey) return false;
    this._grid.nowLineDayKey = dayKey;
    return true;
  }

  private _stopMidnightTimer(): void {
    if (this._midnightTimerId !== null) {
      clearTimeout(this._midnightTimerId);
      this._midnightTimerId = null;
    }
  }

  /**
   * Whether the card draws a view that changes at event boundaries without a repaint of its
   * own. List, column and month always do: month dims a line, a bar and a listed row as its event
   * ends, and drops it under `show_past_events: false`. Grid does when its now line is off: the
   * line's minute tick is what otherwise repaints a finished event dim, or away under
   * show_past_events off. Under Now & Next it does as well, for an event that begins and ends
   * within a minute. Year draws no event by the hour, so only for an `allday_expires_at`.
   */
  private get _wantsNowBoundary(): boolean {
    return (
      this.effectiveView === 'list' ||
      this.effectiveView === 'column' ||
      this.effectiveView === 'month' ||
      (this._yearDrawn && EventUtils.retiresAllDay(this.config)) ||
      (this.effectiveView === 'grid' && (!this._grid.wantsNowLine || this.config.now_next === true))
    );
  }

  /**
   * Holds a timer for the next event boundary exactly while a view that needs one is on screen.
   *
   * Reconciled from `updated()` like the other timers, and re-armed by the render the timer
   * itself causes, so it walks from one boundary to the next. It reuses the boundary computed
   * from the same events, so the renders in between cost no scan, only setting the timer again.
   */
  private _syncNowBoundaryTimer(): void {
    const wanted =
      this.isConnected && this._wantsNowBoundary && document.visibilityState !== 'hidden';
    // What is drawn, so a hidden calendar's events never wake the card.
    const events =
      wanted && this._yearDrawn
        ? this._year.yearEvents().filter(({ start }) => start.date)
        : (this._endless?.eventsHeld ?? this._shownEvents);
    const config = this.effectiveConfig;

    // An armed timer computed from these same events is still right until it fires: no
    // boundary lies between the moment it was computed and the one it waits for, and a
    // later moment cannot add one. So the renders in between skip the scan.
    const boundary =
      wanted &&
      this._nowBoundaryTimerId !== null &&
      this._nowBoundaryEvents === events &&
      this._nowBoundaryConfig === config &&
      this._nowBoundaryAt !== null &&
      this._nowBoundaryAt > Date.now()
        ? this._nowBoundaryAt
        : wanted
          ? EventUtils.nextEventBoundary(events, Date.now(), config)
          : null;
    // While Grid's band waits for nobody to be at the card, it asks again when it is told to.
    const { bandWait } = this._grid;
    const next =
      wanted && bandWait !== null
        ? Math.min(boundary ?? Infinity, Date.now() + bandWait)
        : boundary;

    if (next === null) {
      this._stopNowBoundaryTimer();
      return;
    }

    // Set again on every render, with the delay measured now. A timer the browser held back
    // while the machine slept keeps the delay it had left, and would fire late by the length
    // of the sleep; the render on waking is the moment to correct it.
    this._stopNowBoundaryTimer();
    this._nowBoundaryAt = next;
    this._nowBoundaryEvents = events;
    this._nowBoundaryConfig = config;
    // A second past the boundary, so the render reads the new state even if the timer fires
    // a little early, and capped so a boundary far ahead never meets setTimeout's 24.8-day
    // limit; the capped timer simply re-arms.
    const delay = Math.min(next - Date.now() + 1000, Constants.TIMING.NOW_BOUNDARY_MAX_DELAY);
    this._nowBoundaryTimerId = window.setTimeout(() => {
      this._nowBoundaryTimerId = null;
      this._nowBoundaryAt = null;
      if (!this._far.putsOff(this._redrawForTime)) this.requestUpdate();
    }, delay);
  }

  private _stopNowBoundaryTimer(): void {
    if (this._nowBoundaryTimerId !== null) {
      clearTimeout(this._nowBoundaryTimerId);
      this._nowBoundaryTimerId = null;
    }
    this._nowBoundaryAt = null;
    this._nowBoundaryEvents = null;
    this._nowBoundaryConfig = null;
  }

  /**
   * Draws the card again for something that moves no block: the clock, or a to-do's status. Not a
   * bare request, so Grid refits nothing for it (`_grid.gridDisclosureChanged`).
   */
  private _repaintInPlace(): void {
    this._repaintingInPlace = true;
    try {
      this.requestUpdate();
    } finally {
      this._repaintingInPlace = false;
    }
  }

  /**
   * When the card next draws something different with nothing else changing, other than at
   * an event's start or end, which `_syncNowBoundaryTimer` covers.
   *
   * A minute from now while a countdown or count-up that names minutes or hours, time left, or a
   * progress bar, is on screen, or while one day's hours go on with the time (`GridRoom.followsNow`).
   * Otherwise the next local midnight, which moves the mark of today, "Today"
   * and "Tomorrow", a countdown or count-up that names days, the day counter, and the dimming of
   * a past all-day event or empty day, on every card. Sooner where the forecast turns stale
   * before then (`_weatherStale`). Null where the now line's own tick repaints every minute
   * anyway.
   *
   * @param now - Epoch milliseconds
   * @returns Epoch milliseconds, or null
   */
  private _nextClockRepaint(now: number): number | null {
    if (this._grid.wantsNowLine) return null;
    const next = this._nextClockTextRepaint(now);
    const staleAt = Weather.forecastStaleAt(this._weatherCurrentAt, this._weatherPlanned.types);
    // A moment past, so the render reads the forecast as stale even if the timer fires early.
    return staleAt !== null && staleAt >= now && staleAt + 1000 < next ? staleAt + 1000 : next;
  }

  /**
   * When the clock text, the marks of today included, next changes (`_nextClockRepaint`).
   *
   * @param now - Epoch milliseconds
   * @returns Epoch milliseconds
   */
  private _nextClockTextRepaint(now: number): number {
    const midnight = this._midnightAfter(now);

    return this._gridRoom.followsNow || this._drawsMovingClockText(now, midnight)
      ? Math.min(now + Constants.TIMING.CLOCK_TICK_INTERVAL, midnight)
      : midnight;
  }

  /**
   * A second past the next local midnight, so a render then reads the new day even if the timer fires a
   * little early. Built from local fields, so a DST night is as long as it really is.
   */
  private _midnightAfter(now: number): number {
    const today = new Date(now);
    return Zone.at(Zone.year(today), Zone.month(today), Zone.date(today) + 1, 0, 0, 1).getTime();
  }

  /**
   * Whether a countdown, a count-up, time left or a progress bar on screen changes within the
   * next minute or so.
   *
   * A countdown to a start later today reads in minutes or hours, as a count-up from an end
   * earlier today does; one to or from another day reads in days, and moves only at midnight. A
   * progress bar moves while its event runs, and so does time left. The day counter, which takes
   * the place of both on an event a day or longer, moves only at midnight. An event's end, where
   * its count-up begins, is a boundary `_syncNowBoundaryTimer` already renders at.
   *
   * Each event's own countdown options decide (`Presentation.movingCountdownWords`), so a
   * calendar that counts down on a card that does not still ticks, and a calendar that does not on
   * a card that does asks for nothing. Month draws neither, whatever a calendar says.
   *
   * @param now - Epoch milliseconds
   * @param midnight - The next local midnight, in epoch milliseconds
   * @returns True when the minute tick is needed
   */
  private _drawsMovingClockText(now: number, midnight: number): boolean {
    const config = this.effectiveConfig;
    const progress = config.show_progress_bar;
    const words = Presentation.movingCountdownWords(config, this.effectiveView);
    if (!words && !progress) return false;
    // A row the day counter counts draws no bar and no time left (`buildEventPresentation`), so
    // it has nothing that moves by the minute. Grid draws no counter and keeps its bars
    // (`groupEventsByDay`).
    const counted = this.effectiveView !== 'grid';
    const at = new Date(now);

    return this._clockTextEvents().some((event) => {
      if (event._isEmptyDay) return false;
      const dayCounted = progress && counted && EventUtils.countsDays(event);
      if (progress && !dayCounted && EventUtils.calculateEventProgress(event) !== null) {
        return true;
      }
      return words !== null && words(event, at, midnight, dayCounted);
    });
  }

  /**
   * The events whose clock text the minute tick asks about (`_drawsMovingClockText`): the shown
   * ones, or, where a compact limit cuts the list, the rows it keeps, so a countdown or a bar it
   * hides asks for no tick. Grouped only then, since only a limited list leaves a running row
   * out, and grouping is the render's own cost.
   *
   * @returns Events, or rows of them
   */
  private _clockTextEvents(): Types.CalendarEventData[] {
    if (this.isExpanded || !this.hasCompactModeLimits()) return this._shownEvents;
    return this.groupedEvents.flatMap((day) => day.events);
  }

  /**
   * Holds the clock repaint (`_nextClockRepaint`) while the card is connected and visible.
   *
   * Reconciled from `updated()` like the other timers, and set again on every render with the
   * delay measured then. A timer the browser held back while the machine slept keeps the delay
   * it had left, and would fire late by the length of the sleep; the render on waking is the
   * moment to correct it. A render also redraws everything this repaints, so a minute tick
   * pushed back by renders in between loses nothing.
   *
   * @param isPutOff - Whether the card lets the minutes pass until it draws, and waits for midnight alone
   */
  private _syncClockTimer(isPutOff = false): void {
    const now = Date.now();
    const next =
      this.isConnected && document.visibilityState !== 'hidden'
        ? isPutOff
          ? this._midnightAfter(now)
          : this._nextClockRepaint(now)
        : null;

    if (next === null) {
      this._stopClockTimer();
      return;
    }

    this._stopClockTimer();
    this._clockTimerAt = next;
    this._clockTimerDay = FormatUtils.getLocalDateKey(new Date());
    this._clockTimerId = window.setTimeout(() => this._tickClock(), Math.max(0, next - Date.now()));
  }

  private _stopClockTimer(): void {
    if (this._clockTimerId !== null) {
      clearTimeout(this._clockTimerId);
      this._clockTimerId = null;
    }
    this._clockTimerAt = null;
  }

  /**
   * Listens for what can change a visibility condition's answer with nothing else changing: each
   * `screen` condition's media query, the next moment a `time` condition turns, and core's answer
   * to each condition only it can judge. Every other condition reads a `hass` the card already
   * renders for (`HassRelevance`).
   *
   * Reconciled from `updated()` like the other timers, kept while the card hides itself for
   * `hide_when_empty`, which leaves it connected, and dropped while it is detached or edited.
   * Each only requests an update; the update judges the conditions again
   * (`_refreshVisibility`).
   */
  private _syncVisibilityWatch(): void {
    // A list's own conditions are watched as a calendar entry's are (backlog item 671).
    const entities =
      this.isConnected && !this._isBeingEdited
        ? [
            ...(this.config?.entities ?? []),
            ...Profiles.chipConditions(this.config),
            ...this._listEntries.filter((list) => list.visibility !== undefined),
          ]
        : [];

    const questions = new Map(Visibility.entriesCoreConditions(entities));
    if (this.isConnected && !this._isBeingEdited) {
      for (const { key, condition } of this._idleReturn.returnQuestions) {
        questions.set(key, condition);
      }
    }
    this._coreConditions.sync(this.hass, questions);

    const queries = new Set(Visibility.entriesMediaQueries(entities));
    for (const [query, stop] of this._visibilityQueries) {
      if (queries.has(query)) continue;
      stop();
      this._visibilityQueries.delete(query);
    }
    for (const query of queries) {
      if (this._visibilityQueries.has(query)) continue;
      this._visibilityQueries.set(query, this._listenToMediaQuery(query));
    }

    const next = Visibility.entriesNextChange(entities, this.hass, Date.now());
    if (next === null) {
      this._stopVisibilityTimer();
      return;
    }
    if (this._visibilityTimerId !== null && this._visibilityTimerAt === next) return;

    this._stopVisibilityTimer();
    this._visibilityTimerAt = next;
    // A second past the moment, so the update reads the new answer even if the timer fires a
    // little early, and capped as the event boundary's timer is; a capped timer simply re-arms.
    const delay = Math.min(next - Date.now() + 1000, Constants.TIMING.NOW_BOUNDARY_MAX_DELAY);
    this._visibilityTimerId = window.setTimeout(
      () => {
        this._visibilityTimerId = null;
        this._visibilityTimerAt = null;
        Logger.debug('Visibility: a time condition may have turned');
        this.requestUpdate();
      },
      Math.max(0, delay),
    );
  }

  /**
   * Starts listening to one media query, asking for an update whenever it starts or stops
   * matching.
   *
   * @param query - The media query
   * @returns How to stop listening
   */
  private _listenToMediaQuery(query: string): () => void {
    let list: MediaQueryList | undefined;
    try {
      list = window.matchMedia?.(query);
    } catch {
      list = undefined;
    }
    if (!list?.addEventListener) return () => undefined;
    const changed = () => {
      Logger.debug(`Visibility: ${query} now ${list?.matches ? 'matches' : 'does not match'}`);
      this.requestUpdate();
    };
    list.addEventListener('change', changed);
    return () => list?.removeEventListener('change', changed);
  }

  private _stopVisibilityTimer(): void {
    if (this._visibilityTimerId !== null) {
      clearTimeout(this._visibilityTimerId);
      this._visibilityTimerId = null;
    }
    this._visibilityTimerAt = null;
  }

  /**
   * Stops every listener, timer and subscription the visibility conditions hold, as the card
   * detaches.
   */
  private _stopVisibilityWatch(): void {
    for (const stop of this._visibilityQueries.values()) stop();
    this._visibilityQueries.clear();
    this._stopVisibilityTimer();
    this._coreConditions.stop();
  }

  /**
   * Repaints for the clock alone. Nothing moves in the grid, so like the now line's tick this
   * is not a bare request: it refits no block (`_grid.gridDisclosureChanged`). A card far out of the
   * window puts it off and sets no timer until it draws, so it waits for midnight here: another day is
   * drawn wherever the card is.
   */
  private _tickClock(): void {
    Logger.debug(`Clock repaint due ${String(new Date(this._clockTimerAt ?? Date.now()))}`);
    this._clockTimerId = null;
    this._clockTimerAt = null;
    const isNewDay = this._clockTimerDay !== FormatUtils.getLocalDateKey(new Date());
    if (isNewDay) this._whenSettled(this._repaintForTime);
    else if (this._passTime(this._repaintForTime)) this._syncClockTimer(true);
  }

  private readonly _repaintForTime = (): void => this._repaintInPlace();
  private readonly _redrawForTime = (): void => this.requestUpdate();

  /**
   * Draws what the passing time alone changed: once a view on its way has come in, and on a card far out of
   * the window once it comes near. The draw sets the timers again.
   *
   * @returns Whether it is put off on such a card
   */
  private _passTime(draw: () => void): boolean {
    const isPutOff = this._far.putsOff(draw);
    if (!isPutOff) this._whenSettled(draw);
    return isPutOff;
  }

  private _isRestDue = false;

  /**
   * Whether a view is on its way in, which then draws no more than comes into sight. The rest is drawn
   * once it is there and its last frame is painted.
   */
  private _comesIn(): boolean {
    if (!this._relay.runs) return false;
    if (!this._isRestDue) {
      this._isRestDue = true;
      this._onceIn(() => {
        this._isRestDue = false;
        this.requestUpdate();
      });
    }
    return true;
  }

  /**
   * Runs what draws more than is in view: at once, or once a view on its way has come in and is painted, and
   * any that has set out since.
   *
   * @returns Has it left undone
   */
  private _onceIn(run: () => void): () => void {
    let isOff = false;
    let cancel = (): void => undefined;
    const look = (): void => {
      if (isOff) return;
      const { settled } = this._relay;
      if (!settled) return run();
      void settled.then(() => {
        if (!isOff) cancel = afterPaint(look);
      });
    };
    look();
    return () => {
      isOff = true;
      cancel();
    };
  }

  /** Draws what Grid left out at first: its hours out of sight, and then the days beside those in view. */
  private _drawUnseen(): void {
    if (!this.isConnected) return;
    if (this.effectiveView === 'column') this._gridRun.fill();
    if (this.effectiveView !== 'grid') return;
    this._gridRoom.drawRest();
    if (!this._gridRoom.isBegun) this._gridRun.fill();
  }

  /** Runs what the clock asks for, once a view on its way has come in: half a second at most. */
  private _whenSettled(run: () => void): void {
    const { settled } = this._relay;
    if (settled) void settled.then(run);
    else run();
  }

  /**
   * Counts every bare update request except a repaint in place (see `_bareUpdateRequests`), and
   * marks any bare request as pending for `shouldUpdate`. A `hass` set before the first draw asks
   * for the language's file at once, so a card whose draw already waits, for `todos.js`, waits for
   * its language under the same hold.
   *
   * Lit calls this from its own constructor, before the counter's initializer has run, hence
   * the `?? 0`.
   */
  override requestUpdate(...args: Parameters<LitElement['requestUpdate']>): void {
    if (!this._movingDays) this._onlyMoved = false;
    if (args[0] === undefined) {
      this._bareUpdatePending = true;
      if (!this._repaintingInPlace) {
        this._bareUpdateRequests = (this._bareUpdateRequests ?? 0) + 1;
      }
    }
    if (args[0] !== undefined && this._changesProperty(args)) {
      const names = (this._pendingNames ??= new Set());
      if (args[0] === 'hass' && !names.has('hass')) {
        this._pendingHassBefore = args[1] as Types.Hass | undefined;
      }
      names.add(args[0]);
    }
    super.requestUpdate(...args);
    if (this._endNewsWait && !this._bringsNews()) this._endNewsWait();
    if (args[0] === 'hass' && !this.hasUpdated) this._askLanguage();
    if (args[0] === 'hass') this._askZone();
  }

  /**
   * Skips an update whose only cause is a `hass` that changed nothing the card draws: another
   * entity's state, on a dashboard where something changes every few seconds. Everything else
   * updates, a bare `requestUpdate()` batched with that `hass` included.
   *
   * @param changedProps - Properties changed since the last update
   * @returns False to skip the update
   */
  protected override shouldUpdate(changedProps: PropertyValues): boolean {
    const draws = this._judgeUpdate(changedProps);
    if (!draws) this._drawDeferred = false;
    return draws;
  }

  /**
   * `shouldUpdate`'s answer, ending the batch it judges.
   *
   * @param changedProps - Properties changed since the last update
   * @returns False to skip the update
   */
  private _judgeUpdate(changedProps: PropertyValues): boolean {
    const bare = this._bareUpdatePending;
    this._bareUpdatePending = false;
    this._pendingNames = undefined;
    this._pendingHassBefore = undefined;
    if (!this._futureConfig && changedProps.has('hass') && this.hass) {
      LiveCalendars.observeStates(this.hass);
    }
    // A card whose first draw was held never draws it off the page, as the update its removal
    // released would: put back while what it waits for still loads, it would show that frame,
    // without its to-dos or in English, and Lit's `hasUpdated` would end the hold it waits under
    // again (`connectedCallback`). What changed is kept for the draw it makes once connected.
    if (!this.hasUpdated && !this.isConnected && this._firstPaintDeadline !== undefined) {
      this._undrawnChanges = new Map([...changedProps, ...(this._undrawnChanges ?? [])]);
      return false;
    }
    if (this._futureConfig || bare || changedProps.size !== 1 || !changedProps.has('hass')) {
      return true;
    }

    return this._hassChangeDraws(changedProps.get('hass') as Types.Hass | undefined);
  }

  private _stopWidthObserver(): void {
    this._resizeObserver?.disconnect();
    this._resizeObserver = null;

    if (this._widthSettleTimerId !== null) {
      clearTimeout(this._widthSettleTimerId);
      this._widthSettleTimerId = null;
    }

    this._gridScaleRaf?.();
    this._gridScaleRaf = null;
  }

  //-----------------------------------------------------------------------------
  // PINNED ROWS
  //-----------------------------------------------------------------------------

  //-----------------------------------------------------------------------------
  // GRID SCALE
  //-----------------------------------------------------------------------------

  /**
   * Coalesces resize notifications into one re-measurement per frame.
   */
  private _scheduleGridScaleSync(): void {
    if (this._gridScaleRaf !== null || typeof requestAnimationFrame === 'undefined') {
      return;
    }

    this._gridScaleRaf = measureSoon(this.renderRoot, () => {
      this._gridScaleRaf = null;
      this._readGridTimeFont();
      this._grid.syncScales();
      this._month.syncMonthCapacity();
    });
  }

  /** Whether the card reads right to left: the direction its `:dir(rtl)` rules follow too. */
  private get _cardRightToLeft(): boolean {
    const card = this.renderRoot?.querySelector('ha-card');
    return card instanceof Element && getComputedStyle(card).direction === 'rtl';
  }

  /** What forgets where the panel about to open would open from, unless another has by then. */
  private _forgetsOrigin(): () => void {
    const origin = this._dayPanelOrigin;
    return () => {
      if (this._dayPanelOrigin === origin) this._dayPanelOrigin = null;
    };
  }

  /**
   * Opens a month day's panel: the day's events as the day model lists them, through Home
   * Assistant's dialog manager as the search panel is, beside what opened it, a wide day's
   * "+N more" or its cell, or a narrow month's list's "+N more".
   *
   * Focus comes back to what took it as the panel opened, when it closes, as the search panel's
   * magnifier does. From a wide month that is the day's cell, which becomes the month's tab stop:
   * its "+N more" is out of the Tab order. From a narrow month's list it is the list's
   * "+N more" itself, a stop of its own (`returnToAnchor`). A row pressed in the panel closes it
   * and runs what a tap on the event runs on the card, once the panel has gone (`_activate`), and
   * a row held runs what a hold on it runs there (`_runEventHold`). A
   * search's pick behind "+N more" rings its row there, and starts focus on it. Nothing opens
   * while the card is being edited.
   *
   * @param day - The day, at local midnight
   * @param anchor - What the panel opens beside: the day's "+N more" or its cell
   * @param focusRinged - Whether focus starts on the row a search rings, rather than on Close
   * @param returnToAnchor - Whether focus comes back to `anchor` rather than to the day's cell
   * @param only - The events to list in place of the day's, and what they are called: those of a year
   *   that had no room over a run of days
   */
  private _openDayPanel(
    day: Date,
    anchor: HTMLElement,
    focusRinged = false,
    returnToAnchor = false,
    only?: { events: () => Types.CalendarEventData[]; title: string },
  ): void {
    if (this._isBeingEdited) {
      Logger.debug('Not opening a day panel while the card is being edited');
      return;
    }
    this._dayPanel?.close();
    this._dayPanelNarrow = this._month.drawsNarrowMonth;
    // The panel opens from any layout's "+N more" on a card with lists, and from Grid's on any
    // card, and belongs to it: it closes when that layout, or the anchor, goes (spec §4.7).
    // Month's own rule holds elsewhere.
    this._dayPanelOrigin =
      this._todoSetup.kind === 'none' && this.effectiveView === 'month'
        ? null
        : { view: this.effectiveView, anchor, day };
    // A month's name, which a key pressed, is a stop of its own; the rest belongs to a day.
    if (this._yearDays && !(anchor instanceof HTMLButtonElement)) {
      (this._year.yearCell(day) ?? anchor).focus({ preventScroll: true });
    } else if (returnToAnchor || this._yearDays) {
      anchor.focus({ preventScroll: true });
    } else {
      this._month.monthFocusDay = FormatUtils.getLocalDateKey(day);
      (this._month.monthCellFor(day) ?? anchor).focus({ preventScroll: true });
    }
    this.requestUpdate();
    const language = this.effectiveLanguage;
    const origin = originOf(anchor);
    // A narrow month list's "+N more" spans the list, so the panel, and the popover of a row
    // pressed in it, open beside its words, as they do beside a wide day's.
    const at = origin && returnToAnchor ? { ...origin, rect: Feedback.wordsBox(anchor) } : origin;
    // Month's presentation, whichever layout it opened from.
    const config = () => this._panelConfig;
    const todosOf = () => (only ? undefined : this._todosOn(day, 1)?.[0]);
    // Once available, keep the live region for in-flight check-offs even if the last row leaves.
    let showTodoStatus = false;
    const params: DayPanel.DayPanelParams = {
      todoStatus: () => (showTodoStatus ||= this._todoAxis),
      source: {
        scrollRowsWithKeys: () => !this._eventsActivatable,
        rows: () => {
          const ring = this._searchRing;
          const eligibility = this._panelEligibility(config());
          const events = only ? only.events() : this._panelEvents(day, eligibility);
          const todos = todosOf();
          // Whatever the day holds, where the calendar's days take to-dos: its rows may stand on the
          // to-do axis, which the to-do stylesheet draws (`DayPanelSource.axis`).
          const root = this._todoDays ? this._dayPanel?.root() : null;
          if (root) this._todos?.attachStyles(root);
          this._syncPanelIdentityStyles();
          const emptied =
            events.length === 0 && !(todoLeaves(todos)?.count(todos) ?? 0)
              ? this._filterEmptied(day, eligibility)
              : undefined;
          if (emptied !== undefined) return emptied;
          if (this._yearDrawn && events.length === 0 && !todos) return this._yearDayEmpty(day);
          return MonthRender.renderMonthDayRows(
            ring && ring.page === this._pages.pageShown
              ? Search.ringRows(events, ring.target).rows
              : events,
            config(),
            this.effectiveLanguage,
            this.safeHass,
            this._eventsActivatable,
            this.weatherForecasts,
            undefined,
            false,
            todos,
          );
        },
        titleFit: () => {
          const rows = MonthDay.monthRowsConfig(config());
          return {
            cutLines: Helpers.titlesCutBesideTime(rows, 'month')
              ? Number(rows.title_max_lines) || 0
              : 0,
            capped: Helpers.titlesCapped(rows, 'month'),
            oneLine: Helpers.titlesOnOneLine(rows, 'month'),
          };
        },
        // Month's, as its rows are, whichever layout opened it (backlog item 553), so the panel
        // looks the same from Grid as from Month, and as the Day List does; on the to-do axis
        // with the event font size as a length, which the axis is scaled by.
        styles: () => {
          const resolved = config();
          const properties = {
            ...Styles.generateCustomPropertiesObject(resolved),
            ...Styles.darkStrengths(resolved, this._panelsDark()),
          };
          return this._todoAxis
            ? {
                ...properties,
                [DayLine.DAY_AXIS_EVENT_SIZE]: DayLine.eventSizeLength(config().event_font_size),
              }
            : properties;
        },
        title: () => only?.title ?? MonthRender.monthDayTitle(day, this.effectiveLanguage),
        secondary: () =>
          only ? null : MonthRender.monthDaySecondary(day, this.effectiveLanguage, this.config),
        language: () => this.effectiveLanguage,
        axis: () => this._todoAxis,
        dayLine: () => this._month.monthDayLine,
        head: () => {
          const todos = todosOf();
          return todoLeaves(todos)?.dated(todos) ?? nothing;
        },
        // The rows' tint, from the configuration they draw with: Month's, which reads month:
        // and the top level but never list: or column:.
        tinted: () => config().event_background_opacity > 0,
        titleColor: () => {
          const color = this.effectiveConfig.weekday_color;
          return color === Config.DEFAULT_CONFIG.weekday_color ? undefined : color;
        },
        attach: (panel) => {
          this._dayPanel = panel;
          return () => {
            if (this._dayPanel !== panel) return;
            const origin = this._dayPanelOrigin;
            this._dayPanel = null;
            this._dayPanelOrigin = null;
            const lost = origin && !origin.anchor.isConnected ? origin.day : undefined;
            this._todos?.panelClosed?.(this._todoHost, lost);
            if (!lost || this.effectiveView !== 'grid') return;
            // Once closing has put focus back, which finds no count to put it on.
            requestAnimationFrame(() => {
              if (this.ownerDocument.activeElement !== this.ownerDocument.body || !origin) return;
              if (this._overlapFocus.keepAfterPanel(origin.anchor, lost.getTime())) return;
              if (!this._todos) this._gridRoom.focusAfter(origin.anchor);
            });
          };
        },
        activate: (target, origin, gesture, stack) =>
          this._runAbove(stack, () =>
            gesture === 'hold'
              ? this._runEventHold(target, origin, day.getTime(), undefined, 'last')
              : this._activate({ event: target }, origin),
          ),
        stacks: (_target, gesture) => !EventActions.actionLeaves(this._eventPressAction(gesture)),
        holds: () => this._holdsEvents,
        holdsBeside: () => this._holdsEvents && this._eventTapRuns,
        dayButton: () => {
          const press = only ? 'card' : this._dayPresses.space;
          return press === 'add' || press === 'forward' ? this._dayRunButton(press) : undefined;
        },
        tapDay: (origin, stack) =>
          this._runAbove(stack, () =>
            this._runDayPress(this._dayPresses.space, undefined, origin, day.getTime()),
          ),
        openDay: () =>
          only || this._day.dayIsOpen || !this._day.hasRoomForDay
            ? undefined
            : {
                name: Localize.getTranslations(this.effectiveLanguage).openDay,
                run: (keyboard) => this._day.openDay(day, keyboard, anchor),
              },
        dayStacks: () => !EventActions.actionLeaves(this.config.day_tap_action),
      },
      title: only?.title ?? MonthRender.monthDayTitle(day, language),
      anchor: at && { ...at, rect: at.rect ?? anchor.getBoundingClientRect() },
      dark: this._panelsDark(),
      ...this._panelFeedback,
      language,
      focusRinged,
    };
    this._showDialog(DialogNames.DAY_PANEL_TAG, params, this._forgetsOrigin());
    Logger.debug(`Opened the day panel for ${FormatUtils.getLocalDateKey(day)}`);
  }

  /** Month's configuration, which a day's panel draws with whichever layout it opens from. */
  private get _panelConfig(): Types.Config {
    return this.effectiveView === 'month'
      ? this.effectiveConfig
      : this._pages.drawnConfig(this._pages.pageShown, 'month');
  }

  /**
   * The events a day's panel lists.
   *
   * @param day - The day, at local midnight
   * @param eligibility - What decides which (`_panelEligibility`)
   * @returns Its events, in order
   */
  private _panelEvents(
    day: Date,
    eligibility = this._panelEligibility(this._panelConfig),
  ): Types.CalendarEventData[] {
    return MonthDay.monthDayEvents(
      this._month.eventsOn(day) ??
        this._endless?.eventsOn(day) ??
        this._gridRun.eventsOn(day) ??
        this._drawnEvents,
      eligibility,
      day,
      this.effectiveLanguage,
      this.hass,
    );
  }

  /** What the calendars that failed are called. */
  private _failedNames(ids: ReadonlyArray<string>): string[] {
    return ids.map((id) => CalendarNames.failedCalendarName(id, this.config, this.hass));
  }

  /** What the list of a day says where a year holds nothing on it, or can't say so yet. */
  private _yearDayEmpty(day: Date): TemplateResult {
    const words = Localize.getTranslations(this.effectiveLanguage);
    const answers = this._year.yearDayAnswers(day);
    const text =
      !answers || answers.awaited
        ? words.loading
        : answers.none
          ? `${words.loadFailed} ${this._failedNames(answers.failed).join(', ')}`
          : answers.failed.length > 0
            ? words.noEventsLoaded
            : words.noEvents;
    return html`<div class="month-day-list-empty">
      ${TextDirection.inLanguageDirection(
        text,
        TextDirection.languageMark(this.effectiveLanguage, this.hass),
      )}
    </div>`;
  }

  /** What the Day Panel would list on each of a run of days, counted and in words. */
  private _countDays(
    events: ReadonlyArray<Types.CalendarEventData>,
    start: Date,
    days: number,
  ): { events: number; todos: number; name: string; says: string }[] {
    const { separator } = Localize.getTranslations(this.effectiveLanguage);
    const lists = MonthDay.monthDayLists(
      events,
      this._panelEligibility(this._panelConfig),
      start,
      days,
      this.effectiveLanguage,
      this.hass,
    );
    const todos = this._todosOn(start, days);
    return lists.map((listed, at) => {
      const held = todos?.[at];
      const leaves = todoLeaves(held);
      const { name, items } = leaves?.narrow(held, listed) ?? { name: '', items: [] };
      const events = listed.map((event) => ({
        ...LabelNames.heldBy(event, this.config, this.hass, separator),
        title: event.summary ?? '',
      }));
      return {
        events: listed.length,
        todos: leaves?.count(held) ?? 0,
        name,
        says: LabelNames.sayHeld([...events, ...items], separator),
      };
    });
  }

  /**
   * What decides which events a day's panel lists: Month's rules, whose rows it draws, and for the
   * day's banners and duplicates those of the Grid or the Summary it opens from, so its list and
   * what they counted agree. The whole date either way, its ended events included, whatever the view
   * leaves out.
   *
   * @param month - The configuration resolved for Month
   * @returns The configuration to list a day with
   */
  private _panelEligibility(month: Types.Config): Types.Config {
    const whole = { ...month, show_past_events: true };
    const grid = this.effectiveView === 'grid';
    if (!grid && ViewConfig.summaryLines(this.config) === undefined) return whole;
    const { multiday_banners, filter_duplicates } = this.effectiveConfig;
    return { ...whole, filter_duplicates, ...(grid && { multiday_banners }) };
  }

  /** How many of each day's events are over, by date. */
  private readonly _summaryEnded = new Map<string, number>();

  private _endedOn(timestamp: number): number {
    return this._summaryEnded.get(FormatUtils.getLocalDateKey(new Date(timestamp))) ?? 0;
  }

  /**
   * The days of Agenda's Summary, with those everything on is over, which List leaves out and a
   * Summary says "2 ended" on. The day's panel decides what is on each, and List's grouping what of
   * it is still on, so both agree with what a press opens and with what List draws.
   *
   * @returns The card's days, grouped for the view drawn
   */
  private _summaryGrouped(): Types.EventsByDay[] {
    const days = this.groupedEvents;
    // Days that scroll on are listed by themselves (`_summaryRunDays`).
    if (this._daysRun?.runs) return days;
    this._summaryEnded.clear();
    this._summaryRunOnce = null;
    if (this.effectiveView !== 'list' || ViewConfig.summaryLines(this.config) === undefined) {
      return days;
    }
    const config = this.effectiveConfig;
    // What a calendar's own limit or a skip leaves out is not over, so where there is one, only a
    // grouping without them says what is.
    const limited =
      Boolean(config.skip_first_events) ||
      config.entities.some(
        (entry) => typeof entry !== 'string' && entry.compact_events_to_show !== undefined,
      );
    const still = limited
      ? EventUtils.groupEventsByDay(
          this._shownEvents,
          { ...config, skip_first_events: undefined },
          true,
          this.effectiveLanguage,
          'list',
          this.hass,
        )
      : days;
    const { start, days: span } = this._pages.pageRange(this._pages.pageShown);
    const from = new Set([FormatUtils.getLocalDateKey(start)]);
    const over = this._summaryOver(still, this._shownEvents, start, span, from);
    // List draws nothing for a day a calendar's limit empties, and it is not a free one either.
    const kept = withEndedDays(days, over, config, this.effectiveLanguage, this.hass).filter(
      ({ events, timestamp }) => events.length > 0 || this._endedOn(timestamp) > 0,
    );
    return standOnce(
      kept,
      {
        until: FormatUtils.getLocalDateKey(Dates.addDays(start, span)),
        placeOf: this._summary.placeOf,
      },
      config,
      this.effectiveLanguage,
      this.hass,
    );
  }

  /**
   * Notes how many of each day's events are over, on the days a Summary says it on.
   *
   * @param still - The days as List groups what is still on
   * @param events - The events they were grouped from
   * @param start - The first day to look at
   * @param span - How many days
   * @param from - The days that list what began before them, as a List's first does
   * @returns The days everything on is over
   */
  private _summaryOver(
    still: Types.EventsByDay[],
    events: Types.CalendarEventData[],
    start: Date,
    span: number,
    from: ReadonlySet<string>,
  ): Date[] {
    const config = this.effectiveConfig;
    const on = eventCounts(still);
    const over: Date[] = [];
    const once = { key: '', days: [], at: 'first' } as const;
    MonthDay.monthDayLists(
      events.map((event) =>
        EventUtils.standsOnce(event, config) ? { ...event, _standsOnce: once } : event,
      ),
      this._panelEligibility(this._pages.drawnConfig(this._pages.pageShown, 'month')),
      start,
      span,
      this.effectiveLanguage,
      this.hass,
    ).forEach((listed, at) => {
      const date = Dates.addDays(start, at);
      const key = FormatUtils.getLocalDateKey(date);
      // What stands once is on its first day in view alone, though the panel has it on each.
      const all = listed.filter(
        (event) => !event._standsOnce || from.has(key) || EventUtils.beginsOn(event, key),
      ).length;
      const ended = Math.max(0, all - (on.get(key) ?? 0));
      this._summaryEnded.set(key, ended);
      if (all > 0 && ended === all) over.push(date);
    });
    return over;
  }

  /**
   * The days of a Summary that scrolls on, as `_summaryGrouped` has a page's: made anew only where
   * their events, the time or an event's place moved.
   *
   * @param days - The days known, as List groups them
   * @param first - The first of them
   * @param span - How many days they span
   * @returns The Summary's
   */
  private _summaryRunDays(
    days: Types.EventsByDay[],
    first: Date,
    span: number,
  ): Types.EventsByDay[] {
    const { eventsKnown, starts } = this._daysRun!;
    const { places, placeOf } = this._summary;
    const config = this.effectiveConfig;
    const of = [days, places, span, config, [...starts].join()];
    const was = this._summaryRunOnce;
    if (was && of.every((each, at) => each === was.of[at])) return was.days;
    this._summaryEnded.clear();
    // Only a day from where the card opens to today leaves out what is over.
    const home = this._pages.homeWindowStart(new Date());
    const from = home > first ? home : first;
    const today = Dates.getCalendarDayDiff(from, Dates.startOfDay(new Date())) + 1;
    const last = Math.min(today, Dates.getCalendarDayDiff(from, Dates.addDays(first, span)));
    const over = last > 0 ? this._summaryOver(days, eventsKnown, from, last, starts) : [];
    const summed = standOnce(
      withEndedDays(days, over, config, this.effectiveLanguage, this.hass),
      { until: FormatUtils.getLocalDateKey(Dates.addDays(first, span)), placeOf },
      config,
      this.effectiveLanguage,
      this.hass,
    );
    this._summary.keepPlaces(summed);
    this._summaryRunOnce = { of, days: summed };
    return summed;
  }

  private _summaryRunOnce: {
    readonly of: ReadonlyArray<unknown>;
    readonly days: Types.EventsByDay[];
  } | null = null;

  /**
   * What the days of Agenda's Summary count beyond their snippets, and what opens their panels.
   *
   * @param days - The days drawn
   * @returns The Summary's days, or undefined where a List is drawn
   */
  private _summaryDays(days: Types.EventsByDay[]): SummaryDays | undefined {
    const isSummary = days.length > 0 && ViewConfig.summaryLines(this.config) !== undefined;
    return isSummary ? this._summaryItems : undefined;
  }

  private get _summaryItems(): SummaryDays {
    const now = this._nowNextDrawn?.now;
    return {
      ...(now && { shownAbove: (event) => isOnNow(event, now) }),
      ended: ({ timestamp }) => this._endedOn(timestamp),
      more: (date, button) => this._openDayPanel(date, button, false, true),
    };
  }

  /** Now & Next as drawn: its focus, and how many events a low card has it name. */
  private readonly _lines = new NowNextController({
    focusedInCard: () => this._focusedInCard(),
    heightIsSet: () => this._day.heightIsSet,
    renderRoot: () => this.renderRoot,
    requestUpdate: () => this.requestUpdate(),
  });

  /** What Now & Next said as the card was last drawn (`_nowNext`). */
  private _nowNextDrawn: NowNextContent | null | undefined;

  /**
   * What Now & Next says above the days (backlog item 785): undefined on a card without it, and null
   * where the days on screen don't hold today, where no days are drawn and in Month and Year.
   *
   * Listed by the Day Panel's rules with the view's own options, so it says what the card draws: its
   * titles, its duplicates and the calendars shown. The days after today are asked only for a next
   * event today no longer has.
   */
  private _nowNext(): NowNextContent | null | undefined {
    if (this.config.now_next !== true) return undefined;
    const now = new Date();
    const opened = this._day.dayDrawn;
    if (
      this.effectiveView === 'month' ||
      this.effectiveView === 'year' ||
      this._showsTodos ||
      this.isInitialLoad ||
      !this.safeHass ||
      !this.config.entities.length ||
      this._calendarFilter.hidesEveryCalendar ||
      !(opened
        ? Zone.sameDay(opened, now)
        : Paging.rangeContains(this._pages.pageRange(this._pages.pageShown, now), now))
    ) {
      return null;
    }
    const events = this._shownEvents;
    const today = Dates.startOfDay(now);
    const list = (start: Date, days: number): Types.CalendarEventData[][] =>
      MonthDay.monthDayLists(
        events,
        this.effectiveConfig,
        start,
        days,
        this.effectiveLanguage,
        this.hass,
      );
    const later = (): Types.CalendarEventData[][] => {
      const last = events.reduce(
        (latest, { start: { dateTime } }) =>
          Math.max(latest, dateTime ? Zone.parse(dateTime).getTime() : 0),
        0,
      );
      return list(Dates.addDays(today, 1), Dates.getCalendarDayDiff(today, new Date(last)));
    };
    const filtered = this._addEventHiddenIds;
    return {
      ...nowAndNext(list(today, 1)[0], later, now),
      now,
      failed: this._shownFailures
        .filter((id) => !filtered.has(id))
        .map((id) => CalendarNames.failedCalendarName(id, this.config, this.hass)),
    };
  }

  /**
   * Opens a block's peek (backlog items 559, 602): the Day Panel fed a sidebar list's or section's
   * to-dos, or Overdue's from the calendar's overdue entry, which `todos.js` draws in the panel's
   * root. A sidebar block's opens past the sidebar's edge, on its "+N more" line, so the block it
   * peeks into stays in view; an entry's opens beside the entry. It belongs to its opener, closing
   * as a day's panel does with its own; focus comes back to it. Its rows are to-dos, which answer
   * presses themselves, so it runs nothing on an event, and its title, where the To-dos view is
   * reachable, opens the block there once it has gone.
   *
   * The overdue entry in an open Day Panel's own head turns that panel's body to the peek instead,
   * a page over the day with a button back to it named by the day (`DayPanelHandle.open`): the
   * peek and the panel are one dialog, so a second could only replace the first.
   *
   * @param peek - The block, read live
   * @param anchor - Its "+N more", or the overdue entry
   */
  private _openTodoPeek(peek: TodoPeek, anchor: HTMLElement): void {
    if (this._isBeingEdited) return;
    const panel = this._dayPanel;
    const root = panel?.root();
    if (panel && root && anchor.getRootNode() === root) {
      const day = this._dayPanelOrigin?.day;
      panel.open(
        this._peekSource(peek, () => () => peek.closed()),
        {
          label: day ? MonthRender.monthDayBackTitle(day, this.effectiveLanguage) : '',
          refocus: () =>
            root.querySelector<HTMLElement>('.day-panel-head [aria-haspopup="dialog"]'),
        },
      );
      return;
    }
    this._dayPanel?.close();
    this._dayPanelOrigin = { view: this.effectiveView, anchor };
    anchor.focus({ preventScroll: true });
    const line = anchor.getBoundingClientRect();
    const aside = anchor.closest('.todo-sidebar')?.getBoundingClientRect();
    const origin = originOf(anchor);
    const params: DayPanel.DayPanelParams = {
      todoStatus: () => true,
      source: this._peekSource(peek, (opened) => {
        this._dayPanel = opened;
        return () => {
          if (this._dayPanel !== opened) return;
          this._dayPanel = null;
          this._dayPanelOrigin = null;
          peek.closed();
        };
      }),
      title: peek.title(),
      anchor: origin && {
        ...origin,
        rect: aside ? new DOMRect(aside.left, line.top, aside.width, line.height) : line,
      },
      dark: this._panelsDark(),
      ...this._panelFeedback,
      language: this.effectiveLanguage,
    };
    const forget = this._forgetsOrigin();
    this._showDialog(DialogNames.DAY_PANEL_TAG, params, () => {
      forget();
      peek.closed();
    });
  }

  /**
   * What the Day Panel draws of a block's peek (`_openTodoPeek`).
   *
   * @param peek - The block, read live
   * @param attach - What the panel calls as it opens the peek, and what that returns, as it closes
   * @returns The source
   */
  private _peekSource(
    peek: TodoPeek,
    attach: DayPanel.DayPanelSource['attach'],
  ): DayPanel.DayPanelSource {
    const route = peek.route;
    return {
      rows: () => {
        const root = this._dayPanel?.root();
        if (root) this._todos?.attachStyles(root);
        this._syncPanelIdentityStyles();
        return peek.rows() as TemplateResult;
      },
      titleFit: () => ({ cutLines: 0, capped: false, oneLine: false }),
      styles: () => {
        const ring = peek.ring();
        return {
          ...this._customProperties(),
          ...this._todoSurfaceType(),
          ...(ring && { '--calendar-card-todo-ring': ring }),
        };
      },
      title: () => peek.title(),
      language: () => this.effectiveLanguage,
      head: () => peek.head(),
      titleColor: () => peek.titleColor(),
      attach,
      activate: () => undefined,
      ...(route && { dayButton: () => ({}), tapDay: () => route() }),
    };
  }

  /**
   * Whether this update's `hass` moved the window home opens with, the configuration unchanged.
   *
   * `first_day_of_week: system` follows the profile: its first weekday, or its language when that
   * is left at the language's default. Under a week-relative `start_date` a profile change therefore
   * moves home, which the card draws at once, and moves home's query identity and cache key, which
   * both follow the resolved weekday, while nothing asked for the new window: the card drew it with
   * the old window's events, without any on the day it gained, until its next refresh. Where month
   * is reachable the same holds for any `start_date`, since a month's weeks begin on the first
   * weekday. A page is not asked for again; home loads when the card goes back to it.
   *
   * @param changedProps - Properties changed in this update
   * @returns True when home now starts on another day of the week
   */
  private _homeWeekMoved(changedProps: PropertyValues): boolean {
    const startDate = this.config?.start_date;
    if (this._pages.pageRequested !== null) return false;
    // A month's weeks start on the first weekday whatever `start_date` is.
    const weekMovesHome =
      ViewConfig.reachesMonth(this.config) ||
      (typeof startDate === 'string' && StartDate.isWeekRelative(startDate));
    return weekMovesHome && this._firstWeekdayMoved(changedProps);
  }

  /**
   * Whether this update's `hass` resolves the first day of the week to another weekday.
   *
   * @param changedProps - Properties changed in this update
   * @returns True when the week now starts on another day
   */
  private _firstWeekdayMoved(changedProps: PropertyValues): boolean {
    const previous = changedProps.get('hass') as Types.Hass | undefined;
    if (!previous || !this.hass) return false;
    const setting = this.config.first_day_of_week;
    return (
      FormatUtils.getFirstDayOfWeek(setting, previous.locale) !==
      FormatUtils.getFirstDayOfWeek(setting, this.hass.locale)
    );
  }

  /**
   * Records a new width and re-renders if it changes the layout.
   *
   * @param cardPx - The card's measured content width in CSS pixels
   * @param switchingView - The switch will open its carried date after this fit
   */
  private _handleWidthMeasured(
    cardPx: number,
    switchingView = false,
    settled = !this._widthUnsettled,
  ): void {
    // A width read before the dashboard settled earns no hysteresis: the next is fitted as the first.
    const measured = this._widthUnsettled ? null : this._measuredWidthPx;
    this._widthUnsettled = !settled;
    // Beside a docked sidebar the layout fits the calendar column's width, which the dock is
    // decided from first, by the fit this draws with (spec §6.2); the card's own width everywhere
    // else, a card without lists always.
    const before = this._cardWidthPx;
    const wasBeside = before !== null && (this._measuredWidthPx ?? before) < before;
    this._cardWidthPx = cardPx;
    if (settled && this._modes.decideStart(cardPx)) this.requestUpdate();
    // The to-do surfaces read the width themselves (the rail, `◧`'s room, the floor), so a card
    // with lists draws again when it moves, whether or not the layout does.
    if (before !== cardPx && this._todoSetup.kind !== 'none') {
      this.requestUpdate();
    }
    // Which decides whether Grid's several days keep their lanes, and so what a sidebar leaves them.
    this._modes.settleShown();
    const docked = this._syncDock(cardPx);
    const widthPx = this._layoutWidth(cardPx);
    // A month's form follows the calendar column's width whenever it moves, not only when the dock
    // moves here: `◧`, a layout switch and Reset decide the dock before this runs
    // (`_reconcileDock`), and a card whose height stays put measures nothing more to catch up. The
    // toolbar is planned at the card's width, which the dock never moves, and its heading row reads
    // the calendar body's from it (`_monthFormShort`).
    this._syncToolbarLabels(cardPx);
    if (this._month.syncMonthForm(widthPx, cardPx) || docked) this.requestUpdate();
    this._modes.settleShown();
    // A layout this device picked, or remembers picking, is fitted by the pick rule until a
    // measurement has confirmed it, as `SwitcherController.chooseLayout` fitted it; the cold entry rule is the
    // configured view's alone. Otherwise the first measurement undoes a pick the switcher
    // granted: a reload at the width it was made at, or a press before the width settled.
    const drawn = this._fitDrawn;
    const isBeside = widthPx < cardPx;
    const { card, beside } = this._fits;
    const cardBefore = card ?? drawn;
    const next = this._fitAt(
      widthPx,
      measured,
      !isBeside ? cardBefore : wasBeside ? drawn : (beside ?? drawn),
    );
    const fits = isBeside
      ? { card: this._fitAt(cardPx, measured, cardBefore, this._cardFitConfig), beside: next }
      : { card: next, beside: wasBeside ? drawn : beside };
    // Two things on screen depend on the width without being the dashboard's layout: the day
    // columns the configured view is fitted to while it is being edited, and whether a grid
    // holding its days is crammed, which decides whether its days scroll sideways at
    // `min_day_width` (`_scroll.daysScroll`, backlog item 663) and so whether it swipes, with or without
    // the date navigation. A list's lanes too, which fit the width side by side, scrolling, or
    // not at all, and how wide a grid's day is whose lanes scroll (backlog item 773).
    const shownBefore = this._shownColumnCount;
    const swipeBefore = this._swipe.swipeAvailable;
    const daysScrollBefore = this._scroll.daysScrollPx;
    const dayLanesBefore = this._day.dayLanes;
    const lanesBefore = this._lanes.listLaneMode;

    const previousWidth = this._measuredWidthPx;
    this._measuredWidthPx = widthPx;
    if (this._previewCanSwitch && this._previewFit) {
      const layout = this._previewLayout;
      const fit =
        previousWidth === null
          ? ViewConfig.resolveColumnFitIfPicked(layout, this._fitConfig, widthPx)
          : ViewConfig.resolveColumnFitOnMeasurement(
              layout,
              this._fitConfig,
              previousWidth,
              widthPx,
              this._previewFit,
            );
      if (!ViewConfig.sameFit(fit, this._previewFit)) {
        this._previewFit = fit;
        this.requestUpdate();
      }
    }

    if (ViewConfig.sameFit(next, drawn)) {
      this._fits = fits;
      // The width picks Day Cards' line, and a list drawn as before would not ask again.
      this._dayCards.judge();
      const lanesNow = this._lanes.listLaneMode;
      if (
        this._shownColumnCount !== shownBefore ||
        this._swipe.swipeAvailable !== swipeBefore ||
        this._scroll.daysScrollPx !== daysScrollBefore ||
        this._day.dayLanes !== dayLanesBefore ||
        lanesNow !== lanesBefore
      ) {
        this.requestUpdate();
      } else if (lanesNow !== null && this._lanes.listLaneModeDrawn === null) {
        // The first width to confirm the lanes as drawn renders nothing, so the update that
        // records what they were drawn as (`updated`) never comes: it is recorded here.
        this._lanes.listLaneModeDrawn = lanesNow;
      }
      return;
    }

    Logger.debug(
      `Layout changed from ${this._effectiveView}/${this._columnCount} to ` +
        `${next.view}/${next.columns} at ${Math.round(widthPx)}px`,
    );

    if (!switchingView) this._pages.clearExpiredHeadingAnchor();
    if (switchingView) this._takeFit(next, fits);
    else
      this._redrawFit(
        next,
        fits,
        isBeside === wasBeside ? undefined : isBeside ? 'opened' : 'closed',
      );
    this.requestUpdate();
  }

  /**
   * Keeps a switch's carried day, or recognizes a page that now matches the resized home. A page
   * of the weekly windows is cut again around the day it holds (`PagesController.openAgain`), so its
   * pages stay those the arrows walk at the new width.
   */
  private _refitPage(): void {
    const heading = this._month.headingSelection;
    if (this._pages.pageRequested === null) {
      if (this._pages.carriedDay !== null)
        this._pages.openOnDate(Paging.pageStart(this._pages.carriedDay));
    } else if (this._pages.turnsByWeek) {
      this._pages.openAgain();
    } else if (
      this._layoutView !== 'month' &&
      this._pages.pageRequested === Paging.pageKey(this._pages.homePageRange().start)
    ) {
      this._pages.openOnDate(Paging.pageStart(this._pages.pageRequested));
    }
    if (heading && heading !== this._month.headingSelection) {
      this._month.headingSelection = { ...heading, page: this._pages.pageRequested };
    }
  }

  /** Resolve language before rendering so the current update uses the new strings. */
  /**
   * Lets go of the pictures Home Assistant no longer gives the people this card's profiles and
   * labels name: a new picture, at a new address, or none (`rendering/picture.ts` ›
   * `settlePictures`, backlog item 850). It reads only those people, whose pictures the card draws
   * anyway, and only those whose state Home Assistant holds: a card handed none yet knows nothing
   * of their pictures.
   */
  private _settlePictures(): void {
    const named: string[] = [];
    for (const profile of this.config?._profiles?.profiles ?? []) {
      const person = avatarPerson(profile);
      if (person !== undefined) named.push(person);
    }
    // A calendar's or a list's label written as a person draws that person's picture, and so
    // does a calendar rule's.
    const labels = [
      ...(this.config?.entities ?? []).flatMap((entry) => EventUtils.labelsOf(entry)),
      ...(this.config?.todo_lists ?? []).flatMap((entry) =>
        typeof entry === 'string' ? [] : Helpers.labelParts(entry.label),
      ),
    ];
    for (const part of labels) {
      if (PersonPictures.isPersonEntityId(part)) named.push(part);
    }
    // A card whose profiles name nobody reads nothing of Home Assistant here.
    if (named.length === 0) return;
    const states = this.hass?.states;
    if (!states) return;
    const people = named.filter((person) => states[person] !== undefined);
    if (people.length === 0) return;
    settlePictures(people, (person) => PersonPictures.personPicture(person, this.hass));
  }

  protected willUpdate(changedProps: PropertyValues): void {
    this._countDraw();
    this._boxRead = null;
    if (this._futureConfig) {
      this._adoptLanguage();
      return;
    }
    if (changedProps.has('layout') || !this._placeTold) this._tellScreenChrome();
    this._readSourcelessChoices();
    this._idleReturn.returnOnReload(this.hasUpdated);
    // Editing ended, which a card just made was never told.
    if ((changedProps.get('editMode') || changedProps.get('preview')) && !this._isBeingEdited) {
      this._idleReturn.somebodyThere();
    }
    if (this._isBeingEdited) {
      this._day.dropDay();
      this._visit.dropMonth();
    }
    this._day.settleDay();
    if (changedProps.has('hass') || changedProps.has('config')) this._settlePictures();
    if (this._previewSwitching && !this._previewCanSwitch) {
      // Home Assistant can change the flags without replacing the element.
      Menu.closeMenus(this.renderRoot, 'layout');
      this.setLayoutPreviewSwitching(false);
    }
    // The editor's preview draws the author's modes; the dashboard's come back as editing ends.
    if (
      (changedProps.has('editMode') || changedProps.has('preview')) &&
      this._modes.settleShown() &&
      this.hasUpdated
    ) {
      const fit = ViewConfig.resolveColumnFitIfPicked(
        this.requestedView,
        this._fitConfig,
        this._measuredWidthPx,
      );
      this._takeFit(fit);
    }
    // First, so the menus, the legend and everything drawn below read this update's answer.
    const focusedTodos = this._showsTodos
      ? this._focusedInCard()?.closest('.todo-view-surface')
      : null;
    this._refreshVisibility();
    this._returnFocusFromTodos = !!focusedTodos && !this._showsTodos;
    // Who this viewer sees decides how many lanes there are: two of them stay, and several days have
    // room for them or not.
    if (this._modes.settleShown() && this.hasUpdated) {
      this._takeFit(
        ViewConfig.resolveColumnFitIfPicked(
          this.requestedView,
          this._fitConfig,
          this._measuredWidthPx,
        ),
      );
    }
    this._syncGridLanes();

    // A modal menu outliving its button would leave the page inert, so it closes before a
    // render that takes the button away: the legend unfolding or going, every control of the
    // start group coming back into the row, or editing starting.
    if (
      Menu.hasOpenMenu(this.renderRoot, 'legend') &&
      !this._calendarFilter.legendMenuMayStayOpen()
    ) {
      Menu.closeMenus(this.renderRoot, 'legend');
    }
    if (Menu.hasOpenMenu(this.renderRoot, 'overflow') && !this._startMenuMayStayOpen()) {
      Menu.closeMenus(this.renderRoot, 'overflow');
    }
    if (Menu.hasOpenMenu(this.renderRoot, 'layout') && !this._switcher.layoutMenuMayStayOpen()) {
      Menu.closeMenus(this.renderRoot, 'layout');
    }
    if (
      Menu.hasOpenMenu(this.renderRoot, 'mode') &&
      (this.hidden || this._showsTodos || this._modes.modeMenu()?.inert !== false)
    ) {
      Menu.closeMenus(this.renderRoot, 'mode');
    }
    // The search panel, likewise, before the card is edited or hidden, or loses its magnifier.
    if (this._search?.isOpen && (this._isBeingEdited || this.hidden || !this._searchButton())) {
      this._search.close();
    }
    // A configuration change can move the month's form at the width it already has.
    this._month.syncMonthForm();
    // The day panel belongs to the "+N more" it opened from, a wide day's or a narrow list's,
    // and goes with the form that drew it; a sidebar block's peek, which lists no day, belongs to
    // its "+N more" alone, whatever form the month is in.
    const origin = this._dayPanelOrigin;
    if (
      this._dayPanel &&
      (this._isBeingEdited ||
        this.hidden ||
        (origin
          ? origin.view !== this.effectiveView ||
            this._showsTodos ||
            !origin.anchor.isConnected ||
            (origin.view === 'month' &&
              origin.day !== undefined &&
              this._month.monthNarrow !== this._dayPanelNarrow)
          : this.effectiveView !== 'month' || this._month.monthNarrow !== this._dayPanelNarrow))
    ) {
      this._dayPanel.close();
    }
    this._focusBeforeFold = this._focusedStartControl();
    if (this._focusedMenuButton()) this._menuFocusBefore = this._startMenuDrawn;
    else if (!this._menuFocusCarried) this._menuFocusBefore = null;
    this._menuFocusCarried = false;
    this._calendarFilter.noteLegendFocus();
    this._retryHeldFocus = this._focusedInCard()?.matches('.fetch-error-retry') === true;
    this._dockFocusBefore = this._todoSetup.kind === 'none' ? null : this._focusedDockPart();
    this._switcher.switcherFocusBefore = this._switcher.focusedSwitcherForm();
    const focused = this._focusedInCard();
    this._wayBackFocused = focused?.matches('.day-way-back')
      ? 'back'
      : focused?.matches('.mode-button') && !focused.closest('.mode-measure')
        ? 'mode'
        : undefined;
    this._tapFocusBefore = this._focusedTapTarget();
    this._scroll.beforeDraw();
    this._lines.beforeDraw();
    this._reading.beforeDraw(`${this._showsTodos} ${this._drawsSidebar}`);
    this._gridRoom.beforeDraw();
    this._month.beforeDraw();
    this._overlapFocus.beforeDraw();
    const listPart = this._month.focusedMonthListPart();
    this._month.monthListFocus = listPart
      ? { part: listPart, day: this._month.monthListDrawn?.day ?? null }
      : null;

    const drawnIn = this._language;
    if (
      this._languagePending ||
      changedProps.has('hass') ||
      (changedProps.has('config') && changedProps.get('config')?.language !== this.config.language)
    ) {
      this._adoptLanguage();
    }
    const before = changedProps.get('hass') as Types.Hass | undefined;
    if (before && before.themes !== this.hass?.themes) this._calendarFilter.forgetForms();
    this._year.syncYear();
    // Also when a language is taken on an update of its own, once its file is in.
    if (changedProps.has('hass') || changedProps.has('config') || this._language !== drawnIn) {
      this._loadIntlLocaleData();
    }
  }

  private get _languageOption(): string | undefined {
    return this._futureConfig ? this._futureConfig.language : this.config.language;
  }

  /**
   * The language the configuration and Home Assistant name, resolved once per `hass` and
   * `language:`, so asking for it early reads Home Assistant no more often than drawing did.
   *
   * @returns An effective language code
   */
  private _wantedLanguage(): string {
    const wanted = this._wanted;
    const option = this._languageOption;
    if (wanted && wanted.hass === this.hass && wanted.option === option) {
      return wanted.language;
    }
    const language = Localize.getEffectiveLanguage(option, this.hass?.locale);
    this._wanted = { hass: this.hass, option, language };
    return language;
  }

  /**
   * Takes the language the configuration and Home Assistant name, once the card holds it. A card
   * already drawn keeps drawing in its last language while the next one's file loads, and draws
   * once more when it is in, so a language changed in Home Assistant's profile or in `language:`
   * never shows English first. The first draw takes it at once: it waited for the file already.
   */
  private _adoptLanguage(): void {
    const next = this._wantedLanguage();
    this._languagePending = false;
    if (next === this._language) return;
    if (!this.hasUpdated || !this._language || CardLanguageFiles.cardLanguageReady(next)) {
      this._language = next;
      // A first draw the hold could no longer keep waiting still gets its language once it lands.
      this._askLanguage();
      return;
    }
    this._languagePending = true;
    this._askLanguage();
  }

  /**
   * Teach Home Assistant's `Intl` polyfill the card's language where it has installed one that
   * lacks it, and draw again, an open search panel included, as each service has it
   * (`intl-locale-data.ts`). Asked once per language; without the polyfill it does nothing.
   *
   * Where a view shows durations (`show_duration`), number and list formats are asked for too,
   * since those write them (`formatEventDuration`). Only then, so a card without durations
   * fetches what it always did.
   */
  private _loadIntlLocaleData(): void {
    const language = this._language;
    // Time left writes its duration with the same words as `show_duration`.
    const durations =
      ViewConfig.VIEWS.some(
        (view) => ViewConfig.resolveEffectiveConfig(this.config, view).show_duration,
      ) || Presentation.drawsTimeLeftAnywhere(this.config);
    const asked = durations ? `${language}:durations` : language;
    if (asked === this._intlLanguage) return;
    this._intlLanguage = asked;
    const services: IntlServiceName[] = ['DateTimeFormat', 'RelativeTimeFormat'];
    if (durations) services.push('NumberFormat', 'ListFormat');
    void loadIntlLocaleData(language, services, () => {
      this.requestUpdate();
      this._search?.wordsChanged();
    });
  }

  /** The card's answers to the pointer (`hover_highlight`, `press_animation`). */
  private get _pointerFeedback(): PointerFeedback.PointerFeedback {
    return PointerFeedback.pointerFeedback(this.config ?? {});
  }

  /**
   * The card's answers as a panel it opens takes them, only where one is off: a card with both
   * hands its panels what it always did, and a panel without them draws both.
   */
  private get _panelFeedback(): { feedback?: PointerFeedback.PointerFeedback } {
    const feedback = this._pointerFeedback;
    return feedback === PointerFeedback.FULL_FEEDBACK ? {} : { feedback };
  }

  /**
   * Draws the card's stylesheets with its answers to the pointer, every sheet its root holds by
   * now: its own, and the to-do seams' and `todos.js`'s once a card with lists takes them. A card
   * with both answers on, as every card is unless told otherwise, holds its sheets as written and
   * is not touched.
   */
  private _drawPointerFeedback(): void {
    if (!this.shadowRoot) return;
    const feedback = this._pointerFeedback;
    if (feedback !== PointerFeedback.FULL_FEEDBACK) {
      PointerFeedback.noteSources([Styles.cardStyles, todoSeamStyles]);
    }
    PointerFeedback.applyPointerFeedback(this.shadowRoot, feedback);
  }

  updated(changedProps: PropertyValues) {
    this._far.draws();
    TextDirection.markCardLanguage(this, this.effectiveLanguage);
    if (this._futureConfig) return;
    this._syncStartWatch();
    // Before the pointer's answers, which rewrite every sheet the root has adopted.
    this._syncIdentitySheet();
    this._drawWeek();
    this._drawPointerFeedback();
    // Replaced, the element that captured the pointer hears nothing more of it.
    if (this._pointerCaptureTarget?.isConnected === false) this._dropPress();
    this._edits.syncNewShown();
    if (this._swipe.syncBodyArrival()) this._swipe.formFade = false;
    if (!this.isLoading && !this.isInitialLoad) {
      this._reportIfAsked();
      // What a press opens comes in a file of its own, fetched once the card has drawn its events.
      if (!this._isBeingEdited) DialogsLoader.fetchWhenIdle(import.meta.url);
    }
    this._keepTapFocus();
    this._scroll.afterDraw();
    this._sayHoldKeys();
    this._lines.afterDraw();
    this._lines.fit(this._nowNextDrawn);
    this._fitMonthLineLabels();
    // A detached card's queued update syncs no session: `todos.js` makes none for it (`onPage`).
    if (this._todoSetup.kind !== 'none' && this._todos) {
      if (changedProps.has('hass') || changedProps.has('config')) {
        this._todos.sync?.(this._todoHost);
      }
      this._todos.filtered?.(this._todoHost);
      this._sidebarResize?.updated();
      for (const surface of this._todoSurfaces.values()) surface.updated?.();
      // A sidebar no longer drawn lets go of its observers, timers and hold (spec §6.6).
      const sidebar = this._todoSurfaces.get('sidebar');
      if (sidebar && !this._drawsSidebar) {
        // Going from under focus, or for a mode picked, it says so; a press on ◧ is said by ◧.
        const said = this._dockFocusBefore === 'sidebar' && !this._showsTodos;
        sidebar.dispose(said || this._listsGaveWay);
        this._todoSurfaces.delete('sidebar');
      }
    }
    if (this._listsGaveWay) this._handFocusToMode();
    // Said now or never: a sidebar whose file never came had nobody to say it.
    this._listsGaveWay = false;
    this._handFocusFromDock();
    if (this._returnFocusFromTodos && this._focusedInCard() === null) {
      const target =
        this.renderRoot.querySelector<HTMLElement>(
          ':is(.view-switcher-segment, .view-switcher-pill)[aria-pressed="true"]',
        ) ??
        this.renderRoot.querySelector<HTMLElement>('.view-switcher-pill') ??
        this.renderRoot.querySelector<HTMLElement>('ha-card');
      target?.focus({ preventScroll: true });
    }
    // Before todos.js is here too, so a to-do-only card's floor holds from its first paint.
    this._measureTodoChrome();
    // While the To-dos view shows, nothing of the calendar body is laid out to measure: its fits
    // wait, and the card fits its width once on the way back (spec §8.2, §8.5).
    const calendarShown = !this._showsTodos;
    if (this._visibilityChanged) {
      this._search?.visibilityChanged();
      for (const check of [...this._openEvents]) check();
    }
    // A lane a condition now hides or shows changes how wide a day must be, without the card
    // changing width: the same measurement is fitted again, inside its hysteresis band. The
    // card's own, which beside a docked sidebar is wider than the layout's.
    if (
      this._visibilityChanged &&
      this._cardWidthPx !== null &&
      ViewConfig.asksForLanes(this.config)
    ) {
      this._handleWidthMeasured(this._cardWidthPx);
    }

    // Editing shows the card as configured: a page the date navigation reached gives way to
    // home, and so do weeks scrolled to whose events are still to come, which are no page yet.
    // The controls do nothing until editing ends.
    if ((changedProps.has('editMode') || changedProps.has('preview')) && this._isBeingEdited) {
      if (this._pages.pageRequested !== null) {
        this._pages.requestPage(null);
        this._pages.loadPage();
      } else if (this._month.weeksAway) this._month.weeksToPage();
    }
    // Editing draws the configured layout and ending it the dashboard's, each docked by its own
    // fit (`_syncDock`), so the dock is decided again where it was last decided for the other.
    if (
      this._todoSetup.kind !== 'none' &&
      this._dockDecidedEditing !== null &&
      this._dockDecidedEditing !== this._isBeingEdited
    ) {
      this._reconcileDock();
    }
    if ((changedProps.has('editMode') || changedProps.has('preview')) && this._isBeingEdited) {
      this._leaveDashboard();
      this._swipe.bodyArrival = undefined;
      this._swipe.stopMotion();
      this._relay.stop();
      this._pages.carriedDay = null;
      if (this._month.headingSelection || this._month.monthSelection || this._month.monthFocusDay) {
        this._month.headingSelection = null;
        this._month.monthSelection = null;
        this._month.monthFocusDay = null;
        this.requestUpdate();
      }
    }
    if (
      (changedProps.has('editMode') || changedProps.has('preview')) &&
      !this._isBeingEdited &&
      this._carryPendingChoice()
    ) {
      this._reconcileDock();
      this.requestUpdate();
    }
    if (
      (changedProps.has('editMode') || changedProps.has('preview')) &&
      !this._isBeingEdited &&
      this._choosing !== null
    ) {
      if (this._syncSidebarWidthChoice(this._choosing)) {
        this._reconcileDock();
        this.requestUpdate();
      }
    }

    // The zone every card on the page shares moved: everything worked out in the old one goes.
    if (this._zoneRevision !== Zone.currentRevision()) {
      this._zoneRevision = Zone.currentRevision();
      this._zoneMoved();
    }

    // Reconciled after every update rather than acquired once: the view can change after
    // connection — a width fallback or an edit to `view` both flip it — so a timer taken
    // in `connectedCallback` would either never start or never stop.
    this._grid.leaveBand();
    this._grid.syncNowLineTimer();
    this._syncMidnightTimer();
    this._nextDay.watchNextDay();
    this._syncReplacedRefresh();
    this._syncNowBoundaryTimer();
    this._syncClockTimer();
    this._syncVisibilityWatch();
    this._gridRun.sync();
    this._scroll.syncDaysScrollStart();
    this._syncTextZoom();
    // A draw asked for before the card left the page is still finished after, and holds nothing anew.
    const daysStand = calendarShown && this.isConnected;
    const daysRunOn = daysStand && this._daysRun?.runs === true;
    if (!daysRunOn) this._daysRun?.rest();
    this._daysRun?.watchScreen(calendarShown);
    if (daysStand && !this._daysHidden) this._listColumns?.sync();
    else this._listColumns?.rest();
    this._swipe.syncSwipeArrival();
    this._swipe.syncFormFade();
    // The same gate as the disclosure pass: a hass refresh that changed nothing this card
    // draws re-measures neither, and neither does a clock repaint. A resize reaches
    // the cascade through the width observer.
    // What Grid draws of the to-dos moved: asked every update, so a move is told once.
    const todosMoved = this._todoDays && this._todos?.gridMoved?.(this._todoHost) === true;
    const onlyAdds =
      this._gridRun.onlyAdds && !changedProps.has('hass') && !changedProps.has('config');
    const gridChanged = !onlyAdds && (this._grid.gridDisclosureChanged(changedProps) || todosMoved);
    // Read before the passes below run: each can request another update from in here, and
    // that request belongs to the next update, not to this one.
    this._bareUpdateRequestsSeen = this._bareUpdateRequests;
    if (calendarShown && this.effectiveView === 'grid') this._sizeHours();
    if (this._gridRoom.addsRest || onlyAdds) this._grid.syncGridDisclosureSafety(true, true);
    else this._grid.syncGridDisclosureSafety(gridChanged);
    this._scroll.syncHeadPin();
    if (this._yearDrawn) this._year.yearDrawn();
    this._visit.monthUpdated();
    if (calendarShown && !this._listColumns?.unsettled) this._day.dayUpdated();
    this._gridRoom.keepMoreFocus();
    this._overlapFocus.keep();
    this._syncFontProbe();
    if (!calendarShown || this.effectiveView !== 'grid') this._gridRoom.release();
    else this._gridRoom.watchPhone();
    if (calendarShown && this.effectiveView === 'grid' && !this._day.dayIsOpen) {
      this._gridRoom.fitBand();
      if (this._gridRun.movesHours) this._scroll.pinNow();
      this._gridRoom.placeHours();
    }
    if (calendarShown && this.effectiveView === 'grid') {
      this._gridPast.measure();
      this._gridRun.moveHours();
      // What nobody sees yet waits for a view on its way: each draw of it would be one more in the way.
      this._whenSettled(() => this._drawUnseen());
      this._lanes.settleNotes();
    } else this._gridPast.release();
    if (calendarShown && this.effectiveView === 'column') {
      this._whenSettled(() => this._drawUnseen());
    }
    // What the list's lanes were drawn as, which the next fit holds against. Not before the card
    // is measured: lanes drawn side by side for want of a width are no history to hold to.
    this._lanes.listLaneModeDrawn =
      this._measuredWidthPx !== null && this._measuredWidthPx > 0 ? this._lanes.listLaneMode : null;
    this._lanes.measureListDateColumn();
    this._lanes.syncLaneScroll();
    this._scroll.syncAreaScrollStop();
    if (gridChanged && calendarShown) {
      this._grid.syncScales();
    }
    this._refuseStale();
    if (calendarShown) {
      this._month.noteMonthForm();
      this._month.syncMonthRoom();
      this._month.syncWeeksOverflow();
      if (!this._listColumns?.unsettled) this._reading.give();
      if (this._hourLeft !== null) this._gridRoom.standAt(this._hourLeft);
      this._hourLeft = null;
      if (this._listColumns?.beside || daysRunOn) this._steps.forget();
      else this._steps.sync();
      // Before the height is judged, which opens Day Cards on the day in view.
      this._scrollToStart();
      this._dayCards.judge();
      this._month.syncMonthCapacity();
    }
    this._month.watchMonthProbes();
    // Where a to-do left the day a narrow month's list still lists, focus goes down its chain
    // first (spec §13.3); the list's own place for it is what is left after.
    const listFocusTaken = this._month.monthListFocusTaken();
    const todosPlaceListFocus = listFocusTaken?.sameDay === true && this._todoDays;
    if (listFocusTaken && !todosPlaceListFocus) this._month.keepMonthListFocus();
    this._month.keepMonthFormFocus();
    if (calendarShown) {
      this._month.syncWeekdays();
      this._month.syncMonthListFit();
    }
    this._month.syncMonthDays();
    this._month.syncTurn(this.isUpdatePending);
    this._followGridDate();
    const bring = this._itemToBring;
    this._itemToBring = null;
    if (bring) this._month.bringItem(bring.item, bring.under);
    this._summary.sync();
    if (daysRunOn) this._daysRun?.sync();
    // An open day panel draws its rows from what this update drew from: the events, the
    // configuration and the time; on a card with lists it goes with the anchor this update took
    // away, such as a "+N more" its day no longer needs (spec §4.7).
    if (this._dayPanelOrigin?.anchor.isConnected === false) this._dayPanel?.close();
    if (this._datePicker && !this._datePicker.current()) this._datePicker.close();
    this._dayPanel?.changed();
    // Focus a to-do route moved, or a to-do that left had (spec §8.7, §13.3).
    if (this._todoDays) this._todos?.calendarUpdated?.(this._todoHost);
    if (todosPlaceListFocus) this._month.keepMonthListFocus();

    const hassJustAvailable = changedProps.has('hass') && this.hass && !changedProps.get('hass');

    // Only for a card attached before `hass` existed: its appear load is still waiting.
    // Home Assistant hands over `hass` before it attaches a card, so normally the load in
    // `connectedCallback` has already run — and forcing another fetch here, as this arm
    // once did, threw away the cached events that load had just drawn.
    if (hassJustAvailable && this._appearLoadPending) {
      this.updateEvents('navigate');
    } else if (!this._appearLoadPending && this._homeWeekMoved(changedProps)) {
      this.updateEvents('cache');
    } else if (
      this._pages.pageRequested !== null &&
      this._pages.turnsByWeek &&
      this._firstWeekdayMoved(changedProps)
    ) {
      // The weekly windows moved with the first weekday: the page is cut again around its day.
      this._pages.openAgain();
    }

    // The entity and the forecasts every view the card can show needs, together: a layout
    // switch, a narrow screen's list and paging change neither, so none of them subscribes again.
    const weatherPlan =
      changedProps.has('config') || changedProps.has('preview')
        ? this._weatherPlan()
        : this._weatherPlanned;
    const weatherEntityChanged = weatherPlan.entity !== this._weatherPlanned.entity;
    const weatherConfigChanged =
      weatherEntityChanged || weatherPlan.types.join() !== this._weatherPlanned.types.join();
    this._weatherPlanned = weatherPlan;

    // The forecast we are holding belongs to the entity we are leaving. Tearing down its
    // subscription does not remove the data, so without this the old entity's forecast is
    // drawn under the new configuration until the replacement subscription emits — and if
    // the new entity never supplies that forecast type, indefinitely. Deliberately not
    // done for other weather edits: the entity is unchanged there, so blanking the
    // forecast would only produce a flicker.
    //
    // Setup only runs on a microtask (and can be delayed further while a previous
    // subscribe await is still open), so blanking alone is not enough: the still-live
    // callback still holds the previous setup ticket and will write the old forecast
    // back until that ticket moves. Bump and unsubscribe here so the blank sticks.
    if (weatherEntityChanged) {
      this.weatherForecasts = { daily: {}, hourly: {} };
      this._weatherCurrentAt = {};
      this._weatherSetupVersion++;
      this._cleanupWeatherSubscriptions();
    }

    if (hassJustAvailable || weatherConfigChanged) {
      this._scheduleWeatherSetup();
    }

    if (weatherPlan.types.length > 0) {
      WeatherI18n.ensureConditionTranslations(this.hass, this.config.language, () =>
        this.requestUpdate(),
      );
    }

    this._syncEntityColors();

    if (changedProps.has('hass') || changedProps.has('config')) {
      this._syncTemplateValues();
    }

    this._applyVisibility();
    this._syncTitleScroll();
    this._syncTitleFits();
    // Once all that measures the Day List's days has.
    this._month.restFarDays();
    this._syncToolbarLabelFit();
    this._syncMonthFit();
    this._syncHeadingMiddle();
    this._calendarFilter.syncLegendFit(false);
    this._handFocusToMenu();
    this._calendarFilter.handFocusFromChips();
    this._handFocusFromRetry();
    this._switcher.handFocusAcrossSwitcher();
    // Drawn anew where the row wraps, each keeps focus; a mode button the row left hands it to the
    // way back.
    if (this._wayBackFocused && !this._focusedInCard()) {
      const mode =
        this._wayBackFocused === 'mode'
          ? this.renderRoot.querySelector<HTMLElement>('.mode-button:not(.mode-measure *)')
          : null;
      (mode ?? this.renderRoot.querySelector<HTMLElement>('.day-way-back'))?.focus({
        preventScroll: true,
      });
    }
    // Where that move is still to come, focus waits for it, and goes there once.
    if (!this.isUpdatePending) this._day.settleBack();
    this._pages.datesWereDrawn(!this.isUpdatePending);
    if (!this.isUpdatePending) this._sayWhatListsTook();
    // The fold plan is the calendar body's, which the To-dos body reuses unchanged (spec §7.10).
    if (calendarShown) this._syncStartFoldFit();
    // After the fit check, which may fold the row again and bring the menu back.
    this._handFocusFromMenu();
    this._noteStartMenu();
    // Before anything below scrolls an element into view in the area.
    if (this._scroll.daysScroll || this._searchRing) this._scroll.measureArea();
    // An opened day that is drawn again to fit its rows takes the "+N more" a pick's panel would
    // open from away with it.
    if (!this._day.dayIsOpen || !this.isUpdatePending) {
      this._syncSearchRing();
      this._todos?.searchUpdated?.(this._todoHost);
    }
    this._syncSearchBody();
    this._month.syncMonthFocus();
    Legend.markShortenedChips(this.renderRoot);
    Menu.repositionMenus(this.renderRoot);
    Toolbar.paintSelectedView(this.renderRoot);
    this._syncDockRadius();

    this._scrollToStart();
    this._scrollsToStart = false;

    // Last, as an editor that hears it may configure the card there and then.
    if (this.isConnected && this._saidEdited !== this._isBeingEdited) {
      this._saidEdited = this._isBeingEdited;
      this.dispatchEvent(new Event(Constants.PREVIEW_CHANGED_EVENT, { bubbles: true }));
    }
  }

  //-----------------------------------------------------------------------------
  // PRIVATE METHODS
  //-----------------------------------------------------------------------------

  /**
   * Measures a to-do-only card's chrome, everything but its body, which its floor adds to 360 px
   * so the body reaches it (spec §7.9). Only where the floor applies, and only once laid out.
   */
  private _measureTodoChrome(): void {
    if (this._todoSetup.kind !== 'todo-only') return;
    const card = this.shadowRoot?.querySelector<HTMLElement>('ha-card.todo-floor');
    const body = card?.querySelector<HTMLElement>(':scope > .todo-view');
    if (!card || !body) return;
    const chrome = card.getBoundingClientRect().height - body.getBoundingClientRect().height;
    if (chrome > 0 && Math.abs(chrome - this._todoChromePx) >= 0.5) {
      this._todoChromePx = chrome;
      this.requestUpdate();
    }
  }

  /** Acquire the current config's templates only while attached. */
  private _syncTemplateValues(): void {
    if (!this.isConnected) return;
    const lists = this.overlayFrame?.todos?.lists;
    const title = this.config.title;
    const previousTitle = this._templateConfig?.title;
    const newTitle =
      Templates.isTemplate(title) && !Templates.isTemplate(previousTitle) ? title : undefined;
    if (this._templateConfig !== this.config || this._templateLists !== lists) {
      this._templateConfig = this.config;
      this._templateLists = lists;
      this._wantedTemplates = TemplateValues.collect(this.config, lists);
    }
    if (
      this._templateValues.sync(this.hass, this._wantedTemplates, newTitle) ||
      title !== previousTitle
    ) {
      this._templateValueChanged();
    } else if (!Templates.isTemplate(this.config.title)) {
      this.renderedTitle = undefined;
    }
  }

  /** Repaint without touching the event pipeline; keep the title's last good text on a failure. */
  private _templateValueChanged(): void {
    const title = this.config.title;
    if (Templates.isTemplate(title)) {
      const current = TemplateValues.valueOf(title, this.hass);
      this.renderedTitle =
        current?.value ?? this.renderedTitle ?? (current?.error !== undefined ? '' : undefined);
    } else {
      this.renderedTitle = undefined;
    }
    this._templateVersion++;
    this._search?.colorsChanged();
    this.requestUpdate();
  }

  /**
   * Hide the card entirely when it has no events and `hide_when_empty` is on. Never a card with a
   * to-do list (spec §2.2): its lists are always content, and on a card of lists alone, which loads
   * no events, it would hide the card for good.
   */
  private _applyVisibility(): void {
    const isErrorState =
      !this.isInitialLoad && (!this.safeHass || this.config.entities.length === 0);

    // Home only, and only with every calendar shown: a card paged to an empty week, or emptied
    // by the legend, that hid itself would take with it the only way back. A calendar the
    // configuration starts hidden counts as hidden here too, for the same reason. Judged by the view on
    // screen (`_homeHasEvents`), as it was before the card could switch views. A calendar its
    // visibility conditions hide is not on the card for this viewer: neither its events nor its
    // failure keep the card, and the legend hiding it changes nothing.
    // A card of lists alone whose every list this viewer's conditions hide holds nothing for
    // them, and hides as a card whose own conditions fail does (backlog item 671).
    const listsGone =
      this._todoSetup.kind === 'todo-only' && !this._listsShown && !this.preview && !this.editMode;
    const shouldHide =
      listsGone ||
      (this.config.hide_when_empty === true &&
        this._todoSetup.kind === 'none' &&
        !this._day.dayIsOpen &&
        this._pages.pageRequested === null &&
        this._pages.pageShown === null &&
        !this._calendarFilter.legendHidesAShownCalendar &&
        !this.preview &&
        !this.editMode &&
        !isErrorState &&
        this._shownFailures.length === 0 &&
        !this._homeHasEvents());

    if (this.hidden === shouldHide) {
      return;
    }

    Logger.debug(`hide_when_empty: ${shouldHide ? 'hiding' : 'revealing'} card`);

    // A menu open over a card about to hide would keep the page inert under nothing visible.
    if (shouldHide) {
      Menu.closeMenus(this.renderRoot);
      this._search?.close();
      this._datePicker?.close();
    }

    this.hidden = shouldHide;
    this.style.display = shouldHide ? 'none' : '';

    this.dispatchEvent(
      new CustomEvent('card-visibility-changed', {
        detail: { value: !shouldHide },
        bubbles: true,
        composed: true,
      }),
    );
  }

  //-----------------------------------------------------------------------------
  // TITLE SCROLL (scroll_long_titles, and time_position: title with title_max_lines: 1)
  //-----------------------------------------------------------------------------

  /**
   * Reconciles horizontal title scrolling after every render.
   *
   * Measurement observers rebind as titles change; the visible cohort and native clocks
   * survive those rebinds. A card on which no title is kept to one line returns immediately:
   * see `Helpers.titlesOnOneLine`, which `time_position: title` with `title_max_lines: 1` turns
   * on as well. Such a title is measured even where it cannot move, so its labels keep their
   * line, but only a title with
   * moving text (`.event-title-scroll`, which `scroll_long_titles` gives it) is handed to the
   * motion machinery; a card with none runs no motion controller and no pause observer.
   *
   * Shares the detached-card guard the other reconcilers use, and re-measures after a
   * card/title resize, a late font load, or an inherited style or direction change.
   * This `updated()` pass is the backstop after a config or data change. A separate
   * IntersectionObserver pauses the animation while the card is off-screen — these live
   * on 24/7 wall panels.
   */
  private _syncTitleScroll(): void {
    if (!this.isConnected || !Helpers.titlesOnOneLine(this._rowsConfig, this.effectiveView)) {
      this._stopTitleScrollObserver();
      return;
    }

    const titles = this.renderRoot.querySelectorAll<HTMLElement>('.event-title.title-scrollable');
    const moving = Array.from(titles).filter((title) => title.querySelector('.event-title-scroll'));
    // Kept to its line with no text that can move: a title beside the time without
    // scroll_long_titles. Lit keeps the class and properties a render in which it could move
    // left on it, since only the text inside it changed, and `title-overflowing` turns its
    // ellipsis off, so they go before this update paints rather than on the next measurement.
    titles.forEach((title) => {
      if (!moving.includes(title)) clearTitleOverflow(title);
    });
    this._stopTitleScrollObserver(titles.length === 0);
    if (!titles.length) {
      return;
    }
    if (!moving.length) {
      // Titles that only keep to their line, after a card whose titles moved: nothing is left
      // to animate or pause, and the labels' reservation stays for the measurement below.
      this._stopTitleMotion();
    }

    if (moving.length && !this._titleMotion && supportsTitleMotion()) {
      this._titleMotion = new TitleMotionController(this, () => this._scheduleTitleScrollMeasure());
    }
    this._titleMotion?.sync(moving);

    if (typeof ResizeObserver !== 'undefined') {
      this._titleScrollObserver = watchSizes(() => this._scheduleTitleScrollMeasure());
      // The card catches a width change that reflows every title at once; each title catches
      // its own. A transform animation resizes neither, so this cannot re-arm itself.
      this._titleScrollObserver.observe(this);
      // A list of a month's days holds hundreds of titles, each as wide as the list leaves it: its
      // days are watched as one.
      const days = this.renderRoot.querySelector('.month-days > .month-days-run');
      if (days) this._titleScrollObserver.observe(days);
      titles.forEach((title) => {
        if (days?.contains(title)) return;
        this._titleScrollObserver?.observe(title);
        const summary = title.parentElement;
        if (summary) {
          this._titleScrollObserver?.observe(summary);
          Array.from(summary.children).forEach((label) =>
            this._titleScrollObserver?.observe(label),
          );
        }
      });
    }

    if (moving.length && !this._titleMotion && typeof IntersectionObserver !== 'undefined') {
      this._titleScrollIntersectionObserver = new IntersectionObserver((entries) => {
        const offscreen = entries.every((entry) => !entry.isIntersecting);
        this.classList.toggle('calendar-card-title-scroll-paused', offscreen);
      });
      this._titleScrollIntersectionObserver.observe(this);
    }

    // A direction change can leave every observed width unchanged.
    if (typeof MutationObserver !== 'undefined') {
      this._titleScrollMutations = new MutationObserver((records) => {
        if (records.some((record) => !isScrollPauseOnlyMutation(record, this))) {
          this._scheduleTitleScrollMeasure();
        }
      });
      this._titleScrollMutations.observe(this.renderRoot, {
        childList: true,
        characterData: true,
        subtree: true,
      });
      observeTypographyAncestors(this._titleScrollMutations, this);
    }

    const fonts = document.fonts;
    if (fonts) {
      // fonts.ready is a Promise removeEventListener cannot cancel, so flag the callback
      // dead in cleanup — the same pattern the disclosure observer uses.
      let active = true;
      const onFonts = (): void => {
        if (active) this._scheduleTitleScrollMeasure();
      };
      void fonts.ready.then(onFonts);
      if (typeof fonts.addEventListener === 'function') {
        fonts.addEventListener('loadingdone', onFonts);
      }
      this._titleScrollFontsCleanup = () => {
        active = false;
        if (typeof fonts.removeEventListener === 'function') {
          fonts.removeEventListener('loadingdone', onFonts);
        }
      };
    }

    this._scheduleTitleScrollMeasure();
  }

  /**
   * Measures on the next frame, so layout has settled and reads are batched.
   */
  private _scheduleTitleScrollMeasure(): void {
    this._titleScrollRaf?.();
    this._titleScrollRaf = measureSoon(this.renderRoot, () => {
      this._titleScrollRaf = null;
      if (!this.isConnected || !Helpers.titlesOnOneLine(this._rowsConfig, this.effectiveView)) {
        return;
      }
      this._measureTitleScroll();
    });
  }

  /**
   * Toggles the scrolling class per title and publishes the overflow distance and duration.
   *
   * The text's own offsetWidth is unaffected by its animation. The viewport's scrollWidth
   * is not: translated RTL overflow can enlarge it on each measurement. Read all intrinsic
   * extents before changing classes, then travel toward the unread end in the text's direction.
   * Duration keeps a constant speed over the moving part of the cycle, with a short-trip floor.
   */
  private _measureTitleScroll(
    titles: Iterable<HTMLElement> = this._measurable('.event-title.title-scrollable'),
  ): void {
    const current = Array.from(titles);
    GridTitleFit.reserveScrollingLabelWidths(current);
    const candidates = current.flatMap((title) => {
      // A fitted (compact) title is one readable line and scrolls like any other. A blank
      // block shows no title, and one being measured is about to be laid out again.
      const fit = title.closest<HTMLElement>('.grid-event')?.dataset.gridTitleFit;
      if (fit === 'blank' || fit === 'measuring') return [];
      const content = title.querySelector<HTMLElement>('.event-title-scroll');
      // A title with no moving text is kept still; _syncTitleScroll has cleared its state.
      return content ? [{ title, content }] : [];
    });
    // WebKit rounds an inline fragment's offsetWidth differently from an inline-block.
    // Measure pending text in the same local-pixel box it will move in, then restore its
    // static ellipsis before paint. Otherwise an unchanged tick withdraws a reader over
    // a one-pixel measurement-only change. Existing moving effects never change display.
    const inline = this._titleMotion?.enhanced
      ? candidates
          .filter(({ content }) => getComputedStyle(content).display === 'inline')
          .map(({ content }) => ({
            content,
            display: content.style.getPropertyValue('display'),
            priority: content.style.getPropertyPriority('display'),
          }))
      : [];
    for (const { content } of inline) {
      content.style.setProperty('display', 'inline-block', 'important');
    }
    let measurements: TitleScrollMeasurement[];
    try {
      measurements = candidates.map(({ title, content }) => {
        const style = getComputedStyle(title);
        return {
          title,
          content,
          // The title keeps room at its inline edges ("Marks above and below the line" in
          // styles.ts), so the text travels across its content box, not its padding.
          distance: content.offsetWidth - inlineContentWidth(title),
          direction: style.direction === 'rtl' ? 1 : -1,
          signature: JSON.stringify([
            content.textContent,
            style.font,
            style.letterSpacing,
            style.wordSpacing,
            style.textTransform,
          ]),
        };
      });
    } finally {
      for (const { content, display, priority } of inline) {
        if (display) content.style.setProperty('display', display, priority);
        else content.style.removeProperty('display');
      }
    }
    measurements.forEach(({ title, distance, direction }) => {
      if (
        distance > Constants.TITLE_SCROLL.MIN_OVERFLOW_PX &&
        !title.classList.contains('empty-day-title')
      ) {
        const seconds = Math.max(
          Constants.TITLE_SCROLL.MIN_DURATION_S,
          distance /
            (Constants.TITLE_SCROLL.SPEED_PX_PER_S * Constants.TITLE_SCROLL.TRAVEL_FRACTION),
        );
        title.style.setProperty('--calendar-card-title-scroll-distance', `${distance}px`);
        title.style.setProperty('--calendar-card-title-scroll-direction', String(direction));
        title.style.setProperty('--calendar-card-title-scroll-duration', `${seconds.toFixed(2)}s`);
        title.classList.add('title-overflowing');
      } else {
        clearTitleOverflow(title);
      }
    });
    this._titleMotion?.measure(measurements);
  }

  /**
   * Ends title motion and clears the pause class, leaving measurement and the labels' reserved
   * widths in place.
   */
  private _stopTitleMotion(): void {
    this._titleMotion?.dispose();
    this._titleMotion = null;
    this.classList.remove('calendar-card-title-scroll-paused');
  }

  /**
   * Tears down the title-scroll observers, cancels pending work, and clears the pause class.
   *
   * @param clearPause - Keep false during active rebinding so offscreen titles stay paused
   */
  private _stopTitleScrollObserver(clearPause = true): void {
    this._titleScrollObserver?.disconnect();
    this._titleScrollObserver = null;

    this._titleScrollIntersectionObserver?.disconnect();
    this._titleScrollIntersectionObserver = null;

    this._titleScrollMutations?.disconnect();
    this._titleScrollMutations = null;

    this._titleScrollFontsCleanup?.();
    this._titleScrollFontsCleanup = null;

    this._titleScrollRaf?.();
    this._titleScrollRaf = null;

    if (clearPause) {
      this._stopTitleMotion();
      this.renderRoot.querySelectorAll('[data-scroll-labels]').forEach((summary) => {
        summary.removeAttribute('data-scroll-labels');
      });
    }
  }

  //-----------------------------------------------------------------------------
  // TITLE FIT (time_position: title, wrapping titles; title_max_lines cuts)
  //-----------------------------------------------------------------------------

  /**
   * Sizes the room each wrapping title beside the time keeps for it, and with `title_max_lines`
   * of two or more cuts the titles that need more lines than that; see
   * `TitleFit.fitTitlesBesideTime`, which measures them. Every title `title_max_lines` caps is
   * measured as well, beside the time or below it, for a cut inside a word, which then loses its
   * hyphen; see `TitleFit.unhyphenateTitleCuts`.
   *
   * Runs after every render and on reconnecting, at once rather than on the next frame, so a
   * row is drawn fitted from its first paint. Then again on the next frame whenever the card, a
   * title or a time changes size, which a theme or card-mod can do to the time without moving
   * the card; when an ancestor's direction, language, class or style changes, which a language
   * does to hyphenation too; and once the fonts have loaded. Measuring rows neither moves the
   * card nor resizes it twice: a row measured again ends exactly as it was. A card without such
   * titles clears what a render left on an element Lit kept, and observes nothing.
   */
  private _syncTitleFits(): void {
    this._stopTitleFits();
    const rows: HTMLElement[] = this.isConnected
      ? Array.from(this.renderRoot.querySelectorAll<HTMLElement>('.summary-row.title-wrap'))
      : [];
    const capped = this.isConnected ? this._cappedTitles() : [];
    if (!rows.length && !capped.length) {
      this.renderRoot
        .querySelectorAll<HTMLElement>(`[${TitleFit.TITLE_FIT}]`)
        .forEach(TitleFit.clearTitleFit);
      this.renderRoot
        .querySelectorAll<HTMLElement>(`[${TitleFit.TITLE_UNHYPHENATED}]`)
        .forEach((summary) => summary.removeAttribute(TitleFit.TITLE_UNHYPHENATED));
      return;
    }
    this._measureTitleFits();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = watchSizes(() => this._scheduleTitleFits());
      this._titleFitObserver = observer;
      observer.observe(this);
      rows.forEach((row) => {
        row
          .querySelectorAll<HTMLElement>(':scope > .summary, :scope > .title-aside')
          .forEach((part) => observer.observe(part));
      });
      capped.forEach((summary) => observer.observe(summary));
    }
    if (typeof MutationObserver !== 'undefined') {
      this._titleFitMutations = new MutationObserver((records) => {
        if (records.some((record) => !isScrollPauseOnlyMutation(record, this))) {
          this._scheduleTitleFits();
        }
      });
      observeTypographyAncestors(this._titleFitMutations, this);
    }
    const fonts = document.fonts;
    if (fonts) {
      let active = true;
      const onFonts = (): void => {
        if (active) this._scheduleTitleFits();
      };
      void fonts.ready.then(onFonts);
      if (typeof fonts.addEventListener === 'function') {
        fonts.addEventListener('loadingdone', onFonts);
      }
      this._titleFitFontsCleanup = () => {
        active = false;
        if (typeof fonts.removeEventListener === 'function') {
          fonts.removeEventListener('loadingdone', onFonts);
        }
      };
    }
  }

  /**
   * Measures every wrapping title beside the time on the card, at once, and then where each title
   * capped at `title_max_lines` is cut, dropping hyphens from a cut that falls inside a word.
   */
  private _measureTitleFits(within = this._measurable): void {
    const config = this._rowsConfig;
    // Hyphens back first, so the rows beside the time are fitted to the titles as the browser
    // hyphenates them, which is what the cut below is measured on. A title losing its hyphens
    // then needs as many lines as it did or more, so a row cut stays cut where it was measured.
    within(`[${TitleFit.TITLE_UNHYPHENATED}]`).forEach((summary) =>
      summary.removeAttribute(TitleFit.TITLE_UNHYPHENATED),
    );
    TitleFit.fitTitlesBesideTime(
      within('.summary-row.title-wrap'),
      Helpers.titlesCutBesideTime(config, this.effectiveView)
        ? Number(config.title_max_lines) || 0
        : 0,
    );
    TitleFit.unhyphenateTitleCuts(this._cappedTitles(within));
  }

  /** The summary of every title on the card that `title_max_lines` caps across lines. */
  private _cappedTitles(
    within = (selector: string): HTMLElement[] =>
      Array.from(this.renderRoot.querySelectorAll<HTMLElement>(selector)),
  ): HTMLElement[] {
    return Helpers.titlesCapped(this._rowsConfig, this.effectiveView)
      ? within('.summary:not(.summary-scroll)')
      : [];
  }

  /** What on the card can be measured: not what a far day of the Day List holds (`MonthDays.restFar`). */
  private readonly _measurable = (selector: string): HTMLElement[] =>
    Array.from(this.renderRoot.querySelectorAll<HTMLElement>(selector)).filter(hasBoxes);

  /** Measures the titles of days whose boxes are back, before their heights are read. */
  private _fitDays(days: ReadonlyArray<HTMLElement>): void {
    const within = (selector: string): HTMLElement[] =>
      days.flatMap((day) => Array.from(day.querySelectorAll<HTMLElement>(selector)));
    if (this._titleFitObserver) this._measureTitleFits(within);
    if (this._titleScrollObserver)
      this._measureTitleScroll(within('.event-title.title-scrollable'));
  }

  /** Measures again on the next frame, once a resize or a font load has settled. */
  private _scheduleTitleFits(): void {
    this._titleFitRaf?.();
    this._titleFitRaf = measureSoon(this.renderRoot, () => {
      this._titleFitRaf = null;
      if (this.isConnected) this._measureTitleFits();
    });
  }

  /** Tears down the title-fit observers and cancels pending work, leaving every fit in place. */
  private _stopTitleFits(): void {
    this._titleFitObserver?.disconnect();
    this._titleFitObserver = null;
    this._titleFitMutations?.disconnect();
    this._titleFitMutations = null;
    this._titleFitFontsCleanup?.();
    this._titleFitFontsCleanup = null;
    this._titleFitRaf?.();
    this._titleFitRaf = null;
  }

  /**
   * Generate style properties from configuration. Returns a style object for use with styleMap.
   * Adds the card's whole height and cap for the layout drawn, in a month the form it draws, and
   * in a folded List the compact pair, or the events area's fill in a Sections slot
   * (`CardSize.cardSizeStyle`).
   */
  private getCustomStyles(): Record<string, string> {
    // A to-do-only card bypasses every layout's own sizing: a Sections slot fills, a card height
    // of its own holds, and otherwise its floor and caps decide (spec §8.5, `_todoStructure`).
    if (this._todoSetup.kind === 'todo-only') {
      const { card_height: height, card_max_height: max } = this.config;
      const cap: Record<string, string> = max && max !== 'none' ? { 'max-height': max } : {};
      return {
        ...this._customProperties(),
        ...(this._holdsSectionsSlot
          ? CardSize.FILL_CARD
          : height && height !== 'auto'
            ? { height, ...CardSize.FILL_CARD, ...cap }
            : // From 720 px the floor caps it, under the viewport's cap too, which an inline
              // max-height would override (`todo-floor`); narrower, its own cap, as any card's.
              (this._cardWidthPx ?? 0) >= TodoConfig.DOCK_MIN_WIDTH
              ? {}
              : cap),
      };
    }
    return {
      ...this._customProperties(),
      ...(this._day.daySize ?? this._cardSize(this.effectiveView)),
    };
  }

  /**
   * Has a Summary scroll on where it may, and List's days run in columns where the configuration drawn
   * is Column List's, or where this viewer may pick that: a menu that could offer it has to hear when
   * they would fit. What a viewer may is known once the card draws.
   */
  private _runListColumns(drawing = false): void {
    if (this.effectiveView === 'list') this._daysRun ??= new DaysRun(this._viewHost);
    if (!this._modes.asksColumnList && !(drawing && this._modes.offersColumnList)) return;
    this._listColumns ??= new ListColumnsController(this._viewHost);
  }

  /**
   * Whether Column List has room for its columns, or would have once it is picked. By the width
   * alone where nothing was judged yet, as over a layout that isn't Agenda's.
   */
  private get _listColumnsFit(): boolean {
    const agenda = this.effectiveView === 'list' || this.effectiveView === 'column';
    return agenda && this._listColumns
      ? this._listColumns.fits
      : isWideAt(this._columnsWidth, false, COLUMNS_LINE);
  }

  /**
   * The calendar's width once List draws columns. A sidebar that opens by itself does so only where
   * they keep their room (`_layoutRoomy`), so what a plain list has beside it now is not what
   * they would have.
   */
  private get _columnsWidth(): number {
    const cardPx = this.offsetWidth;
    // A list in Day Cards' place has beside it what those leave.
    const standsIn = this.effectiveView === 'list' && this._sidebarLayout !== 'list';
    if (this._todoSetup.kind !== 'mixed' || !this._listsShown || standsIn) {
      return this._layoutWidth(cardPx);
    }
    const { docked, shown } = this._dockAt('list', cardPx, (calendarPx) =>
      BesideLists.keepsColumns(cardPx, calendarPx),
    );
    return docked && shown ? this._besideSidebar(cardPx, 'list') : cardPx;
  }

  /**
   * The size of a card that waits for its width to say where it starts (`narrow`): the one it is drawn at
   * either way, folded or not, so that what stands under it stays put. None where the two differ, or a
   * dashboard's slot holds the card.
   */
  private _startSize(): Record<string, string> | false {
    if (this._holdsSectionsSlot) return false;
    const [wide, narrow] = this._modes.starts.map(({ config, view = this.requestedView }, at) =>
      CardSize.cardSizeStyle(config, view, at === 0 ? 'wide' : 'narrow', false, !this.isExpanded),
    );
    const { height = 'auto', 'max-height': most = 'none' } = wide ?? {};
    if (height === 'auto' || height !== narrow.height) return false;
    return (narrow['max-height'] ?? 'none') === most && { height, 'max-height': most };
  }

  /** Whether the card said of its place on the dashboard what the screen leaves it there. */
  private _placeTold = false;

  /** Has a card as tall as the screen end on it in a section too, which starts lower. */
  private _tellScreenChrome(): void {
    const property = EventsRoom.SCREEN_CHROME_PROPERTY;
    this._placeTold = true;
    if (Sections.standsInSection(this)) {
      this.style.setProperty(property, `${Constants.UI.SECTIONS_SCREEN_CHROME}px`);
    } else this.style.removeProperty(property);
  }

  /** The declarations a view writes for the card's own height. */
  private _cardSize(view: Types.EffectiveView): Record<string, string> {
    const visited = view === 'month' && this._visit.monthSize(this._month.keepsHeight === 'screen');
    if (visited) return visited;
    const panelHeight =
      view === 'list'
        ? (this._daysRun?.ownHeight ?? this._listColumns?.ownHeight)
        : view === 'year'
          ? this._year.yearPanelHeight
          : undefined;
    const most = view === 'year' ? this._year.yearMost : undefined;
    return {
      ...CardSize.cardSizeStyle(
        this.config,
        view,
        this._month.monthNarrow ? 'narrow' : 'wide',
        this._holdsSectionsSlot,
        !this.isExpanded,
        view === 'month' ? this._month.keepsHeight : false,
      ),
      ...(panelHeight === undefined ? {} : { height: panelHeight, ...CardSize.FILL_CARD }),
      ...(most === undefined ? {} : { 'max-height': most }),
    };
  }

  /**
   * The custom properties the card's configuration writes, without the card's own size: what the
   * day panel's rows read, which size to their day rather than to the card. With them the washes'
   * shares in a dark theme (`Styles.darkStrengths`).
   */
  private _customProperties(): Record<string, string> {
    const config = this.effectiveConfig;
    return {
      ...Styles.generateCustomPropertiesObject(config),
      ...Styles.darkStrengths(config, this._panelsDark()),
      ...Styles.weekendDates(config, this.effectiveView),
    };
  }

  /**
   * Whether the card fills a height it is given: a slot of its own on a Sections dashboard
   * (`Sections.holdsSlot`), or the overlay it is in, which it fills the same way.
   */
  private get _holdsSectionsSlot(): boolean {
    return this.overlayFrame !== undefined || this._ownHeight.holdsSlot;
  }

  /**
   * Handle visibility changes to refresh data when returning to the page
   */
  private _handleVisibilityChange = () => {
    // A hidden tab must not keep repainting, and a tab coming back must not wait a
    // minute for its line to catch up. `_grid.syncNowLineTimer` does both, and the
    // `requestUpdate` below it is what redraws immediately on return.
    this._grid.syncNowLineTimer();
    this._syncNowBoundaryTimer();
    this._syncClockTimer();

    if (document.visibilityState === 'visible') {
      this._syncTextZoom(true);
      // A boundary, a minute or midnight may have passed while the tab was hidden and its
      // timers stopped.
      if (this._grid.wantsNowLine || this._wantsNowBoundary) {
        this.requestUpdate();
      }

      this._calendarFilter.resyncHiddenCalendars();

      const now = Date.now();
      if (now - this._lastUpdateTime > Constants.TIMING.VISIBILITY_REFRESH_THRESHOLD) {
        Logger.debug('Visibility changed to visible, updating events');
        this.updateEvents('cache');
      }
    }
    // Back in view, the year is asked for again where it has grown old, as it is drawn.
    if (document.visibilityState !== 'visible') this._year.restYear();
    else if (this._year.yearShown) this.requestUpdate();
  };

  /**
   * Repaint when a calendar's color changes in Home Assistant.
   *
   * A stable field rather than an inline arrow, so registering is idempotent and
   * `disconnectedCallback` can deregister the same function it added.
   */
  private _onEntityColorsChanged = () => {
    this.requestUpdate();
  };

  /**
   * Hold a registry-color subscription for exactly as long as the config asks for one.
   *
   * Called from `connectedCallback` as well as `updated()`, because `disconnectedCallback`
   * releases and Lit requests no update on reconnect — so a card that came back without a
   * reactive property changing would stay deregistered. It re-registered in practice only
   * because `updateEvents()` happens to flip `isLoading` on its way through, which is
   * incidental rather than designed and does not happen when that method returns early.
   * Every other subscription in this file is acquired in `connectedCallback`; this one now
   * matches its neighbors.
   *
   * 🚨 The `isConnected` guard is what stops the `updated()` call site undoing
   * `disconnectedCallback`. Lit does not cancel an update scheduled before the element
   * left the document, so `updated()` runs for a card that is already detached — and
   * re-acquiring there puts a detached card back into the listener set and re-opens the
   * websocket subscription that `disconnectedCallback` had just closed. Nothing releases
   * it a second time, because that card's `disconnectedCallback` has already run. This is
   * the same leak the teardown exists to prevent, reached from the other side, and the
   * shape is invisible to a test that removes a card with no update in flight.
   */
  private _syncEntityColors(): void {
    if (!this.isConnected) {
      return;
    }

    // An overlay's linked list can follow its opener's calendar's registry color, a calendar its
    // own `entities` may not hold (backlog item 481).
    const followsLinked = this.overlayFrame?.todos?.lists?.some(({ linked, look }) =>
      [linked, look].some(
        (each) =>
          EntityColors.isEntityColorSentinel(each?.accent_color) ||
          each?.fallbackAccent !== undefined,
      ),
    );
    if (EntityColors.usesEntityColor(this.config) || followsLinked) {
      EntityColors.ensureEntityColors(this.hass, this._onEntityColorsChanged);
    } else {
      EntityColors.releaseEntityColors(this._onEntityColorsChanged);
    }
  }

  /**
   * Arm the refresh timer one interval from now.
   *
   * Provisional: called on connect, before any data has landed. Every load re-arms it
   * through `_scheduleRefresh` for the deadline of the data it actually committed.
   */
  private startRefreshTimer() {
    this._scheduleRefresh(Date.now() + this._refreshIntervalMs());
  }

  /**
   * Arm the refresh timer for a deadline.
   *
   * The deadline comes from the data, never from when the timer happens to be armed.
   * Arming one interval from "now" — before the fetch it accompanied had written the
   * cache — is what made every other tick find the cache a few milliseconds too young to
   * refetch, so the card refreshed at twice its configured interval.
   *
   * The tick runs a `cache` load. If another card sharing the calendars refreshed them in
   * the meantime, that load reuses their data and re-arms from its timestamp; a tick that
   * fires a little early by the wall clock just re-arms for the remainder.
   *
   * 🚨 Guarded on `isConnected` for the same reason as `_grid.syncNowLineTimer`: a load can
   * finish after the card left the DOM, and must not re-arm a periodic `updateEvents`
   * loop on a detached element. `connectedCallback` starts the timer once the card is
   * live again.
   *
   * @param at Epoch milliseconds at which to refresh
   */
  private _scheduleRefresh(at: number): void {
    if (this._refreshTimerId) {
      clearTimeout(this._refreshTimerId);
      this._refreshTimerId = undefined;
    }

    if (!this.isConnected) {
      return;
    }

    // `setTimeout` treats anything beyond 2^31 - 1 ms as zero, which would refresh in a loop.
    const delay = Math.min(
      Math.max(at - Date.now(), Constants.TIMING.REFRESH_MIN_DELAY),
      2 ** 31 - 1,
    );

    this._refreshTimerId = window.setTimeout(() => {
      this._refreshTimerId = undefined;
      this.updateEvents('cache');
    }, delay);

    Logger.debug(`Scheduled next refresh in ${Math.round(delay / 1000)}s`);
  }

  /**
   * Follow the live subscriptions of the window on screen, after every load and whenever one of
   * its calendars changes.
   *
   * Holds the window's subscriptions and releases the rest. Where a subscription holds other
   * events than the card drew (`EventUtils.liveDrift`), a push or one that came while a load was
   * out, a `live` load takes them from it: every change reaches the screen through
   * `updateEvents`, with its ticket, its cache and its failures. Arms the refresh timer while a
   * calendar is not live, at the entry's own deadline, and drops it once all are.
   *
   * Waits while a load is out: that load runs it when it ends.
   */
  private _syncLive(): void {
    if (this._liveSyncTimer !== null) {
      clearTimeout(this._liveSyncTimer);
      this._liveSyncTimer = null;
    }
    const hass = this.safeHass;
    if (!this.isConnected || !hass || !this.config.entities?.length || this.isLoading) return;

    if (this._liveConnection !== hass.connection) {
      this._liveUnlisten?.();
      this._liveUnlisten = LiveCalendars.listen(hass, this._onLiveChange);
      this._liveConnection = hass.connection;
    }

    const page = this._pages.pageShown;
    const config = this._pages.loadConfigForPage(page);
    const scope = EventUtils.liveScope(hass, config);
    const releases = scope.entityIds.flatMap(
      (entityId) => LiveCalendars.hold(hass, entityId, scope.window) ?? [],
    );
    // Days a reader scrolls on from follow the page they leave from the next draw on (`ListDays`).
    const linger = this._endless?.runs ? LiveCalendars.DISCONNECT_LINGER : 0;
    for (const release of this._liveReleases) release(linger);
    this._liveReleases = releases;
    this._liveCalendars = new Set(scope.entityIds);

    const store: EventUtils.CacheStore = page === null ? 'persistent' : 'page';
    const live = releases.length > 0 && LiveCalendars.allLive(hass, scope.entityIds, scope.window);
    if (releases.length === 0 || !live) {
      // Some calendar is not live: poll, at the entry's own deadline, unless a timer is armed.
      if (!this._refreshTimerId) {
        const snapshot = EventUtils.readEventSnapshot(
          hass,
          config,
          this._pages.instanceIdForPage(page),
          store,
        );
        this._scheduleRefresh(snapshot?.nextAttemptAt ?? Date.now() + this._refreshIntervalMs());
      }
      if (releases.length === 0) return;
    }

    const drift = EventUtils.liveDrift(hass, config, this._drawnRaw, this._failedEntities).join();
    if (drift && drift !== this._liveDriftLoaded) {
      Logger.info(`Live update: ${drift}`);
      this._liveDriftLoaded = drift;
      void this.updateEvents('live');
      return;
    }

    if (live && this._refreshTimerId) {
      // Every load arms the timer as it ends (`_scheduleRefresh`); with nothing to poll, this
      // takes it down again.
      Logger.debug('Every calendar shown is live; not polling');
      clearTimeout(this._refreshTimerId);
      this._refreshTimerId = undefined;
    }
  }

  /**
   * Run `_syncLive` in the next task when a calendar the card shows changed live.
   *
   * @param entityId The calendar
   */
  private readonly _onLiveChange = (entityId: string): void => {
    // The search covers every calendar the card names, and decides itself whether this was a
    // real change to one of them (`LiveCalendars.eventChanges`).
    this._search?.calendarsChanged();
    this._year.yearChanged();
    this._month.monthsChanged('live');
    this._listColumns?.columnsChanged('live');
    this._daysRun?.columnsChanged('live');
    this._gridRun.daysChanged('live');
    if (entityId !== '*' && !this._liveCalendars.has(entityId)) return;
    if (this._liveSyncTimer !== null) return;
    this._liveSyncTimer = window.setTimeout(() => {
      this._liveSyncTimer = null;
      this._syncLive();
    }, 0);
  };

  /**
   * Let go of the live subscriptions, keeping them open a while in case the card comes back.
   */
  private _releaseLive(): void {
    if (this._liveSyncTimer !== null) {
      clearTimeout(this._liveSyncTimer);
      this._liveSyncTimer = null;
    }
    for (const release of this._liveReleases) release(LiveCalendars.DISCONNECT_LINGER);
    this._liveReleases = [];
    this._liveCalendars = new Set();
    this._liveUnlisten?.();
    this._liveUnlisten = null;
    this._liveConnection = null;
  }

  /**
   * The configured refresh interval in milliseconds.
   *
   * @returns Interval in milliseconds
   */
  private _refreshIntervalMs(): number {
    return EventUtils.getCacheDuration(this.config);
  }

  /**
   * Schedule weather subscription setup, debounced to collapse multiple calls within the same microtask into a single setup.
   */
  private _scheduleWeatherSetup(): void {
    if (this._weatherSetupPending) return;
    this._weatherSetupPending = true;
    queueMicrotask(() => {
      this._weatherSetupPending = false;
      if (!this.isConnected || this._futureConfig) return;
      this._setupWeatherSubscriptions();
    });
  }

  /**
   * The weather entity and the forecasts the card subscribes to (`weatherForecastTypes`): every
   * view it can show, or every view in the editor's preview, which draws the layout being edited
   * on this one card (`ScopePreview`). A dashboard in edit mode draws `view`, which is reachable.
   *
   * @returns The entity, and the forecast types; none without an entity or a configuration
   */
  private _weatherPlan(): { entity: string | undefined; types: Array<'daily' | 'hourly'> } {
    if (!this.config) return { entity: undefined, types: [] };
    const entity = Weather.weatherEntityOf(this.config);
    return {
      entity,
      types: entity === undefined ? [] : ViewConfig.weatherForecastTypes(this.config, this.preview),
    };
  }

  /**
   * Set up weather forecast subscriptions
   */
  private async _setupWeatherSubscriptions(): Promise<void> {
    const version = ++this._weatherSetupVersion;

    this._cleanupWeatherSubscriptions();

    const { entity, types: forecastTypes } = this._weatherPlan();
    if (!entity || !this.hass) {
      return;
    }

    // A forecast held from before is about to be answered again, so it does not dim for the
    // moment that takes, as on coming back to a dashboard view after a while.
    const now = Date.now();
    this._weatherCurrentAt = Object.fromEntries(
      Object.keys(this._weatherCurrentAt).map((type) => [type, now]),
    );

    for (const type of forecastTypes) {
      if (this._weatherSetupVersion !== version) {
        return;
      }

      const unsubscribe = await Weather.subscribeToWeatherForecast(
        this.hass!,
        this.config,
        type,
        (forecasts) => {
          // The stream can still deliver after unsubscribe (or after a newer
          // setup has already blanked forecasts for an entity switch). Without
          // this ticket check the previous entity's forecast is written back.
          if (this._weatherSetupVersion !== version) {
            return;
          }
          this.weatherForecasts = {
            ...this.weatherForecasts,
            [type]: forecasts,
          };
          this._weatherCurrentAt = { ...this._weatherCurrentAt, [type]: Date.now() };
          this.requestUpdate();
        },
      );

      if (this._weatherSetupVersion !== version) {
        if (unsubscribe) unsubscribe();
        return;
      }

      if (unsubscribe) {
        this._weatherUnsubscribers.push(unsubscribe);
      }
    }
  }

  /**
   * Clean up weather subscriptions
   */
  private _cleanupWeatherSubscriptions(): void {
    const count = this._weatherUnsubscribers.length;
    if (count > 0) {
      Logger.debug(`Unsubscribing ${count} weather forecast subscription(s)`);
    }
    this._weatherUnsubscribers.forEach((unsubscribe) => {
      try {
        if (typeof unsubscribe === 'function') {
          unsubscribe();
        }
      } catch (error) {
        Logger.warn('Failed to unsubscribe weather forecast', error);
      }
    });
    this._weatherUnsubscribers = [];
  }

  /**
   * Release any pointer capture taken for the active card gesture.
   *
   * `releasePointerCapture` fires `lostpointercapture` synchronously. The
   * matching handler must not treat that as an external abort, or it would
   * re-enter cancel in the middle of pointerup after the action has already
   * run (or while the rest of up is still clearing state). The flag below is
   * only set for the duration of our own release call.
   */
  private _releaseActivePointerCapture(): void {
    this._releasingPointerCapture = true;
    try {
      if (
        this._pointerCaptureTarget &&
        this._capturedPointerId !== null &&
        this._pointerCaptureTarget.hasPointerCapture?.(this._capturedPointerId)
      ) {
        try {
          this._pointerCaptureTarget.releasePointerCapture(this._capturedPointerId);
        } catch {
          // Already released or the pointer ended — nothing left to clean up.
        }
      }

      this._pointerCaptureTarget = null;
      this._capturedPointerId = null;
    } finally {
      this._releasingPointerCapture = false;
    }
  }

  /**
   * Capture the active pointer on the card so move/up survive leaving its box.
   *
   * Without capture, a hold that has already painted its indicator dies if the
   * finger slips a pixel past the card edge: `pointerleave` clears the gesture
   * and the matching `pointerup` never arrives on the card. Capture keeps the
   * sequence intact until up or cancel.
   */
  private _captureActivePointer(target: EventTarget | null, pointerId: number): void {
    this._releaseActivePointerCapture();

    if (!(target instanceof Element) || typeof target.setPointerCapture !== 'function') {
      return;
    }

    try {
      target.setPointerCapture(pointerId);
      this._pointerCaptureTarget = target;
      this._capturedPointerId = pointerId;
    } catch {
      // Synthetic or inactive pointers throw — fall back to the uncaptured path.
    }
  }

  /**
   * Handle pointer down events for hold detection
   *
   * Only the primary button and primary contact can start a card gesture, and
   * one already-active pointer keeps ownership until up/cancel. A right-click
   * still delivers `pointerdown` with `button === 2`; a second touch arrives
   * with `isPrimary === false`. Accepting either armed or transferred the hold
   * to an input that was not the gesture the user began. Touch and pen primary
   * contacts report `button === 0`; unit stubs may omit either field.
   *
   * This is also the one moment the targets are known. The capture below retargets every
   * later event of the gesture, the click included, to `ha-card`, so the event the pointer
   * landed on, or the day and in a grid's time area the hour, is read from this
   * pointer-down's path and position and held until pointer-up. A press arms only when it
   * could end in something: an action of the card's own, the event's own, a day whose tap
   * runs something, or a swipe. So turning any of them on changes nothing about a press anywhere
   * else.
   */
  private _handlePointerDown(ev: PointerEvent) {
    // The ripple follows every press that reaches `ha-card`, whatever the card makes of it.
    this._rippleRelease.pressed(ev);
    StrokeRelease.releasesStroke(ev);
    // A second contact while a new event is drawn has thrown it away already
    // (`_edits._draftSecondContact`), and is no new gesture of its own.
    if (this._edits.heldDraft && ev.pointerId !== this._activePointerId) return;
    if (typeof ev.button === 'number' && ev.button !== 0) {
      return;
    }
    // The last gesture's click has had its chance, whatever this press lands on: an opened day may
    // have kept that click to itself (`press-focus.ts` › `guardPress`).
    if (this._activePointerId === null) this._derivedClick = null;
    if (
      ev.pointerType === 'touch' &&
      Activation.startsOnDate(this._pathOf(ev) ?? [], ev.currentTarget, true)
    ) {
      this._headingTouched = performance.now();
    }
    // A press on a link in an event's row is the link's: the browser follows it, so it is no
    // tap or hold on anything of the card's, and arms only for a swipe, which a finger may
    // start anywhere on the days.
    const press = this._pressPath(ev);
    const path = press?.path;
    // The dates over a single day are buttons, which a finger may swipe over too.
    const onWeek = Activation.startsOnWeek(this._pathOf(ev) ?? [], ev.currentTarget);
    const onMore = Activation.startsOnMore(this._pathOf(ev) ?? [], ev.currentTarget);
    const onLink = onWeek || onMore || this._startsOnRowLink(ev, path);
    let tapTarget = onLink ? undefined : this._eventTapAt(ev, path);
    // A narrow month's day selects, and so covers whatever its day would otherwise do.
    let monthPick = onLink || tapTarget ? undefined : this._monthPickAt(ev, path);
    let dayHit = onLink || tapTarget || monthPick ? undefined : this._dayHitAt(ev, path);
    let addContext = onLink ? undefined : this._addContextAt(ev, path);
    // On days that wait for another page, a press on an event or a day is nothing. It may swipe.
    const stale = this._pages.drawsOtherPage && !!(tapTarget || monthPick || dayHit || addContext);
    if (stale) tapTarget = monthPick = dayHit = addContext = undefined;
    // Among a narrow month's Day List rows, where a tap on the day runs something, a press that
    // missed every row is nothing: neither the day's tap nor the card's in its place (backlog
    // item 603).
    const amongRows =
      stale ||
      (!onLink &&
        !tapTarget &&
        !monthPick &&
        !dayHit &&
        !!path &&
        this._daySpaceRuns &&
        Activation.startsAmongRows(path, ev.currentTarget));
    // A press on an event, a day or a link is theirs, so the card's ripple stays still for it
    // from start to end; the stylesheet reads the mark, and the next press anywhere else clears
    // it. A press among a day's rows is the card's own and does nothing, so it is still too.
    (ev.currentTarget as Element | null)?.toggleAttribute?.(
      'data-own-press',
      Boolean(onLink || tapTarget || dayHit || monthPick || amongRows),
    );
    // The week slides under a finger by itself.
    const canSwipe = !onWeek && this._swipe.swipeStartsAt(ev);
    const swipePath = path ?? this._pathOf(ev) ?? [];
    const swipeable = canSwipe && this._swipe.swipesFrom(swipePath);
    const edges =
      canSwipe && ev.pointerType === 'touch' && this._swipe.edgeSwipeAvailable
        ? ScrollEdge.scrollEdges(ev)
        : [];
    const edgeSwipe = ScrollEdge.pullsPastEdge(edges, 1) || ScrollEdge.pullsPastEdge(edges, -1);
    const draftFrom = this._edits.draftAnchorFor(dayHit);
    const moveFrom =
      press?.lifts && !stale
        ? (this._edits.moveFrom(ev, tapTarget, press.path, press.handedTo) ??
          (this._pages.drawsOtherPage ? undefined : this._edits.moveTodoFrom(ev)))
        : undefined;
    // A press where a new event may be drawn has a hold of its own, which draws one, and so does
    // a press on an event or a to-do a drag may move, which lifts it. A to-do is a target of its own,
    // as a link is.
    const holds =
      moveFrom !== undefined ||
      (!onLink && !stale && (draftFrom !== undefined || this._holdRunsFor(tapTarget)));
    // A press arms only when it could end in something: the card's own tap or hold, the
    // event's own, the day under it, or a swipe. Any other press is left wholly to the browser.
    if (
      onLink
        ? !swipeable && !edgeSwipe && !holds
        : !this._hasTapAction &&
          !holds &&
          !tapTarget &&
          !dayHit &&
          !monthPick &&
          !amongRows &&
          !swipeable &&
          !edgeSwipe
    ) {
      return;
    }
    // The one before never ended here, as where what it was on went with the month it turned.
    if (ev.pointerId === this._activePointerId) this._endGesture();
    if (ev.isPrimary === false || this._activePointerId !== null) {
      return;
    }

    this._activePointerId = ev.pointerId;
    this._hearsEndElsewhere(ev);
    this._pointerStart = { x: ev.clientX, y: ev.clientY };
    this._pointerMoved = false;
    this._holdTriggered = false;
    this._pointerTapTarget = tapTarget ?? null;
    this._pointerDayHit = dayHit ?? null;
    this._pointerMonthPick = monthPick ?? null;
    this._pointerAmongRows = amongRows;
    this._pointerAddContext = addContext ?? null;
    this._pointerActionDay = onLink ? null : (this._actionDayAt(ev, path) ?? null);
    this._pointerDayAdd = onLink ? null : (this._dayAddAt(ev, path)?.element ?? null);
    this._pointerHandedTo = press?.handedTo ?? null;
    this._swipe.pointerSwipeable = swipeable;
    this._swipe.pointerSwipesDown = swipeable && this._swipe.swipesDownFrom(swipePath);
    if (edgeSwipe) {
      this._swipe.edgeSwipe = { edges, direction: 0 };
      window.addEventListener('pointerdown', this._swipe.edgeSecondContact, true);
    }
    this._pointerOnLink = onLink;
    this._edits.pressBegan(ev, draftFrom, moveFrom);
    // A new gesture: whatever click the last one owed has had its chance.
    this._derivedClick = null;
    // Not for a link: capture would retarget the click a tap derives to `ha-card`, and the
    // link would never see it. A swipe needs no capture to be followed, and a finger that
    // moved far enough to page derives no click at all.
    if (!onLink) this._captureActivePointer(ev.currentTarget, ev.pointerId);
    // A press that opens a day drawn with a tile shows that tile alone, never a wash (backlog item
    // 1077); one with none to show, as Year's dates, keeps its wash.
    const tileShows =
      dayHit !== undefined &&
      DayTile.tileOf(dayHit.element) !== null &&
      this._dayPressOn(dayHit) === 'open';
    this._washDay(tileShows ? undefined : dayHit);

    // Defensive cleanup for an indicator left by an externally interrupted prior
    // gesture. Ordinary multi-touch never reaches here: the active/primary guard above
    // keeps the first contact's indicator and ownership intact.
    if (this._holdIndicator) {
      Feedback.removeHoldIndicator(this._holdIndicator);
      this._holdIndicator = null;
    }

    // The timer runs only when a hold would run something: the event's own hold, else the
    // card's. Arming it for an action pointer-up would then refuse to run drew a hold indicator
    // for nothing and swallowed the tap with it; a bare `hold_action:` in YAML, which means
    // "nothing on hold", once did exactly that (`_cardActionRuns`).
    if (holds) {
      if (this._holdTimer) {
        clearTimeout(this._holdTimer);
      }

      this._holdTimer = window.setTimeout(() => {
        if (this._activePointerId === ev.pointerId) {
          this._holdTriggered = true;
          // The hold indicator is a hold's feedback; the day's wash promised a tap.
          this._washDay(undefined);

          // The slot's own hold: the draft is its feedback, under the finger.
          if (this._edits.pointerDraftFrom) {
            this._edits.startDraft();
            return;
          }

          // An event's that a drag may move: it lifts, under the finger. Lifted and let go where
          // it was, it runs what the press would on an event that cannot move: the hold where
          // one runs, else the tap (`_handlePointerUp`). A to-do lifts as well.
          if (this._edits.heldMove) {
            this._edits.startMove();
            return;
          }

          if (this._holdIndicator) {
            Feedback.removeHoldIndicator(this._holdIndicator);
            this._holdIndicator = null;
          }

          this._holdIndicator = Feedback.createHoldIndicator(
            ev,
            this.config,
            this.renderRoot.querySelector('ha-card'),
          );
        }
      }, Constants.TIMING.HOLD_THRESHOLD);
    }
  }

  /**
   * A `touchend` reaching `ha-card`, which ends the ripple's press (`_rippleRelease` notes it),
   * and the lifting finger's is refused while it opens the popover or the overlay
   * (`_swallowTouchEnd`).
   */
  private readonly _handleTouchEnd = (ev: TouchEvent): void => {
    this._rippleRelease.heard();
    this._swallowTouchEnd(ev);
  };

  /**
   * Refuses the `touchend` of a finger that just opened the popover or the overlay, for a moment:
   * the mouse events and the click a browser derives from a touch arrive where it lifted, on the
   * panel now, and would act on whatever is there: a popover's field, or an event on the
   * overlay's card, opening its details. Each panel guards itself as well (`_ghostGuard`), for a
   * browser that sends `touchend` before the pointer-up that opens it.
   *
   * Only a `touchend` that can be refused spends the moment. The ripple's own
   * (`RippleRelease`), sent a task after the pointer-up where none has come yet, cannot be, and
   * the finger's may still follow it: a browser runs input ahead of timers, but need not.
   */
  private readonly _swallowTouchEnd = (ev: TouchEvent): void => {
    if (!ev.cancelable || Date.now() > this._swallowTouchEndUntil) return;
    this._swallowTouchEndUntil = 0;
    ev.preventDefault();
  };

  /**
   * Refuses native scrolling during event drawing/moving and for a fresh outward swipe at a
   * horizontal scroll edge. Only those layouts bind a non-passive listener.
   */
  private readonly _touchMove = {
    handleEvent: (ev: TouchEvent): void => {
      if (this._edits.drawingPress) {
        if (ev.cancelable) ev.preventDefault();
        return;
      }
      const edge = this._swipe.edgeSwipe;
      const start = this._pointerStart;
      if (!edge || !start) return;
      if (!ev.cancelable || ev.touches.length !== 1 || !this._swipe.edgeSwipeAvailable) {
        this._swipe.clearEdgeSwipe();
        return;
      }
      const dx = ev.touches[0].clientX - start.x;
      const dy = ev.touches[0].clientY - start.y;
      const sideways = Math.abs(dx) >= Constants.UI.SWIPE_MIN_SLOPE_RATIO * Math.abs(dy);
      if (!edge.direction) {
        // Take the first clear outward move or leave this gesture to native scrolling.
        if (Math.hypot(dx, dy) <= 4) return;
        if (this._holdTriggered || !sideways || !ScrollEdge.pullsPastEdge(edge.edges, dx)) {
          this._swipe.clearEdgeSwipe();
          return;
        }
        edge.direction = dx < 0 ? -1 : 1;
      } else if (!sideways || edge.direction !== Math.sign(dx)) {
        this._swipe.clearEdgeSwipe();
        this._swipe.springBackSwipe();
        return;
      }
      ev.preventDefault();
    },
    passive: false,
  };

  /**
   * Says something: the one way every message of the card's goes (`rendering/notice.ts`).
   *
   * It is drawn in the card, or in the one that opened full size where this one has left the page
   * with it. Home Assistant's own notification stands in while the dialogs' file, which draws it, is
   * missing or not there yet, in a browser that can't draw it, and for a card that has left the page.
   *
   * @param notice - What to say
   * @param left - What is left of its time, for one that was said already
   */
  private _notify(notice: Notice, left?: number): void {
    if (!this.isConnected && this.overlayFrame?.tell) {
      return this.overlayFrame.tell(notice, left);
    }
    const { text, action, event, moved, movedTodo, holds } = notice;
    // An event or a to-do is named, and its Undo offered, for as long as the card would.
    const names = () =>
      (!moved || this._edits.offersMove(moved.event)) &&
      (movedTodo === undefined || this._todos?.offersMove?.(this._todoHost, movedTodo) === true);
    const allows = () => (!holds || holds()) && (!(event || action) || names());
    if (!allows()) return;
    const host: NoticeHost = {
      card: this,
      dark: this._panelsDark(),
      language: this.effectiveLanguage,
      allows,
      box: moved
        ? this._edits.whereabouts(moved.key)
        : movedTodo === undefined
          ? undefined
          : this._edits.todoWhereabouts(movedTodo),
      tell: (again, rest) => this._notify(again, rest),
      takeFocus: () => this._takeFocusBack(),
    };
    const time = left ?? noticeTime(notice);
    if (this.isConnected && DialogsLoader.dialogsNow()?.showNotice(host, notice, time)) return;
    const notification = new Event('hass-notification', { bubbles: true, composed: true });
    (notification as Event & { detail?: unknown }).detail = {
      message: text,
      ...(action && { action: { text: action.text, action: () => allows() && action.run() } }),
      // Home Assistant's own time is the shortest it takes.
      ...(time > Constants.TIMING.NOTICE_SHORTEST && { duration: time }),
    };
    const here = this.isConnected ? this : document.querySelector('home-assistant');
    (here ?? this).dispatchEvent(notification);
  }

  /** What the card says the open lists took, until it isn't true or its time is up. */
  private _listsLine: { readonly took: LeftToLists; readonly holds: () => boolean } | undefined;

  /**
   * Says so once the card is drawn beside them, and takes it back as soon as closing them wouldn't
   * bring it back: asked only while the message stands, since Grid fits its days for the answer.
   */
  private _sayWhatListsTook(): void {
    const took = this._modes.modeLeftToLists();
    if (took) {
      // A card that left the page has no lists to close, and its opener's are its own.
      const holds = () => this.isConnected && this._listsLine?.holds === holds;
      this._listsLine = { took, holds };
      this._notify({ text: this._modes.listsOver(took), holds });
      return;
    }
    const line = this._listsLine;
    if (!line) return;
    const said = this.renderRoot.querySelector<CardNotice>(DialogNames.NOTICE_TAG)?.says;
    if (said?.holds !== line.holds || !this._modes.comesBack(line.took)) {
      this._listsLine = undefined;
    }
  }

  /**
   * Refuses the browser's own text selection and drag while a press is on an event a drag may
   * move, which would otherwise take the pointer from the card.
   */
  private readonly _refuseNativeDrag = (ev: Event): void => {
    if (this._edits.heldMove && ev.cancelable) ev.preventDefault();
  };

  /**
   * Whether a press began on a link drawn in an event's row (`open_links`). See
   * `_pointerOnLink` for what such a press may still do.
   *
   * @param ev - A pointer-down on `ha-card`
   * @param path - The path the press is read from (`_pressPath`)
   * @returns True when the press is the link's
   */
  private _startsOnRowLink(
    ev: PointerEvent,
    path: ReadonlyArray<EventTarget> | undefined,
  ): boolean {
    if (!path) return false;
    return Activation.startsOnRowLink(path, ev.currentTarget);
  }

  /**
   * Whether a hold on a press's target runs something: an event's own hold where it has one,
   * else the card's `hold_action`.
   *
   * @param tapTarget - The event the press landed on, if any
   * @returns Whether a hold would run an action
   */
  private _holdRunsFor(tapTarget: Activation.EventTapHit | undefined | null): boolean {
    return (tapTarget != null && this._eventHoldRuns) || this._hasHoldAction;
  }

  /**
   * The day a press landed on, and in a grid's time area the hour, where a tap there is the day's
   * (`_dayPressOn`). Undefined on an event, which covers its day, and off the days.
   *
   * @param ev - A pointer-down on `ha-card`
   * @param path - The path the press is read from (`_pressPath`)
   * @returns Where the press landed, or undefined
   */
  private _dayHitAt(
    ev: PointerEvent,
    path: ReadonlyArray<EventTarget> | undefined,
  ): Activation.DayHit | undefined {
    if (!path) return undefined;
    const { date, space, hours } = this._dayPresses;
    if (date === 'card' && space === 'card' && hours === 'card' && !this._yearDays) {
      return undefined;
    }
    const hit = Activation.findDayHit(path, ev.currentTarget, { x: ev.clientX, y: ev.clientY });
    if (!hit) return undefined;
    // Where the rest of the day adds, the date is its own words alone.
    const onDate = Activation.startsOnDate(path, ev.currentTarget, space !== 'add');
    const placed = onDate ? { ...hit, date: true } : hit;
    return this._dayPressOn(placed) === 'card' ? undefined : placed;
  }

  /**
   * Whether the card's own `add-event`, on tap or hold, adds a to-do for a press there: in a list's
   * own lane that takes one (`_addTodoInLane`), whether or not a calendar takes new events.
   *
   * @param hit - Where the press landed
   * @returns Whether it does
   */
  private _cardAddsTodoIn(hit: Activation.DayHit | undefined): boolean {
    const adds = (action: Types.ActionConfig | null | undefined) =>
      action?.action === Constants.ADD_EVENT_ACTION;
    if (!adds(this.config.tap_action) && !adds(this.config.hold_action)) return false;
    return this._lanes.laneTakesTodo(hit);
  }

  /**
   * The narrow month day an input event started on, which a tap on it selects. Undefined on any
   * other card, and while the card is being edited.
   *
   * @param ev - An input event dispatched to `ha-card` or inside it
   * @param path - The path the press is read from (`_pressPath`)
   * @returns The day's element and its local midnight, or undefined
   */
  private _monthPickAt(
    ev: Event,
    path: ReadonlyArray<EventTarget> | undefined,
  ): { element: EventTarget; timestamp: number } | undefined {
    if (!this._month.drawsNarrowMonth || this._isBeingEdited || !path) return undefined;
    return Activation.findMonthPick(path, ev.currentTarget);
  }

  /**
   * The day a press landed on, events walked past, for the card's own `overlay` action, which opens
   * the card full size on that day, and its `add-event`, which adds on it where `_addContextAt`
   * finds none: read only while `tap_action` or `hold_action` is one of them, so a tap on Thursday
   * in a month is Thursday's, an event's line a wide month lays across the week included
   * (`Activation.monthDayAt`). A press on no day is the date in view's.
   *
   * @param ev - A pointer-down on `ha-card`, or a key's stand-in for one
   * @param path - The path the press is read from (`_pressPath`)
   * @returns The day's local midnight, or undefined
   */
  private _actionDayAt(
    ev: PressSpot,
    path: ReadonlyArray<EventTarget> | undefined,
  ): number | undefined {
    const reads = (action: Types.ActionConfig | null | undefined) =>
      action?.action === Constants.OVERLAY_ACTION || action?.action === Constants.ADD_EVENT_ACTION;
    if (!path || (!reads(this.config.tap_action) && !reads(this.config.hold_action))) {
      return undefined;
    }
    const at = { x: ev.clientX, y: ev.clientY };
    return (
      Activation.findDayHit(path, ev.currentTarget, at, true)?.timestamp ??
      Activation.monthDayAt(path, ev.currentTarget, at)
    );
  }

  /**
   * Where a press landed, events walked past, for the card's own `add-event` action: read only
   * while `tap_action` or `hold_action` is `add-event`, so a hold on an event on Thursday adds
   * on Thursday, or a to-do due on it where only a list can take one.
   *
   * @param ev - A pointer-down on `ha-card`, or a key's stand-in for one
   * @param path - The path the press is read from (`_pressPath`)
   * @returns Where the press landed, or undefined
   */
  private _addContextAt(
    ev: PressSpot,
    path: ReadonlyArray<EventTarget> | undefined,
  ): Activation.DayHit | undefined {
    const adds = (action: Types.ActionConfig | null | undefined) =>
      action?.action === Constants.ADD_EVENT_ACTION;
    if (!adds(this.config.tap_action) && !adds(this.config.hold_action)) return undefined;
    if (!path || !this._addsOnDay) return undefined;
    const at = { x: ev.clientX, y: ev.clientY };
    return Activation.findDayHit(path, ev.currentTarget, at, true);
  }

  /**
   * The day's add button an input event started on, while there are any.
   *
   * @param ev - An input event dispatched to `ha-card` or inside it
   * @param path - The path to read, where not the event's own (`_pressPath`)
   * @returns The button and its day, or undefined
   */
  private _dayAddAt(
    ev: Event,
    path: ReadonlyArray<EventTarget> | undefined = this._pathOf(ev),
  ): { element: EventTarget; timestamp: number } | undefined {
    if (!path || this._dayPresses.date === 'card') return undefined;
    return Activation.findDayAdd(path, ev.currentTarget);
  }

  /**
   * Washes the day a press is on, where its tap runs: the date or header, and in a grid's time
   * area the hour a tap there adds at, or hands to another action. Through an attribute and two
   * custom properties on the day's own element, so the grid's structure observers, which watch
   * elements come and go, see nothing. Undefined unwashes the day washed last.
   *
   * @param hit - The day to wash, or undefined for none
   */
  private _washDay(hit: Activation.DayHit | undefined): void {
    const previous = this._washedDay;
    if (previous) {
      previous.removeAttribute('data-add-pressed');
      if (previous instanceof HTMLElement) {
        previous.style.removeProperty('--calendar-card-add-hour-top');
        previous.style.removeProperty('--calendar-card-add-hour-height');
      }
      this._washedDay = null;
    }
    if (!hit) return;

    hit.element.setAttribute('data-add-pressed', '');
    if (hit.minute !== undefined && hit.band && hit.element instanceof HTMLElement) {
      const { topPct, heightPct } = Activation.spanPct(hit.minute, hit.minute + 60, hit.band);
      hit.element.style.setProperty('--calendar-card-add-hour-top', `${topPct}%`);
      hit.element.style.setProperty('--calendar-card-add-hour-height', `${heightPct}%`);
    }
    this._washedDay = hit.element;
  }

  /**
   * Cancel a pending card gesture once it becomes a scroll or drag.
   *
   * Movement after the hold threshold has already fired does not cancel the
   * hold: the indicator is the user's confirmation that the long-press landed,
   * and a few pixels of slip while lifting is normal on touch. Only motion
   * before that threshold turns the gesture into a drag.
   *
   * A gesture that may become a swipe keeps being followed past that point, and its days
   * follow the finger (`_swipe.nudgeSwipe`).
   */
  private _handlePointerMove(ev: PointerEvent) {
    if (ev.pointerId !== this._activePointerId || !this._pointerStart) return;
    if (this._edits.drawingPress) {
      this._edits.follow(ev);
      return;
    }
    if (this._holdTriggered) return;

    const deltaX = ev.clientX - this._pointerStart.x;
    const deltaY = ev.clientY - this._pointerStart.y;
    if (!this._pointerMoved) {
      if (Math.hypot(deltaX, deltaY) <= Constants.UI.POINTER_MOVE_TOLERANCE) {
        return;
      }

      // A mouse dragging an event a drag may move moves it at once, as Calendar on macOS does.
      // Moved, it is no tap, and no hold either, since the mouse never held still for one.
      if (this._edits.heldMove && ev.pointerType === 'mouse') {
        if (this._holdTimer) {
          clearTimeout(this._holdTimer);
          this._holdTimer = null;
        }
        this._pointerMoved = true;
        this._edits.startMove();
        this._edits.follow(ev);
        return;
      }

      // A mouse never swipes or scrolls the card, so where a hold would draw a new event, a
      // drag draws it at once, as Calendar on macOS does. Touch and pen hold first.
      if (this._edits.pointerDraftFrom && ev.pointerType === 'mouse') {
        if (this._holdTimer) {
          clearTimeout(this._holdTimer);
          this._holdTimer = null;
        }
        this._holdTriggered = true;
        this._washDay(undefined);
        this._edits.startDraft();
        this._edits.follow(ev);
        return;
      }

      this._pointerMoved = true;
      // A moved press is never a tap, so it adds nothing.
      this._washDay(undefined);

      if (this._holdTimer) {
        clearTimeout(this._holdTimer);
        this._holdTimer = null;
      }

      if (this._holdIndicator) {
        Feedback.removeHoldIndicator(this._holdIndicator);
        this._holdIndicator = null;
      }
    }

    if (
      this._swipe.pointerSwipeable ||
      (deltaX !== 0 && this._swipe.edgeSwipe?.direction === Math.sign(deltaX))
    ) {
      this._swipe.nudgeSwipe(deltaX, deltaY);
    }
  }

  /**
   * Handle pointer up events to execute actions
   *
   * Only the primary button ends a card gesture. Mice share one `pointerId`
   * across buttons, so a right-button release arrives with the same id as the
   * left-button press that armed the hold. Without this guard that release
   * fired `hold_action`/`tap_action` and cleared state while the primary
   * button was still down. Touch and pen primary contacts report `button === 0`;
   * unit stubs may omit the field entirely.
   *
   * A hold, an event's tap, a day's and the card's all need a pointer that stayed put. A
   * gesture that moved, held nothing and could swipe ends as a swipe instead, which pages the
   * card when it went far enough and mostly sideways (`_swipe.swipeEnded`).
   */
  private _handlePointerUp(ev: PointerEvent) {
    this._rippleRelease.lifted(ev);
    if (ev.pointerId !== this._activePointerId) return;
    if (typeof ev.button === 'number' && ev.button !== 0) return;
    this._edits.lifting = ev.pointerType;

    if (this._holdTimer) {
      clearTimeout(this._holdTimer);
      this._holdTimer = null;
    }

    // Every press ends in exactly one of four ways (the gesture model in docs/architecture.md).
    // Held: in a grid, a hold on a slot draws a new event, which the release opens in the
    // popover, and a hold on an event a drag may move lifts it, which the release drops where it
    // is let go; one that never left its place runs the event's hold instead, or its tap where
    // no hold runs, since the hold only lifted it. Otherwise the event's own hold where it has
    // one, else the card's, wherever it landed. Stayed: a tap, run by the innermost target that
    // has one: the event's, else a narrow month day's selection, else the day's where the
    // press was on a day and not on an event, else the card's. Moved: never a tap or a hold on
    // anything; a mouse in a grid draws or moves at once, and otherwise it is a swipe when it can
    // be one. Canceled: `_handlePointerCancel` ends it and runs nothing. A hold cannot fire once
    // the pointer has moved, and movement after it fired only carries what it drew or lifted, so
    // the four never overlap.
    const tapTarget = this._pointerTapTarget;
    const dayHit = this._pointerDayHit;
    // Where the press went down: a pointer that moved after a hold fired still acts on what it
    // held, so the cue belongs there rather than where it was let go. On an event it carries
    // the event's row, for its details to open beside (`_detailsOrigin`); on a day or an empty
    // slot only the point, for it to open right there.
    const pressedAt = this._pointerStart ?? { x: ev.clientX, y: ev.clientY };
    const row = tapTarget ? this._detailsOrigin(tapTarget.element) : undefined;
    const origin: Feedback.PressOrigin = {
      ...pressedAt,
      pointerType: ev.pointerType,
      rect: row?.rect,
      ...(row?.words && { words: row.words }),
    };
    const actions = this._cardActions(this._pointerAddContext, origin, this._pointerActionDay);
    let ranOffEvents = false;
    let onDay = false;
    const drew = this._edits.drawingPress;
    // A release may bring the pointer somewhere new, or find the calendar somewhere else.
    this._edits.follow(ev);
    // Thrown away, here or by the lines above, it runs nothing else: it was never a tap.
    if (drew && !this._edits.draftStillShown()) return;
    const move = this._edits.heldMove?.started ? this._edits.heldMove : null;
    const moved = move ? this._edits.newShown : null;
    const draft = this._edits.heldDraft;
    const drawn = draft ? this._edits.newShown : null;
    // Let go off the calendar, what was drawn or moved is thrown away, as by Escape.
    if (drew && this._edits.isOff) {
      this._dropPress();
      return;
    }
    // Lifted by the hold and let go where it was, on an event whose hold runs nothing: the hold
    // was only there to lift it, so the press ends as a tap, as the same press does in every
    // other layout and on an event a drag may not move.
    const liftedForNothing = move !== null && !move.left && !this._holdRunsFor(tapTarget);
    if (move?.todo && !move.left) {
      // A to-do held and let go where it was opens its details, as a tap on it does.
      this._releasePressFocus();
      move.todo.open();
    } else if (move && moved && move.left) {
      // Let go where it was taken from, it stays; anywhere else it is moved there.
      if (move.blocked) {
        this._notify({ text: Writes.invalidDurationMessage(this.safeHass), failed: true });
      } else if (!GridDraft.sameSpan(moved.times, move.times)) {
        this._releasePressFocus();
        this._edits.dropMove(move, moved, ev);
      }
    } else if (draft && !draft.moved && this._lanes.laneTakesTodo(dayHit)) {
      // A hold let go where it began, in a list's own lane, adds the to-do a tap there adds.
      this._releasePressFocus();
      this._edits.endDraft();
      this._runDayPress('add', dayHit ?? undefined, origin);
    } else if (draft && drawn) {
      // The new event drawn: the popover opens on it, beside its piece under the pointer, and
      // the block stays while it is open. It adds what a tap there would, a to-do too, due where
      // the length drawn starts: in a list's own lane, on that lane's lists.
      Logger.debug('Adding the event drawn');
      const box = draft.under ? this._edits.draftBoxOn(draft.under) : undefined;
      this._releasePressFocus();
      this._openCreateEventDialog(
        drawn.times,
        { x: ev.clientX, y: ev.clientY, pointerType: ev.pointerType, rect: box },
        true,
        drawn.lane,
        this._sharedAdd(
          drawn.times.start,
          draft.anchor.allDay !== true,
          'press',
          this._lanes.laneTodoLists(dayHit),
        ),
      );
      ranOffEvents = true;
    } else if (this._holdTriggered && !liftedForNothing) {
      if (tapTarget && this._eventHoldRuns) {
        this._releasePressFocus(tapTarget.element, ev);
        this._runEventAction(tapTarget.target, 'hold', origin);
      } else if (this._hasHoldAction) {
        Logger.debug('Executing hold action');
        this._releasePressFocus();
        Actions.handleAction(this, this.config, 'hold', actions, this._shownEntries);
      }
    } else if (!this._pointerMoved) {
      if (this._pointerOnLink) {
        // The link's own tap: the browser follows it with the click it derives.
      } else if (tapTarget && this._eventTapRuns) {
        this._releasePressFocus(tapTarget.element, ev);
        this._runEventAction(tapTarget.target, 'tap', origin);
      } else if (this._pointerMonthPick) {
        const { element, timestamp } = this._pointerMonthPick;
        this._month.pressNarrowDay(timestamp, element as HTMLElement, false);
        ranOffEvents = onDay = true;
      } else if (this._pointerAmongRows) {
        // Among a day's rows, a tap that missed every row runs nothing.
      } else if (dayHit && this._dayPressOn(dayHit) !== 'card') {
        this._releasePressFocus();
        this._runDayPress(this._dayPressOn(dayHit), dayHit, origin);
        ranOffEvents = onDay = true;
      } else if (this._hasTapAction) {
        Logger.debug('Executing tap action');
        this._releasePressFocus();
        Actions.handleAction(this, this.config, 'tap', actions, this._shownEntries);
        ranOffEvents = true;
      }
    } else if (this._swipe.pointerSwipeable || this._swipe.edgeSwipe?.direction) {
      const start = this._pointerStart;
      if (start) {
        const dx = ev.clientX - start.x;
        const edge = this._swipe.edgeSwipe?.direction === Math.sign(dx) && dx !== 0;
        if (edge || this._swipe.pointerSwipeable)
          this._swipe.swipeEnded(dx, ev.clientY - start.y, edge);
      }
    }

    // The click a browser derives from this gesture is not a second activation. Guarded for
    // the event or the day's add button the gesture began on, whatever it was, or for no
    // element after a tap elsewhere on the card or a day; a gesture that ran nothing and began
    // off those owes nothing that could act. A press read from under the finger rather than
    // from the event a browser handed it to owes its click by that event, which is what a
    // browser aiming the click at the pointer-down's target names. See `_derivedClick`.
    const owedBy =
      this._pointerHandedTo ??
      (tapTarget
        ? tapTarget.element
        : (this._pointerDayAdd ??
          this._pointerMonthPick?.element ??
          (ranOffEvents ? null : undefined)));
    this._derivedClick =
      owedBy === undefined
        ? null
        : { element: owedBy, deadline: Date.now() + Constants.TIMING.DERIVED_CLICK_WINDOW, onDay };

    this._endGesture();
  }

  /**
   * Leaves no focus in the card after a press by pointer that runs something.
   *
   * A mouse press focuses the button it lands on, an event or a day, or the card itself. Home
   * Assistant gives focus back to whatever held it when one of its dialogs opened, by script,
   * once the dialog closes, and a browser shows a ring for a script's focus that follows the
   * dialog's own keyboard-like focus, so the event or day pressed stayed ringed after its dialog
   * closed, as though it had been reached from the keyboard. Released before the action runs,
   * since Home Assistant notes the focus as it opens the dialog. The keyboard and assistive
   * technology keep their focus, and with it the ring that shows them where they are.
   *
   * A year's trips take no focus of their own, so the day pressed gets it, as it does where the
   * press lists the day: the keyboard goes on from there once the details close.
   *
   * @param event - The event's element, where the press is one on an event
   * @param at - Where on the screen it was
   */
  private _releasePressFocus(event?: EventTarget, at?: PointerEvent): void {
    const focused = this.shadowRoot?.activeElement;
    if (focused instanceof HTMLElement) focused.blur();
    if (at && event instanceof Element && this._yearDays) this._year.yearFocusUnder(event, at);
  }

  /** Hears a finger's end that never comes to the card, until the gesture is over. */
  private _endHeard?: AbortController;

  /**
   * Ends a finger's gesture where its end passes the card by, as what it went down on may leave the card
   * with a month that turns under it. Without that, the next finger would be taken for a second one.
   *
   * @param down - Its pointer-down
   */
  private _hearsEndElsewhere(down: PointerEvent): void {
    this._endHeard?.abort();
    const pressed = down.composedPath?.()[0];
    if (down.pointerType !== 'touch' || !pressed) return;
    this._endHeard = new AbortController();
    const options = { capture: true, signal: this._endHeard.signal };
    const ends = (ev: Event): void => {
      const { pointerId } = ev as PointerEvent;
      if (pointerId !== this._activePointerId || ev.composedPath().includes(this)) return;
      this._endGesture();
    };
    for (const target of new Set([window, pressed])) {
      target.addEventListener('pointerup', ends, options);
      target.addEventListener('pointercancel', ends, options);
    }
  }

  /**
   * Handle pointer cancel events to clean up an aborted gesture
   */
  private _handlePointerCancel(ev: PointerEvent) {
    this._rippleRelease.lifted(ev);
    if (ev.pointerId !== this._activePointerId) {
      return;
    }

    this._endGesture();
  }

  /**
   * Forget the active gesture: its hold timer, its pointer capture, its bookkeeping, its hold
   * indicator and its day's wash, and spring back any days a swipe moved.
   *
   * Leaves `_derivedClick` alone, which outlives the gesture on purpose: pointer-up sets it
   * just before calling this, for the click that follows. The one exception is a press that
   * lifted an event to move it, which guards that event's click however it ends (`_edits.endMove`).
   */
  private _endGesture(): void {
    this._endHeard?.abort();
    if (this._holdTimer) {
      clearTimeout(this._holdTimer);
      this._holdTimer = null;
    }

    this._releaseActivePointerCapture();
    this._activePointerId = null;
    this._pointerStart = null;
    this._pointerMoved = false;
    this._holdTriggered = false;
    this._pointerTapTarget = null;
    this._pointerDayHit = null;
    this._pointerMonthPick = null;
    this._pointerAmongRows = false;
    this._pointerAddContext = null;
    this._pointerActionDay = null;
    this._pointerDayAdd = null;
    this._pointerHandedTo = null;
    this._swipe.pointerSwipeable = this._swipe.pointerSwipesDown = false;
    this._swipe.clearEdgeSwipe();
    this._pointerOnLink = false;
    this._edits.pointerDraftFrom = null;
    this._edits.lifting = null;
    this._edits.endDraft();
    this._edits.endMove();
    if (this.effectiveView === 'grid') this._gridRoom.released();
    this._washDay(undefined);
    this._swipe.springBackSwipe();

    if (this._holdIndicator) {
      Feedback.removeHoldIndicator(this._holdIndicator);
      this._holdIndicator = null;
    }
  }

  /** The contact of a press that ended before it was let go (`_dropPress`), if its click may come. */
  private _dropped: number | null = null;

  /**
   * Ends a press that lost its ground, with none of what it would have run. The browser derives the
   * click from where the contact is let go, which by then may be on something else, so that click is
   * kept from the whole card.
   */
  private _dropPress(): void {
    const contact = this._activePointerId;
    this._endGesture();
    this._refuseClickOf(contact);
  }

  /**
   * Keeps the click a browser derives from a contact's press from the whole card.
   *
   * @param contact - The contact
   */
  private _refuseClickOf(contact: number | null): void {
    this._forgetDropped();
    this._dropped = contact;
    window.addEventListener('click', this._droppedClick, true);
    window.addEventListener('pointerdown', this._forgetDropped, true);
  }

  private readonly _droppedClick = (ev: MouseEvent): void => {
    const contact = (ev as PointerEvent).pointerId ?? this._dropped;
    // A click of no count is a key's or assistive technology's.
    if (ev.detail === 0 || contact !== this._dropped || !ev.composedPath().includes(this)) return;
    this._forgetDropped();
    ev.preventDefault();
    ev.stopImmediatePropagation();
  };

  private readonly _forgetDropped = (): void => {
    if (this._dropped === null) return;
    this._dropped = null;
    window.removeEventListener('click', this._droppedClick, true);
    window.removeEventListener('pointerdown', this._forgetDropped, true);
  };

  /**
   * Geometric leave is not a gesture end while the card still holds capture.
   *
   * `pointerleave` fires when the hit-test leaves the card even though the finger
   * is still down. With capture, move and up keep arriving on the card, so
   * canceling here is what made a post-threshold hold die if the finger slipped
   * a pixel past the edge — the indicator had already confirmed the long-press,
   * then leave wiped it and the outside up never reached the listener. Without
   * capture, leave remains the only cleanup path for a contact that left.
   */
  private _handlePointerLeave(ev: PointerEvent) {
    if (ev.pointerId !== this._activePointerId) {
      return;
    }

    const target = ev.currentTarget;
    if (
      target instanceof Element &&
      this._capturedPointerId === ev.pointerId &&
      target.hasPointerCapture?.(ev.pointerId)
    ) {
      return;
    }

    this._handlePointerCancel(ev);
  }

  /**
   * Capture is what keeps leave from aborting a gesture still in progress. When the
   * browser or another element forcibly releases that capture — OS gesture, scroll
   * takeover, a second setPointerCapture — leave has often already been ignored under
   * the capture assumption, and the matching up may never reach the card. Treat the
   * loss like cancel so the hold indicator and active-pointer bookkeeping cannot stick
   * until the next unrelated down.
   *
   * Our own `releasePointerCapture` on up/cancel also fires this synchronously. That
   * path sets `_releasingPointerCapture` so this handler stays out of the way: the
   * action decision has already run (or cancel already cleaned up), and re-entering
   * cancel mid-up would only thrash state the rest of up is about to clear.
   */
  private _handleLostPointerCapture(ev: PointerEvent) {
    if (this._releasingPointerCapture) {
      return;
    }

    if (ev.pointerId !== this._activePointerId && ev.pointerId !== this._capturedPointerId) {
      return;
    }

    // What a touch went down on holds it until the card takes it, as for a to-do once it is lifted.
    if (this._pointerCaptureTarget && ev.target !== this._pointerCaptureTarget) return;

    this._handlePointerCancel(ev);
  }

  /**
   * Handle keyboard navigation for accessibility
   *
   * The listener is bound on `<ha-card>` and keydown bubbles, so it sees keystrokes aimed
   * at every focusable descendant too. That was harmless while the card had none; the
   * grid's scroll regions carry `tabindex="0"` precisely so a keyboard user can scroll
   * them, and Space is a scroll container's own page-down key. Without the guard, focusing
   * one and pressing Space runs the card's tap action instead of scrolling — so the
   * affordance the tab stop exists to provide is the one thing it cannot do.
   *
   * Every focusable element here lives in this shadow root, so the event is not
   * retargeted and comparing target with currentTarget is exact. A synthetic event with
   * neither set — how the direct-call tests drive this — compares equal and still runs,
   * which is why the pin below dispatches a real bubbling event instead.
   */
  private _handleKeyDown(ev: KeyboardEvent) {
    if (this._day.handleDayKey(ev) || this._visit.handleMonthKey(ev)) return;
    if (this._handleEventKeyDown(ev)) return;
    if (this._month.handleMonthKeyDown(ev) || this._handleGridDateKey(ev)) return;
    if (this._listColumns?.handleColumnsKeyDown(ev) || this._daysRun?.handleKeyDown(ev)) return;
    if (ev.currentTarget != null && ev.target !== ev.currentTarget) return;

    if (ev.key === 'Enter' || ev.key === ' ') {
      // Match pointer-up: default and explicit `tap_action: none` must not activate, and
      // neither must an `add-event` the card cannot run now.
      if (!this._hasTapAction) {
        return;
      }
      ev.preventDefault();
      if (ev.repeat) return;
      Actions.handleAction(
        this,
        this.config,
        'tap',
        this._cardActions(null, originOf(ev.target)),
        this._shownEntries,
      );
    }
  }

  /**
   * The day whose date is the one Tab stop among Grid's: the one focus was on last while it is drawn,
   * else the first.
   *
   * @param days - The days drawn
   * @returns The day's timestamp, as grouped
   */
  private _gridDateStop(days: ReadonlyArray<Types.EventsByDay>): number | undefined {
    // By the day, since a day is stamped with its first event's time as grouped.
    const held = new Date(Activation.dayAddOn(this._focusedInCard()) ?? this._gridDate ?? NaN);
    const stop = days.find((day) => Zone.sameDay(new Date(day.timestamp), held)) ?? days[0];
    return (this._gridDate = stop?.timestamp);
  }

  /**
   * Draws Grid's dates again where focus came to one that is not their Tab stop by another way than
   * the arrows, as after a page turn, so the stop follows it (`_gridDateStop`).
   */
  private _followGridDate(): void {
    const held = this.effectiveView === 'grid' ? this._focusedInCard() : null;
    const due = this._gridDateDue;
    if (due) {
      // A key held down goes on past every day drawn, and its date goes with them from under the focus.
      const from = this._gridDateFrom;
      const isGone =
        !held &&
        from?.isConnected === false &&
        (document.activeElement ?? document.body) === document.body;
      const isOn = isGone || held === from || held?.closest('.grid-container');
      if (!this._gridRun.slides || !isOn) {
        this._gridDateDue = this._gridDateFrom = null;
      } else if (this._gridRun.isThere) {
        this._gridDateDue = this._gridDateFrom = null;
        const isDue = (each: HTMLElement) => {
          const day = Activation.dayAddOn(each);
          return day !== undefined && Zone.sameDay(new Date(day), due);
        };
        const date = seenIn(this.renderRoot, '.grid-head [role="button"]').find(isDue);
        date?.focus({ preventScroll: true });
        if (date) this.requestUpdate();
      } else if (isGone) {
        // No date may be in view until they rest: the days take the keys as a whole, and nothing else.
        const area = this.renderRoot.querySelector<HTMLElement>('.content-container');
        if (area && !area.hasAttribute('tabindex')) area.tabIndex = -1;
        area?.focus({ preventScroll: true });
        this._gridDateFrom = area;
      } else this._gridDateFrom = held;
      return;
    }
    if (held?.getAttribute('tabindex') === '-1' && Activation.dayAddOn(held) !== undefined) {
      this.requestUpdate();
    }
  }

  /**
   * Left and Right on one of Grid's dates move to the next date drawn that way, and bring it into
   * view. Past the last in view days that slide go on by one, whose date takes the focus as they rest;
   * others keep it. Every other key is the browser's, which scrolls the
   * hours with it.
   *
   * @param ev - A keydown bubbling to `ha-card`
   * @returns True when the key was the dates', and was consumed
   */
  private _handleGridDateKey(ev: KeyboardEvent): boolean {
    if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight') return false;
    if (ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.isComposing) return false;
    const isOnWay = this._gridDateDue !== null && ev.target === this._gridDateFrom;
    if (this.effectiveView !== 'grid') return false;
    if (Activation.dayAddOn(ev.target) === undefined && !isOnWay) return false;
    const dates = [
      ...this.renderRoot.querySelectorAll<HTMLElement>('.grid-head [role="button"]'),
    ].filter((each) => Activation.dayAddOn(each) !== undefined && !each.closest('[aria-hidden]'));
    const { slides } = this._gridRun;
    // On the way to another date none drawn may be in view.
    if (!this._gridDateDue && dates.length < (slides ? 1 : 2)) return false;
    ev.preventDefault();
    ev.stopPropagation();
    const step = (ev.key === 'ArrowRight') === this._cardRightToLeft ? -1 : 1;
    const next = dates[dates.indexOf(ev.target as HTMLElement) + step];
    if (slides && (!next || this._gridDateDue)) {
      const from = this._gridDateDue ?? new Date(Activation.dayAddOn(ev.target)!);
      this._gridDateDue = Dates.addDays(from, step);
      this._gridDateFrom = ev.target as Element;
      this._gridRun.showDay(this._gridDateDue);
    } else if (next) {
      next.focus();
      this._scroll.bringAcross(next);
      // The stop follows focus as the days are drawn again (`_gridDateStop`).
      this.requestUpdate();
    }
    return true;
  }

  /**
   * What a focused button of the card's own acts on: an event, or a day's add button.
   *
   * @param node - The key's or click's target
   * @returns The event or the day, or undefined for anything else
   */
  private _keyTargetOn(
    node: EventTarget | null,
  ): { event: Activation.EventTapTarget } | { day: number } | undefined {
    const event = this._eventsActivatable ? Activation.tapTargetOn(node) : undefined;
    if (event) return { event };
    const day = this._dayPresses.date === 'card' ? undefined : Activation.dayAddOn(node);
    return day === undefined ? undefined : { day };
  }

  /**
   * Activates a button of the card's own from the keyboard or assistive technology: an
   * event's own action, or a day's button, which does what a press on the date does. An event runs
   * its tap where it has one, and otherwise its hold; Shift+Enter runs what holding it does.
   *
   * @param target - What the button acts on
   * @param origin - Where the button is, for the cue while the dialog loads
   * @param button - The button itself, which a day's panel opens beside and a hold is read from
   * @param held - Whether the key asks for the hold
   */
  private _activate(
    target: { event: Activation.EventTapTarget } | { day: number },
    origin: Feedback.PressOrigin | undefined,
    button?: EventTarget | null,
    held = false,
  ): void {
    if ('event' in target) {
      if (held && this._holdsEvents) this._holdEventByKey(target.event, origin, button);
      else this._runEventAction(target.event, this._eventTapRuns ? 'tap' : 'hold', origin);
    } else {
      this._runDayPress(this._dayPresses.date, undefined, origin, target.day, button);
    }
  }

  /**
   * Holds an event as a finger on where it starts would, so what the card's hold opens or adds is on
   * the day and in the lane this event is drawn in, a later part of a longer one included.
   *
   * @param target - The event
   * @param origin - Where its button is
   * @param button - The button
   */
  private _holdEventByKey(
    target: Activation.EventTapTarget,
    origin: Feedback.PressOrigin | undefined,
    button?: EventTarget | null,
  ): void {
    const path: Element[] = [];
    for (let at = button instanceof Element ? button : null; at; at = at.parentElement) {
      path.push(at);
    }
    const currentTarget = path.find((each) => each.localName === 'ha-card') ?? null;
    if (!currentTarget) {
      this._runEventHold(target, origin);
      return;
    }
    const box = path[0].getBoundingClientRect();
    const spot = {
      currentTarget,
      clientX: this._cardRightToLeft ? box.right - 1 : box.left + 1,
      clientY: box.top + 1,
    };
    this._runEventHold(
      target,
      origin,
      this._actionDayAt(spot, path),
      this._addContextAt(spot, path),
    );
  }

  /**
   * What a press on a month's cell that opens its day does (backlog item 772), in a wide month from
   * the keyboard or assistive technology, in a narrow one too low for its list from a pointer as
   * well: what a press on the day's number does, the card's own tap included. Where that is nothing,
   * the Day Panel, but for a pointer where the author wrote that a press does nothing.
   *
   * @param date - What a press on the day's number does
   * @param keyboard - Whether a key or assistive technology pressed it
   * @returns What it does; `card` for the card's own tap, undefined for nothing
   */
  private _monthCellPress(date: DayPress, keyboard: boolean): DayPress | undefined {
    // A narrow month too low for its day's list is too low for the day.
    if (date === 'open' && this._month.weeksAlone) return 'panel';
    if (date !== 'card' || this._hasTapAction) return date;
    return keyboard || !('day_tap_action' in this._rawConfig) ? 'panel' : undefined;
  }

  /**
   * A press on a month's cell that opens its day (`_monthCellPress`).
   *
   * @param day - The day's local midnight
   * @param cell - Its cell
   * @param keyboard - Whether a key or assistive technology pressed it
   */
  private _pressMonthCell(day: number, cell: HTMLElement, keyboard: boolean): void {
    if (this._isBeingEdited) return;
    const press = this._yearDays
      ? this._yearDayPress
      : this._monthCellPress(this._dayPresses.date, keyboard);
    if (press === undefined) return;
    // The panel stands for the list the weeks have no room for, so its day is the selected one.
    if (press === 'panel' && this._month.weeksAlone) this._month.selectMonthDay(day);
    if (press !== 'card') this._runDayPress(press, undefined, originOf(cell), day, cell, keyboard);
    else {
      const actions = this._cardActions(null, originOf(cell), day);
      Actions.handleAction(this, this.config, 'tap', actions, this._shownEntries);
    }
  }

  /**
   * Runs what a press on a day does (`_dayPresses`): a press on it where it shows no event, its
   * button from the keyboard, or the day panel's title.
   *
   * `open` and `panel` open the day (`OpenedDayController.pressDay`). `add` opens a new event there
   * (`_addEventAt`). One of Home Assistant's actions goes to Home Assistant with the day's fields
   * filled in (`fillDayAction`): the day, and in a grid's time area the quarter hour pressed, as
   * `add-event` would start a new event there. Nothing runs while the card is being edited.
   *
   * @param press - What it does
   * @param hit - The day the press landed on, if any
   * @param origin - Where the press was, for a new event's popover to open beside
   * @param dayTimestamp - A day to run on with no hit, from a day's button
   * @param button - That button; absent for the Day Panel's +, which opens the add form as the
   *   toolbar's does, in Grid too (spec §10.3)
   * @param keyboard - Whether a key or assistive technology pressed it, as whatever names no hit is
   *   unless it says otherwise. A pointer's press still owes a click, which an opened day keeps off
   *   what it brings under the finger
   */
  private _runDayPress(
    press: DayPress,
    hit: Activation.DayHit | undefined,
    origin?: Feedback.PressOrigin,
    dayTimestamp?: number,
    button?: EventTarget | null,
    keyboard = hit === undefined,
  ): void {
    Logger.debug(`Pressed a day: ${press}`);
    if (press === 'open' || press === 'panel') {
      const day = hit?.timestamp ?? dayTimestamp;
      const anchor = hit?.element ?? button;
      if (day === undefined || !(anchor instanceof HTMLElement)) return;
      // The panel opens under the finger, which would act on it as it lifts. An opened day keeps that
      // off itself, since the finger's end never reaches a card that has drawn over what it touched.
      if (press === 'panel' || !this._day.hasRoomForDay) this._edits.refuseLiftingTouch();
      this._day.pressDay(new Date(day), anchor, press === 'panel', keyboard);
      return;
    }
    const action = this.config.day_tap_action;
    if (press === 'add') {
      if (this._addTodoInLane(hit, origin)) return;
      this._addEventAt(hit, origin, dayTimestamp, hit || button ? 'press' : 'last');
      return;
    }
    if (press !== 'forward' || !action || this._isBeingEdited) return;

    // A narrow month runs on the day it lists, wherever nothing names another, as it adds.
    const timestamp =
      hit?.timestamp ??
      dayTimestamp ??
      (this._month.drawsNarrowMonth ? this._month.monthSelectedDay().getTime() : undefined);
    if (timestamp === undefined) return;

    const filled = DayActions.fillDayAction(
      action,
      DayActions.dayFields(timestamp, hit?.allDay ? undefined : hit?.minute),
    );
    if (!filled) {
      Logger.warn('Not running day tap action: its URL would not open over http or https');
      return;
    }
    Actions.handleDayAction(this, filled, this._shownEntries);
  }

  /**
   * Enter and Space on a focused event or day's add button, taken as a native button takes
   * them: Enter on its keydown, Space on its keyup, and only if focus is still on the element
   * Space went down on. Neither repeats while the key is held, and Space never scrolls the
   * card.
   *
   * Only when the button itself is the key's target. Neither has focusable content, so
   * anything else holding focus inside the card keeps its keys.
   *
   * @param ev - A keydown bubbling to `ha-card`
   * @returns True when the key was the focused button's, and was consumed
   */
  private _handleEventKeyDown(ev: KeyboardEvent): boolean {
    if (ev.key !== 'Enter' && ev.key !== ' ') return false;
    const target = this._keyTargetOn(ev.target);
    if (!target) return false;

    ev.preventDefault();
    ev.stopPropagation();
    if (ev.repeat) return true;

    if (ev.key === 'Enter') {
      this._activate(target, this._keyOrigin(target, ev.target), ev.target, ev.shiftKey);
    } else {
      this._spaceArmedOn = ev.target;
    }
    return true;
  }

  /**
   * Space's keyup on the event, day's add button or month day's cell its keydown armed activates
   * it.
   *
   * @param ev - A keyup bubbling to `ha-card`
   */
  private _handleKeyUp(ev: KeyboardEvent) {
    if (ev.key !== ' ') return;
    const armed = this._spaceArmedOn;
    this._spaceArmedOn = null;

    const cell =
      this.effectiveView === 'month' || this._yearDays
        ? Activation.monthCellOn(ev.target)
        : undefined;
    if (cell !== undefined) {
      if (armed === null || armed !== ev.target) return;
      ev.preventDefault();
      ev.stopPropagation();
      this._month.activateMonthCell(cell, ev.target as HTMLElement, true);
      return;
    }

    const target = this._keyTargetOn(ev.target);
    if (!target || armed === null || armed !== ev.target) return;

    ev.preventDefault();
    ev.stopPropagation();
    this._activate(target, this._keyOrigin(target, ev.target), ev.target);
  }

  /**
   * Says on every event which keys hold it, on a card where a hold runs something beside its tap.
   * Set here, after the draw, since every layout draws its events' buttons itself.
   */
  private _sayHoldKeys(): void {
    const says = this._holdsEvents && this._eventTapRuns;
    if (says || this._saidHoldKeys) Activation.sayHoldKeys(this.renderRoot, says);
    this._saidHoldKeys = says;
  }

  /** Whether the last draw's events said them. */
  private _saidHoldKeys = false;

  /**
   * Where a key's activation opens what it opens: an event's details beside its row
   * (`_detailsOrigin`), a day's add button's popover beside the button.
   *
   * @param target - What the key activates
   * @param node - The element it was pressed on
   * @returns The origin
   */
  private _keyOrigin(
    target: { event: Activation.EventTapTarget } | { day: number },
    node: EventTarget | null,
  ): Feedback.PressOrigin | undefined {
    return 'event' in target ? this._detailsOrigin(node) : originOf(node);
  }

  /**
   * A click on an event or a day's add button: assistive technology's way of activating it,
   * or the echo of a pointer gesture the pointer-up already decided.
   *
   * Assistive technology activates a `role="button"` with a bare `click` and no pointer
   * events, so a click that names one runs it. Unless it is the click the pointer gesture
   * that just ended owes, which names that gesture's event or button, or nothing at all; see
   * `_derivedClick`. A click naming another is not that click: it acts, and leaves the guard
   * for the one still owed. Either way a click the button owns stops here, as a click on a
   * native button would be the button's and not its container's.
   *
   * @param ev - A click bubbling to `ha-card`
   */
  private _handleClick(ev: MouseEvent) {
    this._rippleRelease.heard();
    const eventHit = this._eventTapAt(ev);
    const dayHit = eventHit ? undefined : this._dayAddAt(ev);
    const pickHit = eventHit || dayHit ? undefined : this._monthPickAt(ev, this._pathOf(ev));
    // A wide month day's cell, clicked by assistive technology alone, which says so with a click
    // of no count: a pointer's press on its empty space is the day's (`day_tap_action`), decided
    // at pointer-up, and never opens its panel.
    const cellHit =
      eventHit || dayHit || pickHit || ev.detail !== 0 ? undefined : this._wideMonthCellAt(ev);
    const owed = this._derivedClick;
    if (owed && Date.now() > owed.deadline) this._derivedClick = null;

    const element =
      eventHit?.element ?? dayHit?.element ?? pickHit?.element ?? cellHit?.element ?? null;
    if (this._derivedClick && (element === null || element === this._derivedClick.element)) {
      const { onDay } = this._derivedClick;
      this._derivedClick = null;
      if (element || onDay) ev.stopPropagation();
      if (onDay) ev.preventDefault();
      return;
    }

    if (!element) return;
    ev.stopPropagation();
    if (eventHit) {
      this._activate({ event: eventHit.target }, this._detailsOrigin(eventHit.element));
    } else if (dayHit) {
      this._activate({ day: dayHit.timestamp }, originOf(dayHit.element), dayHit.element);
    } else if (pickHit) {
      this._month.pressNarrowDay(
        pickHit.timestamp,
        pickHit.element as HTMLElement,
        ev.detail === 0,
      );
    } else if (cellHit) {
      this._month.activateMonthCell(cellHit.timestamp, cellHit.element);
    }
  }

  /**
   * The wide month day's cell a click names itself, rather than anything drawn on it.
   *
   * @param ev - A click bubbling to `ha-card`
   * @returns The cell and its day, or undefined
   */
  private _wideMonthCellAt(
    ev: MouseEvent,
  ): { element: HTMLElement; timestamp: number } | undefined {
    const hasCells = this._yearDays || (this.effectiveView === 'month' && !this._month.monthNarrow);
    if (!hasCells || this._isBeingEdited) return;
    const target = ev.composedPath()[0];
    const timestamp = Activation.monthCellOn(target);
    return timestamp === undefined || !(target instanceof HTMLElement)
      ? undefined
      : { element: target, timestamp };
  }

  //-----------------------------------------------------------------------------
  // PUBLIC METHODS
  //-----------------------------------------------------------------------------

  /**
   * Handle configuration updates from Home Assistant
   */
  setConfig(config: Partial<Types.Config>): void {
    this.given = { config };
    this._dropWaitingPress?.();
    const wasBlocked = this._futureConfig !== undefined;
    // The card reads every shape up to v8's (`config_version: 8`, backlog items 761, 762).
    if (ShapeV8.shapeOf(config as Readonly<Record<string, unknown>>) === 'future') {
      if (!wasBlocked && this.isConnected) this._stopCard();
      this._futureConfig = { language: config.language };
      this._endFirstPaintWait('todos');
      this._askLanguage();
      this.requestUpdate();
      return;
    }
    this._futureConfig = undefined;
    this._swipe.bodyArrival = undefined;
    this._swipe.stopMotion();
    this._relay.stop();
    if (this._previewChoice !== undefined) this._setPreviewChoice(undefined);
    const previousConfig = this.config;
    const previousInstanceId = this._instanceId;

    for (const message of Config.findDeprecatedKeys(config)) {
      Logger.deprecation(message);
    }
    // Every shape is read as v8's: an older card is upgraded in memory, and nothing is written. From
    // here on `config` is that configuration in the form the views read, its layouts' modes in the
    // four views' blocks and its profiles' calendars and lists flattened into the `entities` and
    // `todo_lists` every reader takes.
    const written = Config.withoutReading(config as Readonly<Record<string, unknown>>);
    const previouslyWritten = JSON.stringify(this._writtenConfig);
    this._writtenConfig = written;
    this._sourcelessRead = false;
    this._upgrade = UpgradeV8.upgrade(written);
    const read = Config.readProfileConfig(RuntimeV8.toRuntime(this._upgrade.config));
    config = read.config as Partial<Types.Config>;
    this._rawConfig = config as Readonly<Record<string, unknown>>;

    // Deep rather than a plain spread: a nested block the user writes partly — a
    // `weather:` naming only `entity:` — must keep the defaults for everything it does
    // not mention, instead of blanking them. `mergeConfig` replaces arrays wholesale, so
    // `entities:` still overwrites rather than merging into the default list.
    const mergedConfig = Config.mergeConfig(
      Config.DEFAULT_CONFIG as unknown as Record<string, unknown>,
      config as Record<string, unknown>,
    ) as unknown as Types.Config;

    this.config = mergedConfig;
    this._listColumns?.release();
    this._listColumns = undefined;
    this._runListColumns();
    // A start date read from the page URL is resolved before anything reads it (`_urlStartDate`).
    this._urlStartDate = StartDate.isUrlAnchored(mergedConfig.start_date)
      ? (mergedConfig.start_date as string)
      : null;
    if (this._urlStartDate !== null) {
      mergedConfig.start_date = this._urlStartDateNow(this._urlStartDate);
    }
    this.config.entities = Config.normalizeEntities(this.config.entities);
    Config.applyProfiles(this.config, read.profiles);
    const todos = TodoConfig.resolveTodoSetup(config, mergedConfig, this.overlayFrame);
    const dropsTodos = this._todoSetup.kind !== 'none' && todos.kind === 'none';
    this._todoSetup = todos;
    // A card that loses its lists draws, stores and adopts nothing of them from here on, and no
    // longer waits for them to draw.
    if (dropsTodos) {
      this._deactivateTodos();
      this._endFirstPaintWait('todos');
    }
    // `view: todos` on a card with lists starts on the To-dos view; the layout underneath is the
    // one a calendar choice returns to. On a card without lists it is a typo like any other.
    if (todos.kind !== 'none') {
      if ((mergedConfig.view as string) === 'todos') mergedConfig.view = todos.returnLayout;
      // In parallel with the calendars' first load; a card without lists never asks.
      if (this.shadowRoot) adoptTodoSeams(this.shadowRoot);
      this._loadTodos();
    }
    // In parallel with both, where `language:` or Home Assistant already names it.
    this._askLanguage();
    Config.normalizeNumericOptions(this.config);
    // What the day line brings where nothing is written, as the editor shows it (`DayLine`).
    Object.assign(this.config, DayLine.rootDefaults(config, this.config, todos));
    // Where the lists put to-dos on the days, a lane starts later by what a ring reaches past an
    // accent bar, which the fits count (`ViewConfig.laneStartRoomPx`). From the configuration as
    // written, before anything resolves it.
    if (todos.kind === 'mixed' && todos.onCalendarDays) {
      Object.assign(this.config, {
        _todoDays: {
          dayLine: {
            list: DayLine.drawsDayLine(config, 'list', todos),
            column: DayLine.drawsDayLine(config, 'column', todos),
          },
          // A full-size card draws its opener's lists, whatever its own `todo_lists` says.
          scale: this.overlayFrame?.todos?.lists
            ? TodoConfig.calendarDayScale(this.overlayFrame.todos.lists, this.config.entities, true)
            : TodoConfig.calendarDayScale(this.config.todo_lists, this.config.entities),
        },
      });
    }
    // Once the card has drawn (`updated`), since nothing drawn waits for it.
    this._report = this.overlayFrame
      ? undefined
      : () => void this._reportConfig(written, todos.kind !== 'none');
    Config.normalizeLengthOptions(this.config);
    ViewConfig.validateView(this.config);
    // Reported once per configuration, rather than by every render that leaves them out.
    for (const entry of Config.undrawableToolbarButtons(this.config)) {
      Logger.warn(
        `Toolbar button left out, as it cannot be drawn as written: ${JSON.stringify(entry)}. ` +
          'Each needs an icon; a name and an entity are text, and a tap_action is an action.',
      );
    }
    // The full-size card reads its opener's profiles, which has reported them.
    if (!this.overlayFrame) {
      for (const entity of Profiles.childrenWithConditions(this.config.profiles)) {
        if (this._ignoredConditions.has(entity)) continue;
        this._ignoredConditions.add(entity);
        Logger.deprecation(
          `${entity}: ignoring its "visibility", which does nothing on a calendar or list inside a ` +
            'profile, so it is shown whenever its profile is. Set the conditions on the profile.',
        );
      }
    }
    // A profile's conditions stand on its calendars; one holding lists alone, or nothing, speaks
    // for itself.
    const conditioned = (this.config._profiles?.profiles ?? []).map((profile) => ({
      entity: profile.calendars[0] ?? profile.lists[0] ?? Profiles.profileKey(profile.id),
      visibility: profile.visibility,
    }));
    for (const entry of [...this.config.entities, ...conditioned]) {
      const unjudged =
        typeof entry === 'string' || !entry.visibility
          ? []
          : Visibility.unjudgedConditions(entry.visibility);
      if (typeof entry === 'string' || unjudged.length === 0) continue;
      const reported = this.overlayFrame ? UNJUDGED_AT_FULL_SIZE : this._unjudgedReported;
      if (reported.has(entry.entity)) continue;
      reported.add(entry.entity);
      Logger.deprecation(
        `${entry.entity}: some of its visibility conditions cannot be judged ` +
          `(${unjudged.join(', ')}) and hide it wherever they would decide. A state or ` +
          'numeric_state condition that waits (for) or templates (value_template) needs ' +
          "entity_id, as Home Assistant's own Visibility editor writes it.",
      );
    }
    if (this.config.time_grid) {
      const start = ViewConfig.resolveTimeGridOption(this.config, 'start_time');
      const end = ViewConfig.resolveTimeGridOption(this.config, 'end_time');
      if (GridUtils.resolveBand(start, end).usedFallback) {
        Logger.warn(
          `Invalid time_grid time range "${start} - ${end}": expected HH:mm bounds with the end after the start ` +
            `(24:00 is allowed for the end). Falling back to ${GridUtils.DEFAULT_BAND_START}-${GridUtils.DEFAULT_BAND_END}.`,
        );
      }
      const nextDay = this.config.time_grid.next_day_at;
      if (
        nextDay !== undefined &&
        !['midnight', 'end_time', '24:00'].includes(nextDay) &&
        ViewConfig.gridNextDayMinute(this.config) === null
      ) {
        Logger.warn(
          `time_grid next_day_at "${nextDay}" does nothing: expected midnight, end_time, or a time in ` +
            `quotes after ${start}, such as '21:00'. Grid goes on to the next day at midnight.`,
        );
      }
      // Read raw rather than through `resolveTimeGridOption`, which returns the value
      // already folded — the point of the message is to name what was written.
      const axisWidth = this.config.time_grid.axis_width;
      if (axisWidth !== undefined && ViewConfig.normalizeAxisWidth(axisWidth).usedFallback) {
        Logger.warn(
          `Invalid time_grid axis_width "${axisWidth}": expected a pixel length such as "128px", or "max-content". ` +
            `Other CSS lengths cannot be reserved before the grid is laid out, so the day columns would be ` +
            `fitted against the wrong axis width. Falling back to "max-content".`,
        );
      }
    }

    // From here on `config` is what the card draws: the author's, with this device's modes.
    const older = ShapeV8.shapeOf(this._writtenConfig) === 'old';
    this._modes.takeAuthored(this.config, this._upgrade.config, older);
    this._ownHeight.configured();
    // Column fitting is hysteretic: it holds the current answer inside a band so
    // the layout does not oscillate. Discarding that state on every setConfig()
    // re-fit the card from scratch, so an edit unrelated to layout could drop a
    // measured column card back to the list view at an unchanged width and leave
    // it there until the next resize. Only seed from a fit that a real
    // measurement produced — the optimistic pre-measurement answer must not.
    const replaced = this._syncDeviceChoice();
    const { idle_return: returns, card_id: id } = this._upgrade.config;
    this._idleReturn.readReturn(
      this.overlayFrame ? undefined : returns,
      typeof id === 'string' ? id : (this._choosing?.key ?? ''),
    );
    if (this.isConnected) this._watchIdle();
    // Any other configuration starts at home, as a reload does. The days on screen stay until
    // home's events are committed, so nothing is drawn under the wrong dates meanwhile.
    if (replaced) {
      this._day.dropDay();
      this._visit.forgetMonth();
    }
    this._modes.settleShown();
    const leftPage = replaced && this._pages.pageRequested !== null;
    if (leftPage) this._pages.requestPage(null);
    if (replaced) {
      // Nor is a day carried or selected at home kept: it would carry on from a configuration
      // it was never chosen under.
      this._pages.carriedDay = null;
      this._month.headingSelection = null;
      this._month.monthSelection = null;
      this._month.monthFocusDay = null;
    }
    const seededFit = ViewConfig.resolveColumnFit(
      this.requestedView,
      this._fitConfig,
      this._measuredWidthPx,
      this._measuredWidthPx === null ? null : this._fitDrawn,
    );

    // The same card told again keeps what its whole width held, the lists open or not. Another one was
    // never fitted to it, nor stood anywhere.
    const { card } = this._fits;
    const cardPx = this._cardWidthPx;
    const isSame = JSON.stringify(written) === previouslyWritten;
    if (!isSame) this._reading.forgetStands();
    const cardFit =
      isSame && card && cardPx !== null
        ? this._fitAt(cardPx, this._measuredWidthPx, card, this._cardFitConfig)
        : null;
    this._takeFit(seededFit, { card: cardFit, beside: null });

    if (this._instanceId !== previousInstanceId) {
      // Failures belong to the query that produced them. Carrying the notice over would name a
      // calendar this card no longer shows; the count starts again by itself (`updateEvents`).
      this._setFailures([]);
    }

    // Compared as loaded, not as configured: a view's own count that leaves the longest one
    // where it was changes what is drawn, never what is fetched, and needs no request. Home's
    // load, which is the one a configuration change asks for.
    const now = new Date();
    const firstDayOfWeek = (config: Types.Config): number =>
      FormatUtils.getFirstDayOfWeek(config.first_day_of_week, this.hass?.locale);
    const configChanged = Config.hasConfigChanged(
      ViewConfig.loadConfig(previousConfig, firstDayOfWeek(previousConfig), true, now),
      ViewConfig.loadConfig(this.config, firstDayOfWeek(this.config), true, now),
    );
    if (wasBlocked) {
      this._languagePending = true;
      if (this.isConnected) this._startCard();
    } else if (configChanged) {
      Logger.debug('Configuration changed, refreshing data');
      // A card configured after it was attached has not had its appear load yet, so it
      // still gets to draw from the cache first.
      this.updateEvents(this._appearLoadPending ? 'navigate' : 'network');
    } else if (Config.hasEntityProcessingChanged(previousConfig, this.config)) {
      // A per-calendar edit that left every entity ID alone. The API request is
      // unchanged, but the decoration derived from it — label, color, filters — is
      // stamped onto each event at fetch time and shadows the live config, so the
      // cached payload has to be run through processing again. `reprocess` never goes
      // to the network for it; without that a color tweak in the editor would either
      // appear to do nothing or, against a calendar that is failing, cost a fetch per
      // keystroke.
      Logger.debug('Per-calendar configuration changed, reprocessing cached data');
      this.updateEvents('reprocess');
    } else if (leftPage) {
      this._pages.loadPage();
    }
    // Once the configuration is whole: resolving it earlier would remember a half-normalized one.
    if (dropsTodos || todos.kind !== 'none') this._reconcileDock();
    if (this.isConnected) this._listenToUrl(this._urlStartDate !== null);
  }

  //-----------------------------------------------------------------------------
  // START DATE FROM THE PAGE URL
  //-----------------------------------------------------------------------------

  /**
   * `start_date` as written where it reads the page URL (`start_date: url`, `url+1`), else null.
   * `config.start_date` holds what it stands for now (`StartDate.resolveUrlStartDate`): the day in
   * `?date=`, or the expression itself, read from today, where the URL names none.
   */
  private _urlStartDate: string | null = null;

  /** The listener for the page URL changing, while the card listens (`_listenToUrl`). */
  private _urlListener: (() => void) | null = null;

  /** The dashboard the card listens under, as `dashboardOf` names it (`_listenToUrl`). */
  private _urlDashboard = '';

  /** The frame a URL change waits for, so a card the change takes off the page acts on nothing. */
  private _urlFrame: number | null = null;

  /** Every unreadable `?date=` reported, so each is reported once. */
  private _urlDatesReported: Set<string> | null = null;

  /** The calendars and lists whose ignored conditions this card has reported, each once. */
  private readonly _ignoredConditions = new Set<string>();

  /**
   * What a `url` start date stands for at the page URL now, reporting a `?date=` it cannot read.
   *
   * @param written - The start date as written, anchored on `url`
   * @returns The start date to use
   */
  private _urlStartDateNow(written: string): string {
    const { startDate, invalid } = StartDate.resolveUrlStartDate(written, window.location.search);
    if (invalid !== undefined && !this._urlDatesReported?.has(invalid)) {
      (this._urlDatesReported ??= new Set()).add(invalid);
      Logger.warn(
        `Ignoring "?${StartDate.URL_DATE_PARAM}=${invalid}" in the page URL: expected a date as ` +
          `YYYY-MM-DD. Reading start_date "${written}" from today instead.`,
      );
    }
    return startDate;
  }

  /** The calendars and lists whose conditions nothing can judge that this card has reported, once. */
  private readonly _unjudgedReported = new Set<string>();

  /**
   * Starts or stops listening for the page URL to change: Home Assistant's own navigation
   * (`location-changed`) and the browser's back and forward (`popstate`). Only a card whose start
   * date reads the URL listens, and only while it is on the page; one put back reads the URL again
   * itself (`_adoptUrlStartDate`), since Home Assistant keeps a view's cards while another view is
   * shown and its `location-changed` comes before it puts them back.
   *
   * @param on - Whether to listen
   */
  private _listenToUrl(on: boolean): void {
    if (on === (this._urlListener !== null)) return;
    if (on) {
      this._urlDashboard = dashboardOf(window.location.pathname);
      this._urlListener = () => this._handleUrlChanged();
      window.addEventListener('location-changed', this._urlListener);
      window.addEventListener('popstate', this._urlListener);
      return;
    }
    window.removeEventListener('location-changed', this._urlListener!);
    window.removeEventListener('popstate', this._urlListener!);
    this._urlListener = null;
    if (this._urlFrame !== null) cancelAnimationFrame(this._urlFrame);
    this._urlFrame = null;
  }

  /**
   * Takes up what the page URL names now. Where the day moved, the card goes home on it and leaves
   * any page, day carried or day selected behind, as after any change to `start_date`. Where the
   * same day is named another way, a URL that names today where the card starts on today for want
   * of one, or the other way round, the card takes the new form, which decides whether its start
   * moves on at midnight, and keeps its page; at home it loads that day again under the new form,
   * as after a configuration changed in place. Nothing happens where the URL stands for the same
   * start date, which is most of the time: every dialog that closes goes back a history entry and
   * fires `popstate` with the URL unchanged.
   *
   * @returns What home wants: `moved` to go home on a new day and load it, `reload` to load the
   *   same day again under its new form, or `none`
   */
  private _adoptUrlStartDate(): 'moved' | 'reload' | 'none' {
    if (this._urlStartDate === null) return 'none';
    const startDate = this._urlStartDateNow(this._urlStartDate);
    const current = String(this.config.start_date ?? '');
    if (startDate === current) return 'none';
    Logger.debug(`Start date from the page URL: ${startDate}`);
    const now = new Date();
    const moved = StartDate.startDayKey(startDate, now) !== StartDate.startDayKey(current, now);
    // A new object, never an edit: a configuration is not changed once it has been resolved.
    this.config = { ...this.config, start_date: startDate };
    this._modes.moveStartDate(startDate);
    this._modes.settleShown();
    // A page's query names its own first day, so only home's moves with the form.
    if (!moved) return this._pages.pageRequested === null ? 'reload' : 'none';
    // The view any motion was drawing to is gone.
    this._swipe.stopMotion();
    this._relay.stop();
    this._day.dropDay();
    if (this._pages.pageRequested !== null) this._pages.requestPage(null);
    this._pages.carriedDay = null;
    this._month.headingSelection = null;
    this._month.monthSelection = null;
    this._month.monthFocusDay = null;
    return 'moved';
  }

  /**
   * The page URL changed while the card is on the page: it loads the day it names now, a frame
   * later. Home Assistant fires `location-changed` before it takes the view being left off the
   * page, so a card on that view would otherwise start on today, and load it, on its way out.
   * Taken off the page by then, it has stopped listening and the frame with it (`_listenToUrl`),
   * and it reads the URL again if it is put back. A URL on another dashboard is not the card's
   * either: Home Assistant can keep the dashboard on the page while the next one loads.
   */
  private _handleUrlChanged(): void {
    if (this._urlFrame !== null) return;
    this._urlFrame = requestAnimationFrame(() => {
      this._urlFrame = null;
      if (dashboardOf(window.location.pathname) !== this._urlDashboard) return;
      const adopted = this._adoptUrlStartDate();
      if (adopted === 'none' || this._todoSetup.kind === 'todo-only') return;
      // A new day draws what is cached for it first, as one appearing; the same day keeps what it
      // draws while it loads, as after a configuration changed in place.
      void this.updateEvents(adopted === 'moved' ? 'navigate' : 'network');
    });
  }

  /** Adopts a width from this dashboard view and configuration, only on the dashboard itself. */
  private _syncSidebarWidthChoice(card: DeviceChoices.ChoosingCard, again = false): boolean {
    if (this._isBeingEdited || this.overlayFrame) return false;
    const none = this._todoSetup.kind === 'none';
    const path = this.ownerDocument.location?.pathname;
    const was = this._sidebarWidthPlace;
    if (none ? !was : !again && was?.card.key === card.key && was.path === path) return false;
    this._sidebarResize?.cancel();
    this._flushSidebarWidth();
    this._sidebarWidthPlace = none ? undefined : { card, path };
    this._storedSidebarWidth = none
      ? undefined
      : DeviceChoices.chosenWidth(DeviceChoices.chosenOn(card)?.choices ?? {}, path);
    return true;
  }

  /** Reports what the configuration gets wrong, until it has. */
  private _report?: () => void;

  /**
   * Has the configuration reported, for somebody who asked for warnings in the console, which a
   * released card prints for nobody else. Asked at every draw: Home Assistant keeps the cards of a
   * dashboard view that is left, so one often stands there from before it was asked for.
   */
  private _reportIfAsked(): void {
    if (!this._report || (askedLogLevel() ?? 0) < LogLevel.WARN) return;
    setTimeout(this._report);
    this._report = undefined;
  }

  /**
   * Says in the console what the configuration gets wrong (`config/v8/report.ts`), which the editor's
   * file does, so that no dashboard loads what only an author reads.
   *
   * @param written - The configuration as written
   * @param hasLists - Whether the card has to-do lists
   */
  private async _reportConfig(
    written: Readonly<Record<string, unknown>>,
    hasLists: boolean,
  ): Promise<void> {
    let why: string;
    try {
      const editor: Partial<typeof Editor> = await CalendarCardPro.loadEditorFile();
      const { EDITOR_VERSION: version = 'unknown', reportConfig } = editor;
      if (version !== Constants.VERSION.CURRENT) {
        why = `it is v${version} and the card v${Constants.VERSION.CURRENT}`;
      } else if (typeof reportConfig !== 'function') {
        why = `it is another build of v${version} than the card`;
      } else {
        reportConfig(written, hasLists);
        return;
      }
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      why = `the card is v${Constants.VERSION.CURRENT}, and it could not be loaded (${detail})`;
    }
    const [file] = editorModuleUrl(import.meta.url).split('?');
    const line =
      `The configuration was not checked, as ${file} does not go with the card: ${why}. Reload the ` +
      'page without its cache; if that does not help, reinstall the card in HACS.';
    // Home Assistant's address is nobody's but its owner's, and a console is posted in public.
    Logger.error(line.replace(/\b[a-z]+:\/\/[^/\s]*/g, ''));
  }

  /** The configuration as Home Assistant last passed it, which `_syncDeviceChoice` reads. */
  private _writtenConfig: Readonly<Record<string, unknown>> = {};

  /** Whether the chips of the profiles that hold nothing were read for this configuration. */
  private _sourcelessRead = false;

  /**
   * Reads this device's choices again once the first `hass` says the card has profiles that hold
   * nothing, whose chips are drawn only where a list takes assignees, which only `hass` can say
   * (`FilterController.sourcelessPeople`): read in `setConfig`, before it, their stored state and their
   * `hidden_by_default` were left out, and the next press would have stored the set without them.
   */
  private _readSourcelessChoices(): void {
    if (this._sourcelessRead || !this.hass || this._configFingerprint === null) return;
    this._sourcelessRead = true;
    if (this._calendarFilter.sourcelessPeople().length === 0) return;
    this._configFingerprint = null;
    this._syncDeviceChoice();
  }

  /**
   * Whether the dashboard around the card is still to be looked at for it: once it is connected and
   * nobody is editing (`_settleChoices`).
   */
  private _pendingSettle = false;

  /** Settles the dashboard once the card has drawn, where nothing depends on it before. */
  private _settleTimer?: ReturnType<typeof setTimeout>;

  /** Whether the card shows what v7 kept for it, which is still to be written down. */
  private _showsOlder = false;

  /** Whether anything on the card is a device's choice: its layout, its filter or its to-dos. */
  private _readsChoices = false;

  /** How often this page had settled a dashboard when the card last read its choices. */
  private _readAt = -1;

  /**
   * Looks at the dashboard around the card, where that is still to be done, and reads the card's
   * choices again where it changed them, or another card on the page did since they were read.
   *
   * @returns Whether it read them again
   */
  private _carryPendingChoice(): boolean {
    if (this._choosing === null || !this.isConnected || this._isBeingEdited) return false;
    const looks = this._pendingSettle;
    if (looks) this._settleChoices(this._choosing);
    // Read before it stood on its dashboard, a card has missed what another there had drafted.
    const missed = looks && DeviceChoices.isDrafted(this._choosing);
    if (!missed && !this._missedChoices) return false;
    this._readChoicesAgain();
    return true;
  }

  /**
   * Has the dashboard this card stands on settled: in this page's memory at once where the card may
   * be one that was edited (`DeviceChoices.draftAround`), and for good once it has drawn
   * (`settleAround`), what v7 kept for the card, which shows by then, with it. A card that finds no
   * dashboard around it keeps its choices until it is edited, as ever.
   *
   * Nothing is written before the card has drawn, since a preview may be told that it is one only
   * after it was put on the page.
   *
   * @param card - The card
   */
  private _settleChoices(card: DeviceChoices.ChoosingCard): void {
    // Asked while the dashboard is edited too, which is when it is noted how old its state is.
    const around = dashboardAround(this, this.given?.config);
    // A card in a stack is told a moment later that it is being edited.
    if (around?.editing) return;
    this._pendingSettle = false;
    // Whoever asked reads the choices next.
    if (around) DeviceChoices.draftAround(around, card, upgradeWritten);
    const unsettled = around !== undefined && DeviceChoices.isUnsettled(around);
    if (unsettled || this._showsOlder || DeviceChoices.leavesOut(card)) {
      this._settleSoon(card, around);
    }
  }

  /**
   * Writes down what the first look at the card left for later, once it has drawn.
   *
   * @param card - The card
   * @param around - The dashboard around it, where it stands on one that is to be settled
   */
  private _settleSoon(
    card: DeviceChoices.ChoosingCard,
    around: DashboardAround | undefined = card.around,
  ): void {
    clearTimeout(this._settleTimer);
    this._settleTimer = setTimeout(() => {
      this._settleTimer = undefined;
      if (this._isBeingEdited || !this.isConnected) {
        this._pendingSettle = true;
        return;
      }
      this._showsOlder = false;
      if (around) DeviceChoices.settleAround(around, upgradeWritten);
      DeviceChoices.carryOlder(card);
      // Only from a card that stands on a dashboard, which nothing but a preview or a pop-up doesn't:
      // any other does without on this page, until somebody chooses something on it.
      if (dashboardAround(this, this.given?.config)) DeviceChoices.forgetLeftOut(card);
    }, SETTLE_DELAY);
  }

  /**
   * Lets go of the dashboard around the card, which left it or turned out to be a preview: nothing
   * drafted of it is read or written for this card any more. It is looked at again once the card is
   * back.
   */
  private _leaveDashboard(): void {
    clearTimeout(this._settleTimer);
    this._settleTimer = undefined;
    if (this._choosing) this._choosing.around = undefined;
    this._pendingSettle = this._readsChoices;
  }

  /**
   * Whether a dashboard was settled since the card read its choices: never for one that reads none,
   * nor for one that shows a choice the storage did not take, which stays until the page goes, nor
   * for one that has been edited since, of which nothing is left to read.
   */
  private get _missedChoices(): boolean {
    return (
      this._readsChoices &&
      !this._holdsChoices &&
      this._readAt !== DeviceChoices.timesSettled() &&
      !(this._choosing && wasEdited(this._choosing.key))
    );
  }

  /** Reads the card's choices again, and fits the layout they bring to the width measured. */
  private _readChoicesAgain(): void {
    this._configFingerprint = null;
    this._syncDeviceChoice();
    if (this._cardWidthPx !== null) this._handleWidthMeasured(this._cardWidthPx);
    this.requestUpdate();
  }

  /**
   * Adopts what this device remembers for a newly set configuration: the view its switcher
   * picked, and the calendars its legend hides.
   *
   * Each half is read for itself, the view only while the switcher is on and the hidden
   * calendars only while the legend is, so a card with a legend and no switcher remembers
   * too. An edited card is recognized as the one it was (`_settleChoices`) and keeps every choice
   * but the one about the setting that was edited. Before it is on the page it can only be found by
   * its configuration, which every card but an edited one is.
   *
   * @returns True when the configuration is a different one from the last
   */
  private _syncDeviceChoice(): boolean {
    const config = this._upgrade.config;
    const key = DeviceChoices.keyOf(config);
    if (this.overlayFrame) return this._adoptOverlayChoice(key, this.overlayFrame);
    const [upgrade, written] = [this._upgrade, this._writtenConfig];
    const card =
      this._choosing?.key === key
        ? this._choosing
        : DeviceChoices.choosingCard(config, () => keysOf(upgrade, written));
    // Only a card that reads the device's choices looks at its dashboard, so one that reads none
    // still touches no storage.
    const reads =
      this._offersLayouts || this._calendarFilter.wantsLegend || this._todoSetup.kind !== 'none';
    this._readsChoices = reads;
    if (card !== this._choosing) this._pendingSettle = reads;
    if (this._pendingSettle && this.isConnected && !this._isBeingEdited) this._settleChoices(card);
    const again = this._configFingerprint === null;
    this._syncSidebarWidthChoice(card, again);
    this._choosing = card;
    if (key === this._configFingerprint) {
      // Its to-dos were read anew, from the start of a wide card.
      this._modes.startTodos(false);
      return false;
    }

    this._configFingerprint = key;
    this._holdsChoices = false;
    this._readAt = DeviceChoices.timesSettled();
    const chosen = reads ? DeviceChoices.chosenOn(card) : undefined;
    const choices = chosen?.choices ?? {};
    this._showsOlder = chosen?.older === true;
    if (this._showsOlder && !this._pendingSettle) this._settleChoices(card);
    this._layoutsOf = { card, full: false };
    this._takeViewChoice(this._offersLayouts ? choices : null);

    // What this device chose for the card's to-dos: its body and its sidebar.
    const setup = this._todoSetup;
    const todo =
      setup.kind === 'none' ? {} : DeviceChoices.chosenTodos(choices, TodoChoice.EAGER_MEMBERS);
    this._todosShown = this._bodyIsTodos(todo.surface);
    // A mixed card starting on To-dos has nothing measured yet: the cold start's height.
    this._todoHold = null;
    this._todoCold = this._todosShown && setup.kind === 'mixed';
    this._storedSidebar = todo.sidebarOpen;
    this._heldSidebarMode = this._heldSidebarList = undefined;
    this._sidebarDecided = false;

    this._calendarFilter.startFromDevice(chosen?.choices);
    return true;
  }

  /**
   * Takes the layout this device last picked for the card, and what its mode menu chose
   * (`_layoutsOf`), where the card still offers them.
   *
   * @param choices - The device's choices on the card, or null where it is not asked
   */
  private _takeViewChoice(choices: Choices | null): void {
    const of = this._layoutsOf;
    const kept =
      of && choices && DeviceChoices.chosenLayouts(of.card, choices, this._layoutsAt(of));
    const picked = this._modes.startFromDevice(kept, this._settledWidth);
    // Beside a start for narrow cards even the author's own layout is a pick, which that start would
    // otherwise take over once the width is known.
    const own = picked === this.config.view && !this._modes.hasNarrowStart;
    this._viewChoice = picked === undefined || own ? null : picked;
  }

  /** Takes who has a lane on this device as it is kept now, where it can be read. */
  private _takeKeptLanes(): undefined {
    const of = this._layoutsOf;
    const kept = of && !this._holdsChoices && DeviceChoices.chosenOn(of.card);
    if (!kept) return;
    const { picks } = DeviceChoices.chosenLayouts(of.card, kept.choices, this._layoutsAt(of));
    this._modes.adoptWho(picks.who);
  }

  /** Where a layout is chosen now, for the setting of the author's that it answers to. */
  private _layoutsAt({ full }: { readonly full: boolean }): DeviceChoices.ChoosingPlace {
    return {
      full,
      narrow: !full && this._modes.startsNarrow,
      modes: this._modes.keepsPicks,
    };
  }

  /**
   * Starts a card with calendars and lists on the To-dos view, or in the calendar, as `narrow` says
   * (`ModesController.decideStart`), where nobody chose either on this device.
   *
   * @param asked - Whether it starts on To-dos, which the view switcher then offers like any start
   * @param goes - Whether the body follows, rather than staying as it is
   */
  private _startOnTodos(asked: boolean, goes: boolean): void {
    const { rawSwitcher } = this._todoSetup;
    const here = !TodoConfig.viewFullSizeOnly(this.config);
    const todos = asked && here;
    this._todoSetup = {
      ...this._todoSetup,
      startsOnTodos: todos,
      reachable: here && (todos || !rawSwitcher || rawSwitcher.includes('todos')),
    };
    if (this._choosing === null || !goes) return;
    const { surface } = DeviceChoices.chosenOn(this._choosing)?.choices ?? {};
    this._todosShown = this._bodyIsTodos(surface?.value);
  }

  /**
   * Whether the card opens on its To-dos view. To-dos picked where a narrow card starts on it is not
   * offered on a wide one whose list leaves it out: that shows its own start, and the choice waits
   * for the narrow card. There a layout picked stands before the To-dos it would start on.
   *
   * @param surface - The body this device chose, if any
   * @returns `true` for To-dos, `false` for the calendar
   */
  private _bodyIsTodos(surface: unknown): boolean {
    const { kind, reachable, startsOnTodos } = this._todoSetup;
    if (kind !== 'mixed') return kind === 'todo-only';
    if (surface === 'calendar') return false;
    if (surface === 'todos' && (reachable || !this._modes.hasNarrowStart)) return true;
    return startsOnTodos && !(this._viewChoice !== null && this._modes.startsNarrow);
  }

  /**
   * What the overlay's card takes for the device's choice: the layout and its modes last chosen in
   * full size, kept beside the card's (`_layoutsOf`), and the calendars the card that opened it
   * hides. Nothing else is read from the device's storage or written to it: `_configFingerprint`
   * stays null.
   *
   * @param fingerprint - The configuration's fingerprint
   * @param frame - The overlay the card is in
   * @returns True when the configuration is a different one from the last
   */
  private _adoptOverlayChoice(fingerprint: string, frame: Overlay.OverlayFrame): boolean {
    if (fingerprint === this._overlayFingerprint) return false;
    this._overlayFingerprint = fingerprint;
    this._configFingerprint = null;
    this._choosing = null;
    // What was last chosen in full size on this device, unless a pressed day opened it, which it
    // always does as it is set up.
    const { card, read = false } = frame.choices ?? {};
    this._layoutsOf = card ? { card, full: true } : null;
    const kept = card && (DeviceChoices.chosenOn(card)?.choices ?? {});
    // On a pressed day it opens as its author set it up, but for who has a lane.
    this._takeViewChoice(kept ? (read ? kept : DeviceChoices.sharedChoices(kept)) : null);
    // The opener's body, where the overlay offers it, else the calendar (spec §8.6), and its
    // sidebar; shown, never stored.
    this._todosShown = frame.todos?.surface === 'todos' && frame.todos.setup.reachable;
    this._storedSidebar = frame.todos?.sidebarOpen;
    this._storedSidebarWidth = frame.todos?.sidebarWidth;
    this._heldSidebarMode = this._heldSidebarList = undefined;
    // The opener's filter and its Only, shown and never stored (backlog item 823).
    this._calendarFilter.startFromFrame(frame);
    return true;
  }

  /**
   * Goes back from the opened day, or from the month opened out of Year, for the full-size dialog,
   * which hears Escape on its frame.
   *
   * @returns Whether either was open
   */
  public leaveOpenedDay(): boolean {
    if (this._day.dayIsOpen) this._day.leaveDay(true);
    else if (this._visit.monthIsOpen) this._visit.leaveMonth(true);
    else return false;
    return true;
  }

  /**
   * Opens the card on a day, as a layout switch carries one to the next layout (`_pages.openOnDate`): a
   * month on the weeks of the month holding it, the day selected, any other layout on the page
   * starting that day; its own home for null. For the overlay's card, before it is attached, so
   * the first load it makes is that page's.
   *
   * @param day - The day, at local midnight, or null
   * @param headingDay - A heading pick to keep, independently of the page's starting day
   * @param opened - Whether that day was open on the card this one opens from, so it is here too,
   *   its way back leading to this card's own view
   * @param read - What is read on that card, which goes before the day
   * @param first - The first day in view there, where its days slide: this card's start with it as well
   */
  public openOn(
    day: Date | null,
    headingDay?: Date,
    opened = false,
    read?: ReadingRow | null,
    first?: Date,
  ): void {
    const slidTo = first && this._gridRun.may ? first : null;
    if (read) {
      this._reading.arrive(read);
      if (slidTo) this._pages.goToPage(slidTo);
      else this._openOnRead(read);
      this._reading.aim();
      return;
    }
    if (slidTo) this._pages.goToPage(slidTo);
    else this._pages.openOnDate(day);
    if (day && this._layoutView === 'year') this._year.yearToDay(day);
    if (headingDay !== undefined) this._pages.keepHeadingDay(headingDay);
    // A Grid of one day shows it already.
    const alone = this.effectiveView === 'grid' && this._drawnGridDays === 1;
    if (day && opened && !alone) this._day.continueDay(day);
  }

  /**
   * Fits the card to its width at once, from a host that knows the width before the card is first
   * drawn: the overlay, whose own stylesheet sizes it. A card on a dashboard waits for its width to
   * settle before fitting its days (`WIDTH_SETTLE_DELAY`), since Home Assistant's sections grid
   * lays it out at a wrong width for a frame first, and until then draws every day it is
   * configured with. Nothing settles the overlay's width later, and its card is drawn in plain view
   * as the overlay grows: waiting, a phone's Grid drew five days for six frames, then two. The
   * measurements that follow find the same width and change nothing.
   *
   * @param widthPx - The card's laid-out width in CSS pixels
   */
  public fitToWidth(widthPx: number): void {
    if (!(widthPx > 0)) return;
    this._syncToolbarLabels(widthPx);
    this._month.syncMonthForm(widthPx, widthPx);
    this._handleWidthMeasured(widthPx, false, true);
  }

  /**
   * What the overlay's card takes of this card's to-dos (`OverlayFrame.todos`): its setup and its
   * device's state, so the full-size card opens as this one shows, and can neither add lists nor
   * widen the lock.
   *
   * @param config - The full-size card's configuration, composed
   * @returns The opener's to-do state
   */
  private _overlayTodos(config: Readonly<Record<string, unknown>>): TodoConfig.OverlayTodos {
    const lists = new Set(this._todoSetup.lists);
    return {
      setup: {
        ...this._todoSetup,
        startsOnTodos: false,
        rawSwitcher: undefined,
        // As the views full size offers say, every one of them where nothing says; its own `view`
        // never starts it there (spec §8.6).
        reachable: ResolveV8.readStarts(config, this._todoSetup.kind).offered.includes('todos'),
      },
      openerCardId: this._todoHost.cardId,
      draftOwner: this._todoHost.draftOwner,
      surface: this._todosShown ? 'todos' : 'calendar',
      // Its left column's state where it docks a sidebar or the viewer chose one; otherwise the
      // overlay decides as a card does.
      ...((this._docked || this._storedSidebar !== undefined) && {
        sidebarOpen: this._sidebarShown,
      }),
      sidebarWidth: this._storedSidebarWidth,
      hiddenLists: [...this._calendarFilter.activeChipChoices].filter((id) => lists.has(id)),
      ...this._todos?.overlayState?.(this._todoHost),
    };
  }

  /**
   * Opens the card full size in the overlay (`rendering/overlay.ts`): its configuration with its
   * `overlay:` block on top (`OverlayV8.composeFullSize`), on the day pressed where a press on a
   * day opened it and otherwise on the date in view, the calendars its legend hides hidden there
   * too. It grows out of the press, as a popover does, or out of
   * the card's middle without one, and starts focus where a press leaves no ring
   * (`OverlayParams.pointer`). A finger or a pen whose lifting opens it lifts onto it: a finger's
   * `touchend` is refused (`_edits.refuseLiftingTouch`), and the overlay swallows what either may still
   * send it (`OverlayParams.lifted`). A click that opens it, the toolbar's button, has nothing left
   * to send. Nothing opens while the card is being edited, nor from the overlay's own card.
   *
   * @param origin - Where the press was, and by what; none for one that came from no press
   * @param dayTimestamp - The day pressed, as any moment of it; none where no day was pressed
   */
  private _openOverlay(origin?: Feedback.PressOrigin, dayTimestamp?: number): void {
    if (this._isBeingEdited || this.overlayFrame) {
      Logger.debug('Not opening the overlay while the card is being edited, or from inside one');
      return;
    }
    const upgraded = this._upgrade.config;
    const config = OverlayV8.composeFullSize(upgraded);
    const page = this._pages.pageRequested;
    const opened = dayTimestamp === undefined && this._day.dayIsOpen;
    // A pressed day opens the way its author set full size up; a day already open is drawn over the
    // layout last chosen there.
    const pressedDay = dayTimestamp !== undefined;
    dayTimestamp ??= this._day.dayDrawn?.getTime();
    const hasHeadingPick = dayTimestamp === undefined && this._month.headingSelection !== null;
    const card = this._choosing;
    const kept = hasHeadingPick && card && DeviceChoices.chosenOn(card);
    const opensIn =
      (kept &&
        DeviceChoices.chosenLayouts(card, kept.choices, {
          full: true,
          modes: Config.resolveToolbar(config).modeButton,
        }).view) ||
      RuntimeV8.openingView(config);
    const sameLayout = hasHeadingPick && opensIn === this.effectiveView;
    const keepPick = sameLayout ? this.effectiveView === 'month' : this._pages.canCarryHeadingDay();
    const headingDay =
      hasHeadingPick && keepPick ? this._month.headingDayOnPage(page, new Date()) : null;
    const openerDay = () =>
      sameLayout
        ? page === null && !this._month.weeksAway
          ? null
          : this._month.weeksAway
            ? this._month.weekOnTop
            : Paging.pageStart(page!)
        : (headingDay ?? this._pages.dateInView());
    const todos = this._todoSetup.kind === 'none' ? undefined : this._overlayTodos(config);
    // What somebody scrolled to goes along, unless a day was pressed or is open.
    const read = dayTimestamp === undefined ? this._reading.row : null;
    const first =
      dayTimestamp === undefined && !opened ? this._gridRun.daysInView?.start : undefined;
    const params: Overlay.OverlayParams = {
      cardTag: this.localName,
      language: this.effectiveLanguage,
      config,
      day: dayTimestamp === undefined ? openerDay() : Dates.startOfDay(new Date(dayTimestamp)),
      ...(headingDay && { headingDay }),
      ...(read && { read }),
      ...(first && { first }),
      ...(card && { choices: { card, read: !pressedDay } }),
      ...(opened && { opened: true }),
      hidden: [...this._calendarFilter.activeChipChoices],
      ...(this._calendarFilter.onlyActive !== null && { only: this._calendarFilter.onlyActive }),
      ...(todos && { todos }),
      ...(this._drawsSidebar && { dockWidth: this.getBoundingClientRect().width }),
      ...(OverlayConfig.overlaySize(upgraded) === 'screen' && { screen: true }),
      label: this.effectiveTitle?.trim() || this._untitledName(config),
      from: origin ?? originOf(this),
      pointer: origin?.pointerType !== undefined,
      lifted: this._edits.lifting === 'touch' || this._edits.lifting === 'pen',
      // Who has a lane is one choice for both, which full size may have changed.
      closed: () => this._takeKeptLanes(),
      tell: (notice, left) => this._notify(notice, left),
    };
    this._edits.refuseLiftingTouch();
    // A press that waited for the dialogs opens what the filter shows by then, as another tab may
    // have changed it meanwhile.
    this._showDialog(DialogNames.OVERLAY_TAG, params, undefined, () => ({
      ...params,
      hidden: [...this._calendarFilter.activeChipChoices],
      only: this._calendarFilter.onlyActive ?? undefined,
      ...(todos && { todos: this._overlayTodos(config) }),
    }));
    Logger.debug(`Opened the overlay in ${String(params.config.view)}`);
  }

  /**
   * What the overlay of a card without a title goes by: its first calendar, or, where the card or
   * the overlay has any visibility condition, the full-size button's name. The overlay is named once,
   * as it opens, and a condition may hide that calendar at any time.
   *
   * @param config - The overlay card's configuration, as written
   * @returns The name, empty for a card without calendars
   */
  private _untitledName(config: Record<string, unknown>): string {
    const conditioned = [this._upgrade.config, config].some((raw) => {
      const read = Config.readProfileConfig(RuntimeV8.toRuntime(raw));
      const entries = read.config.entities as ReadonlyArray<Types.EntityConfig>;
      return [...entries, ...read.profiles.profiles].some((each) => each.visibility);
    });
    if (conditioned) return Localize.getTranslations(this.effectiveLanguage).openFullSize;
    const [first] = this.config.entities;
    const id = typeof first === 'string' ? first : first?.entity;
    return id ? this._calendarName(id) : '';
  }

  /**
   * Fetch fresh events now, ignoring the cache and any request that may have started before
   * a calendar changed.
   *
   * For the moment after a calendar was written to: a request that started before the
   * change may already be carrying the old answer, so this one never joins it, and only the
   * newest response may write the cache. Called with no argument it joins no request at all.
   * Given a write's generation (`EventUtils.advanceWriteGeneration`), it joins a request
   * started since that write, which is how every card refreshing for one write shares one
   * request per calendar set and window.
   *
   * @param afterWrite - The generation of the write this refresh is for
   * @returns Resolves once the new events are committed
   */
  refreshEvents(afterWrite?: number): Promise<void> {
    // A write has every window from before it asked for again by its own count.
    if (afterWrite === undefined) {
      EventUtils.readAnew(EventUtils.calendarEntityIds(this.config.entities));
      this._markHomeStaleIfAway();
    }
    this._month.monthsChanged('reload', afterWrite);
    this._listColumns?.columnsChanged('reload', afterWrite);
    this._daysRun?.columnsChanged('reload', afterWrite);
    this._gridRun.daysChanged('reload', afterWrite);
    return this.updateEvents('reload', afterWrite);
  }

  /**
   * Update calendar events from API or cache. Simplified for card-mod compatibility.
   *
   * | Mode        | Draws the cache                | Asks Home Assistant when                       |
   * | ----------- | ------------------------------ | ---------------------------------------------- |
   * | `navigate`  | anything up to 24 h old, first | nothing cached, cache due, or `refresh_on_navigate` and ≥ 5 s old |
   * | `page`      | anything up to 24 h old, first | nothing cached, or cache due                   |
   * | `cache`     | only if not due                | nothing fresh is cached                        |
   * | `reprocess` | anything up to 24 h old        | nothing is cached at all                       |
   * | `network`   | no                             | always, joining a matching request under way   |
   * | `reload`    | no                             | always, never joining a request from before a write |
   * | `live`      | no                             | as `network`, a calendar without a live subscription only once due |
   *
   * Every mode but `reload` joins a matching request already in flight rather than
   * stopping at the cache. A later call supersedes an earlier one, so a cache read that
   * stopped there would discard a fetch another call had just started. A `reload` given a
   * write's generation joins only a request started since that write; without one it joins
   * none (see `refreshEvents`).
   *
   * A boolean is still accepted: `true` is `network`, `false` is `cache`.
   *
   * Every mode loads the page the date navigation asks for (`_pages.pageRequested`): home from
   * `localStorage`, any other page from the in-memory page store, so paging leaves nothing
   * behind in a store shared with Home Assistant.
   *
   * @param mode How to use the cache and the network
   * @param afterWrite For `reload`, the generation of the write it refreshes for
   */
  async updateEvents(mode: LoadMode | boolean = 'cache', afterWrite?: number): Promise<void> {
    if (this._futureConfig) return;
    const load: LoadMode = mode === true ? 'network' : mode === false ? 'cache' : mode;
    Logger.debug(`Updating events (${load})`);

    // Detached setConfig still reaches here (and the no-hass branch arms a 1.5s
    // retry). connectedCallback re-runs updateEvents on attach; cache hits still
    // reprocess with the current config, so skipping while detached is safe.
    if (!this.isConnected) {
      return;
    }

    // Take a ticket before anything can await. Any call that starts after this one
    // supersedes it, and a superseded response must not touch card state: committing it
    // would draw the previous query's events under the current configuration until the
    // next load. The identity is taken once, below, and carried to the commit, so such a
    // payload is at least never stamped as the current query's.
    const generation = ++this._eventRequestGeneration;
    const isSuperseded = (): boolean => generation !== this._eventRequestGeneration;
    this._pages.dropLoadSoon();
    // A newer request owns the line naming what a load waits for; it names its own, or none.
    this._endWaiting();

    // A retry is only ever armed because `hass` was missing. Now that it is present the
    // retry has nothing left to do, and it would fire 1.5 seconds after the card has
    // already rendered.
    if (this.safeHass && this._initialLoadRetryId) {
      clearTimeout(this._initialLoadRetryId);
      this._initialLoadRetryId = undefined;
    }

    const hass = this.safeHass;
    if (this.config.entities.length === 0) {
      this._releaseLive();
      if (this._refreshTimerId !== undefined) {
        clearTimeout(this._refreshTimerId);
        this._refreshTimerId = undefined;
      }
    }
    if (!hass || !this.config.entities.length) {
      this.isLoading = false;
      if (!hass) {
        if (this._initialLoadRetryId) {
          clearTimeout(this._initialLoadRetryId);
        }
        this._initialLoadRetryId = window.setTimeout(() => {
          this.updateEvents(load, afterWrite);
        }, 1500);
      } else {
        // Nothing to load, and so nothing failing either, and no wider load to draw days for.
        // The page asked for is drawn at once: nothing will arrive to show it, and its days
        // would otherwise stay dimmed, waiting for a load that never comes.
        this._pages.pageShown = this._pages.pageRequested;
        this._pages.loadedWindowShown = null;
        this._setFailures([]);
        this.isInitialLoad = false;
      }
      return;
    }

    const isAppearLoad = load === 'navigate';
    this._appearLoadPending = false;

    const page = this._pages.pageRequested;
    const config = this._pages.loadConfigForPage(page);
    const instanceId = this._pages.instanceIdForPage(page);
    const store: EventUtils.CacheStore = page === null ? 'persistent' : 'page';
    const usesCache = load !== 'network' && load !== 'reload' && load !== 'live';
    // Another query's failures are not this one's (`_failureCountHint`). Asked here rather than
    // where a query changes, because a profile change reaches no code that could reset it.
    if (this._failureCountQuery !== instanceId) {
      this._failureCountHint = 0;
      this._failureCountQuery = instanceId;
    }

    // A reload asks REST for every calendar; their subscriptions, which may still hold the
    // answer from before a write, are closed and opened again after it.
    if (load === 'reload') {
      LiveCalendars.invalidate(hass, EventUtils.liveScope(hass, config).entityIds);
    }

    // Read synchronously, before any await, so a card attached with data on disk draws
    // it on its very first render.
    let snapshot: Types.EventSnapshot | null = null;
    if (usesCache) {
      try {
        snapshot = EventUtils.readEventSnapshot(hass, config, instanceId, store);
      } catch (error) {
        Logger.warn('Could not read cached events:', error);
      }
    }

    const draws =
      snapshot !== null &&
      (load === 'navigate' || load === 'page' || load === 'reprocess' || !snapshot.due);

    if (draws && snapshot) {
      Logger.info(`Drawing ${snapshot.events.length} cached events`);
      this._commitEvents(snapshot, instanceId, page, config);
    } else if (isAppearLoad && this.events.length > 0) {
      // The element itself still holds events from before it was detached. With nothing
      // cached to replace them, they would be drawn under a config they were not fetched
      // for, or beyond the 24-hour bound, until the fetch lands.
      this._dropUndrawableResidentEvents();
    }

    const ageMs = snapshot ? Date.now() - snapshot.fetchedAt : Infinity;
    const savedBlock = this._edits.newShown;
    // A cached draw can supersede the write's reload after its response was cached but before
    // it committed. Ask for an answer this load can commit; a fresh snapshot proves no write
    // generation. If the destination failed, leave its scheduled retry in charge.
    const needsWriteAnswer =
      savedBlock?.writeGeneration !== undefined &&
      !savedBlock.arrived &&
      savedBlock.calendarId !== undefined &&
      !snapshot?.failedEntities.includes(savedBlock.calendarId);
    const needsNetwork =
      !snapshot ||
      snapshot.inFlight ||
      needsWriteAnswer ||
      (load !== 'reprocess' && snapshot.due) ||
      (isAppearLoad &&
        config.refresh_on_navigate === true &&
        snapshot.failedEntities.length === 0 &&
        ageMs >= Constants.CACHE.NAVIGATION_REFETCH_MIN_AGE_SECONDS * 1000);

    if (!needsNetwork && snapshot) {
      this.isLoading = false;
      this._scheduleRefresh(snapshot.nextAttemptAt);
      this._syncLive();
      return;
    }

    try {
      // Every load stages the line naming the calendars it waits for in its first draw, the
      // loading one, hidden until it has waited a while; one found below to hold events on screen
      // drops it before it can be revealed, so only a cold load is ever named.
      this._waitingFor = {
        generation,
        calendars: EventUtils.calendarEntityIds(config.entities),
        since: Date.now(),
      };
      this.isLoading = true;
      // Drawn loading first, except while the first draw waits for its language's file or
      // `todos.js`: the request starts at once then, rather than after the hold (`scheduleUpdate`).
      if (this.hasUpdated || !this._firstPaintHold) await this.updateComplete;
      else await Promise.resolve();

      if (isSuperseded()) {
        Logger.debug('Discarding a superseded event request');
        return;
      }

      // No event drawn on any of these days yet: a first load, a page or a start date not shown
      // before, or a retry after everything failed. Draw each calendar as it answers, so one
      // slow calendar no longer holds back the others. Where an event is drawn on one of them,
      // the day after midnight or a configuration changed in place included, the events drawn
      // stay until every calendar has answered, so none of them vanishes and comes back.
      const cold = this.isInitialLoad || !this._drawsEventOn(page);
      if (!cold) this._waitingFor = null;
      // What the card drew of its last complete load, before this one draws anything: a failing
      // calendar keeps its events from here, not from what a cold load has drawn by then.
      const drawnBefore = this._completeDrawing;
      let result: Types.EventFetchResult;
      try {
        result = await EventUtils.fetchEventData(
          hass,
          config,
          instanceId,
          load === 'reload' || load === 'live' ? load : 'network',
          this._failureCountHint,
          afterWrite,
          store,
          cold || this._isAhead(page, instanceId)
            ? (partial) =>
                this._schedulePartialCommit(partial, instanceId, page, config, generation)
            : undefined,
          cold ? (pending) => this._waitFor(pending, generation) : undefined,
        );
      } finally {
        this._cancelPartialCommit(generation);
        this._endWaiting(generation);
      }

      // A row over the hours of a day on its way in would push them as they move.
      while (this._partWaits) await this._partWaits;

      if (isSuperseded()) {
        Logger.debug('Discarding a superseded event response');
        return;
      }

      const failedEntities = result.failedEntities ?? [];
      if (failedEntities.length > 0) {
        Logger.warn(`Could not load calendar(s): ${failedEntities.join(', ')}`);
      }
      this._failureCountHint = failedEntities.length > 0 ? this._failureCountHint + 1 : 0;

      const eventsMatchCurrentQuery = drawnBefore.instanceId === instanceId;
      // The cache normally carries a failing calendar's last events forward itself. This
      // covers the calendars it cannot, with nothing stored or held in memory for them
      // (`heldEntries` in events.ts), within the same bound, counted from each one's own load:
      // each keeps what the card drew of it at its last complete load for this query, whatever
      // the other calendars answered, and the calendars that answered are drawn as they
      // answered, empty included.
      const mayKeepDrawn =
        failedEntities.length > 0 && drawnBefore.events.length > 0 && eventsMatchCurrentQuery;

      this._commitEvents(
        mayKeepDrawn ? this._keepFailedCalendars(hass, config, result, drawnBefore) : result,
        instanceId,
        page,
        config,
      );
      const shown = this._edits.newShown;
      if (
        shown?.writeGeneration !== undefined &&
        result.writeGeneration !== undefined &&
        result.writeGeneration >= shown.writeGeneration &&
        shown.calendarId &&
        result.answeredCalendars?.includes(shown.calendarId)
      ) {
        this._edits.newArrived(shown);
      }

      this.isLoading = false;
      this._scheduleRefresh(result.nextAttemptAt ?? Date.now() + this._refreshIntervalMs());
      this._syncLive();

      if (failedEntities.length === 0) {
        Logger.info('Event update completed successfully');
      }
    } catch (error) {
      if (isSuperseded()) {
        Logger.debug('Ignoring a failure from a superseded event request');
        return;
      }
      Logger.error('Failed to update events:', error);
      this._failureCountHint += 1;
      this._setFailures(EventUtils.calendarEntityIds(config.entities));
      this._failedAttempt = generation;
      this._pagePartial = false;
      this._pageAhead = false;
      this.isLoading = false;
      this.isInitialLoad = false;
      this._scheduleRefresh(
        Date.now() +
          Math.min(
            Constants.CACHE.RETRY_INITIAL_SECONDS *
              1000 *
              2 ** Math.min(this._failureCountHint - 1, 20),
            this._refreshIntervalMs(),
          ),
      );
      this._syncLive();
    }
  }

  /**
   * Put a loaded set of events on the card.
   *
   * @param result Events and what is known about them
   * @param instanceId Query identity the events were loaded for
   * @param page The page they belong to, null for home; it becomes the page on screen
   * @param loaded The configuration they were loaded with, which names the window
   *   (`_pages.loadedWindowShown`)
   */
  private _commitEvents(
    result: Types.EventFetchResult,
    instanceId: string,
    page: string | null,
    loaded: Types.Config,
  ): void {
    const failedEntities = result.failedEntities ?? [];

    this.events = [...(result.events ?? [])];
    this._pagePartial = false;
    this._pageAhead = false;
    this._eventsInstanceId = instanceId;
    this._pages.pageShown = page;
    this._recordLoadedWindow(loaded, result.window);
    this._heldWhole = failedEntities.length === 0 ? this._wholeKey(loaded) : null;
    this._eventsFetchedAt = result.loadedAt ?? result.fetchedAt ?? Date.now();
    this._drawnRaw = result.raw ?? [];
    this._drawnLoadedAt = result.lastSuccess ?? {};
    this._completeDrawing = {
      instanceId,
      events: this.events,
      raw: this._drawnRaw,
      loadedAt: this._drawnLoadedAt,
      fetchedAt: this._eventsFetchedAt,
    };
    // What is drawn now settles every drift it can; one it cannot is loaded for again.
    this._liveDriftLoaded = '';
    this._setFailures(failedEntities);
    this.isInitialLoad = false;

    if (failedEntities.length === 0) {
      this._lastUpdateTime = Date.now();
      // Healthy data, from the network or from another card's cache entry, ends whatever
      // run of failures this card had counted.
      this._failureCountHint = 0;
    }
  }

  /**
   * Records the window a load was asked for, keeping the record already held where the
   * window is the same, so the drawn configuration it clamps stays the same object.
   *
   * @param loaded The configuration the load was made with
   * @param window The window itself, where the load says it
   */
  private _recordLoadedWindow(
    loaded: Types.Config,
    window?: Types.EventFetchResult['window'],
  ): void {
    const previous = this._pages.loadedWindowShown;
    const spansMonth = ViewConfig.reachesMonth(loaded);
    const range = this._pages.rangeLoaded(loaded, window);
    if (
      previous !== null &&
      previous.startDate === loaded.start_date &&
      previous.days === loaded.days_to_show &&
      previous.spansMonth === spansMonth &&
      +previous.range.start === +range.start
    ) {
      return;
    }
    this._pages.loadedWindowShown = {
      startDate: loaded.start_date,
      days: loaded.days_to_show,
      spansMonth,
      range,
    };
  }

  /**
   * A result with the events the card drew of each calendar that failed in it and that it
   * knows nothing of (`lastSuccess`): those the cache could not carry forward
   * (`fetchRawEvents`). Only theirs: a calendar that answered is drawn as it answered, and one
   * whose last success the cache carried is drawn as the cache holds it, empty included, never
   * twice and never from older events the card still drew of it.
   *
   * They are added as loaded and processed with the result's own, as the cache adds the events
   * it carries, so they are drawn in the order they would be had the calendar answered. They
   * come from the card's last complete load for this query (`drawing`), never from what a cold
   * load has drawn since, which holds only the calendars that answered first. Each calendar is
   * kept for 24 hours from when its own events loaded (`loadedAtOf`), whatever the age of any
   * other calendar drawn, and the result carries that time on, so keeping a calendar again does
   * not make its events any younger. The rule works from what this card drew, so a newer answer
   * only another card saw is not known to it.
   *
   * @param hass Home Assistant instance the result was loaded from
   * @param config The configuration the result was loaded for
   * @param result Events of the calendars that answered, and of failed ones the cache carried
   * @param drawing What the card drew of its last complete load for this query, as it started
   * @returns The result with those events, or the result itself where the card drew none
   */
  private _keepFailedCalendars(
    hass: Types.Hass,
    config: Types.Config,
    result: Types.EventFetchResult,
    drawing: CompleteDrawing,
  ): Types.EventFetchResult {
    const known = result.lastSuccess ?? {};
    const now = Date.now();
    const maxStaleMs = Constants.CACHE.MAX_STALE_HOURS * 60 * 60 * 1000;
    const keptLoadedAt: Record<string, number> = Object.fromEntries(
      (result.failedEntities ?? []).flatMap((entityId) => {
        if (typeof known[entityId] === 'number') return [];
        const loadedAt = loadedAtOf(drawing, entityId);
        return now - loadedAt < maxStaleMs ? [[entityId, loadedAt]] : [];
      }),
    );
    const drawn = drawing.raw.filter(
      (event) => typeof keptLoadedAt[event._entityId ?? ''] === 'number',
    );
    if (drawn.length === 0) return result;

    const names = [...new Set(drawn.map((event) => event._entityId))].join(', ');
    Logger.warn(`Keeping the last events drawn of ${names}, which the cache could not carry`);
    return EventUtils.withAddedEvents(hass, config, result, drawn, keptLoadedAt);
  }

  /**
   * When the events the card draws now of a calendar last loaded successfully (`loadedAtOf`): by
   * its own record (`_drawnLoadedAt`), and for a calendar with none, by the oldest load drawn
   * (`_eventsFetchedAt`).
   *
   * @param entityId The calendar the events belong to
   * @returns Epoch milliseconds
   */
  private _drawnLoadedAtOf(entityId: string | undefined): number {
    return loadedAtOf(
      { loadedAt: this._drawnLoadedAt, fetchedAt: this._eventsFetchedAt },
      entityId,
    );
  }

  /**
   * Draw the calendars of a cold load that have answered so far, in the next task.
   *
   * Calendars still out are simply not drawn yet, and nothing is reported failed until every
   * calendar has answered, a failure named for other dates included: the header keeps its
   * loading spinner, and the full result replaces this one. Neither the cache nor the deadlines
   * move. Nothing is drawn until a calendar has an event this view would show, so the loading
   * state never gives way to a day that only looks empty.
   *
   * @param partial The events of every calendar that has answered
   * @param instanceId Query identity the events were loaded for
   * @param page The page they belong to, null for home
   * @param loaded The configuration they were loaded with, which names the window
   *   (`_pages.loadedWindowShown`)
   * @param generation The request they belong to; a newer one discards them
   */
  private _schedulePartialCommit(
    partial: Types.EventFetchResult,
    instanceId: string,
    page: string | null,
    loaded: Types.Config,
    generation: number,
  ): void {
    // A request a newer one replaced must not take the newer one's place in the queue.
    if (generation !== this._eventRequestGeneration) return;
    // A calendar without events adds nothing, though it may take back what was drawn ahead of it.
    if (!partial.raw?.length && !this._isAhead(page, instanceId)) return;
    const commit = { partial, instanceId, page, loaded, generation };
    this._partialCommit = commit;
    if (this._partialTimer !== null) return;
    const comesIn = this._partWaits;
    if (comesIn) {
      // As the whole answer waits (`updateEvents`), unless that or a later part came meanwhile.
      void comesIn.then(() => {
        if (this._partialCommit === commit)
          this._schedulePartialCommit(partial, instanceId, page, loaded, generation);
      });
      return;
    }

    this._partialTimer = window.setTimeout(() => {
      this._partialTimer = null;
      const pending = this._partialCommit;
      this._partialCommit = null;
      if (!pending || pending.generation !== this._eventRequestGeneration || !this.isConnected) {
        return;
      }
      if (this._isAhead(pending.page, pending.instanceId)) {
        return this._drawPart(this._withDrawnAhead(pending));
      }
      if (!this._partialDrawsAnEvent(pending.partial.events, pending.page)) return;
      this._drawPart(pending);
      // A wider load from the same first day keeps the days drawn until every calendar has
      // answered, since one still out may have events on the days it adds. A load starting
      // elsewhere, the next month above all, is measured against its own window: against the
      // one before, it would draw only the days the two share.
      const shown = this._pages.loadedWindowShown;
      if (
        shown === null ||
        shown.startDate !== pending.loaded.start_date ||
        shown.spansMonth !== ViewConfig.reachesMonth(pending.loaded) ||
        +shown.range.start !==
          +this._pages.rangeLoaded(pending.loaded, pending.partial.window).start
      ) {
        this._recordLoadedWindow(pending.loaded, pending.partial.window);
      }
    }, 0);
  }

  /** Resolves once a view drawn before its events were in has come in, or null where none is on its way. */
  private get _partWaits(): Promise<void> | null {
    return this._day.dayLoads || this._pageAhead ? this._relay.settled : null;
  }

  /** Whether what is drawn is this page, for these calendars, ahead of its own events (`_drawAhead`). */
  private _isAhead(page: string | null, instanceId: string): boolean {
    return (
      this._pageAhead && page === this._pages.pageShown && instanceId === this._eventsInstanceId
    );
  }

  /** A part of a page's events, with what was drawn ahead of it for the calendars still to answer. */
  private _withDrawnAhead(part: PagePart & { readonly loaded: Types.Config }): PagePart {
    const { partial, loaded } = part;
    const hass = this.safeHass;
    if (!hass) return part;
    const answered = partial.lastSuccess ?? {};
    const ahead = this._drawnRaw.filter(({ _entityId: id }) => id && !(id in answered));
    return { ...part, partial: EventUtils.withAddedEvents(hass, loaded, partial, ahead, {}) };
  }

  /** Puts events on the card that are not all of their page. */
  private _drawPart({ partial, instanceId, page }: PagePart): void {
    if (page !== this._pages.pageShown) this._pageAhead = false;
    this.events = [...partial.events];
    this._pagePartial = true;
    this._heldWhole = null;
    this._drawnRaw = partial.raw ?? [];
    this._drawnLoadedAt = partial.lastSuccess ?? {};
    this._eventsInstanceId = instanceId;
    this._pages.pageShown = page;
    this._eventsFetchedAt = partial.fetchedAt;
    this._setFailures([]);
    this.isInitialLoad = false;
  }

  /**
   * Draws the page asked for at once, where its events are still on their way: for whoever comes from
   * Year, who never saw the page Month was on. It holds what the year does, and says of no day that it
   * is empty before its own events are in.
   */
  private _drawAhead(): void {
    const page = this._pages.pageRequested;
    const hass = this.safeHass;
    // A card that only ever showed Year has drawn no page yet, its home page included.
    const isDrawn = page === this._pages.pageShown && !this.isInitialLoad;
    if (!hass || !this.hasUpdated || isDrawn) return;
    const loaded = this._pages.loadConfigForPage(page);
    const { start, days } = this._pages.loadWindow();
    const held = this._year.yearHolds(start, Dates.addDays(start, days));
    // Of a month turned to, the one before holds the weeks they share.
    const raw = held.length > 0 ? held : this._drawnRaw;
    const now = Date.now();
    const none = {
      events: [],
      failedEntities: [],
      lastSuccess: {},
      fetchedAt: now,
      loadedAt: now,
      nextAttemptAt: now,
    };
    this._drawPart({
      partial: EventUtils.withAddedEvents(hass, loaded, none, raw, {}),
      instanceId: this._pages.instanceIdForPage(page),
      page,
    });
    this._recordLoadedWindow(loaded);
    this._pageAhead = true;
  }

  /**
   * Whether a load for a page would replace an event drawn on any of its days, by the render's
   * own test over what it draws now (`_daysOnScreen`, `Render.drawsEvent`).
   *
   * Decided from what is drawn, not from the dates the events were loaded for: an all-day trip
   * or a timed event still running past midnight is drawn beyond the window it was loaded for,
   * and events loaded for a window can be drawn on none of its days after a view switch, a width
   * change, a change to `start_date`, or a snapshot of yesterday drawn for today.
   *
   * The page on screen owns every day it draws. Only a load of another page is held to the days
   * its range names, which are the days a page with the date navigation draws; without it, where
   * the width sheds columns and empty days are not drawn, the days drawn need not be a run.
   *
   * @param page First day of the page loaded, or null for home
   * @returns False when no event is drawn on any day of it, which makes the load cold
   */
  private _drawsEventOn(page: string | null): boolean {
    if (this.events.length === 0) return false;
    let days = this._daysOnScreen(this.groupedEvents, this._pages.pageShown);
    if (page !== this._pages.pageShown) {
      const span = this._daysSpan(page);
      days = days.filter((day) => day.timestamp >= span.from && day.timestamp < span.until);
    }
    return Render.drawsEvent(this.effectiveView, days, this.effectiveConfig);
  }

  /**
   * The days a page draws now, from its first to midnight after its last (`_pages.pageRange`).
   *
   * @param page First day of the page, or null for home
   * @returns Epoch milliseconds
   */
  private _daysSpan(page: string | null): { from: number; until: number } {
    const range = this._pages.pageRange(page);
    return {
      from: range.start.getTime(),
      until: Dates.addDays(range.start, range.days).getTime(),
    };
  }

  /**
   * The days a view draws: column and grid shed days to fit the width, list never does.
   *
   * Only when the width sheds columns; see `visibleDayWindowStart` for which ones stay. With
   * the date navigation the days are the page's, by date: the page the range names and the
   * arrows step by is a run of calendar days, and where empty days are not drawn, a slice by
   * index would hold other days than those.
   *
   * @param days Days grouped for the view
   * @param page The page they belong to, null for home
   * @returns The days drawn
   */
  private _daysOnScreen(days: Types.EventsByDay[], page: string | null): Types.EventsByDay[] {
    if (this._day.dayIsOpen) return days;
    // A layout that pages through weeks draws its page's days, which can be fewer than those
    // loaded for it, and never a day between two windows, but for a Grid that slides through them. A page a change of first weekday left
    // between windows, or across two, draws nothing of the old windows while its replacement
    // loads: none of its days, where it starts between two.
    if (this._pages.turnsByWeek) {
      const window = this._pages.weekWindow();
      const range = this._pages.pageRange(page);
      const offers = (date: Date) => this._gridRun.may || Paging.inWeekWindow(date, window);
      if (!offers(range.start)) return [];
      const from = range.start.getTime();
      const until = Dates.addDays(range.start, range.days).getTime();
      return days.filter(
        (day) => day.timestamp >= from && day.timestamp < until && offers(new Date(day.timestamp)),
      );
    }
    if (this.effectiveView === 'list') return days;

    const count = this._shownColumnCount;
    if (this._pages.wantsNavigation && count > 0 && count < this._pages.viewDays) {
      const range = this._pages.pageRange(page);
      const from = range.start.getTime();
      const until = Dates.addDays(range.start, range.days).getTime();
      return days.filter((day) => day.timestamp >= from && day.timestamp < until);
    }
    if (count <= 0 || count >= days.length) {
      return days;
    }
    const now = this._nextDay.momentForDays(new Date());
    const start = ViewConfig.visibleDayWindowStart(days, count, now);
    return days.slice(start, start + count);
  }

  /**
   * Whether events of a partial load would put at least one event on screen in the view shown,
   * by the render's own test (`Render.drawsEvent`) over the days it draws: ones that ended, that
   * a filter or the legend hides, that fall outside the grid's hours or on a day the width sheds
   * do not.
   *
   * @param events Events of the calendars that have answered
   * @param page The page they belong to, null for home
   * @returns True when drawing them shows an event
   */
  private _partialDrawsAnEvent(events: Types.CalendarEventData[], page: string | null): boolean {
    const shown = events.filter((event) => this._eventShown(event));
    const config = this._pages.drawnConfig(page, this.effectiveView);
    const days = EventUtils.groupEventsByDay(
      shown,
      config,
      this.isExpanded,
      this.effectiveLanguage,
      this.effectiveView,
      this.hass,
    );
    return Render.drawsEvent(this.effectiveView, this._daysOnScreen(days, page), config);
  }

  /**
   * Record the calendars a cold load still waits for (`fetchEventData`'s `onPending`), and redraw
   * the line naming them where it is in view; while it is hidden, the draw that reveals it reads
   * them (`_revealWaiting`).
   *
   * @param pending The calendars not yet answered
   * @param generation The request they belong to; a newer one's are left alone
   */
  private _waitFor(pending: ReadonlyArray<string>, generation: number): void {
    if (this._waitingFor?.generation !== generation) return;
    this._waitingFor = { ...this._waitingFor, calendars: pending };
    if (this._waitingShown) this.requestUpdate();
  }

  /**
   * Stop naming what a load waits for, once it has settled or a newer request has started.
   *
   * @param generation The settled request; a newer one's line is left alone. Omitted, whatever
   *   request it was
   */
  private _endWaiting(generation?: number): void {
    if (this._waitingFor === null) return;
    if (generation !== undefined && this._waitingFor.generation !== generation) return;
    this._waitingFor = null;
    if (this._waitingShown) {
      this._waitingShown = false;
      this.requestUpdate();
    }
  }

  /**
   * Bring the line naming what a cold load waits for into view: its hidden element's animation,
   * delayed by the wait a load may take unremarked, has started (`.calendar-waiting`).
   *
   * @param event The animation's start, on that element
   * @param generation The request the element was drawn for; another request's is never revealed,
   *   and draws the current request's own in its place
   */
  private _revealWaiting(event: AnimationEvent, generation: number): void {
    if (event.target !== event.currentTarget) return;
    const current = this._waitingFor;
    if (current === null) return;
    // A replaced request's element, still drawn where nothing has drawn since: draw the current
    // request's own, to wait out what is left of its own wait, or none.
    if (current.generation !== generation) {
      if (current.left === undefined) this.requestUpdate();
      return;
    }
    this._waitingShown = true;
    this.requestUpdate();
  }

  /**
   * Drop a partial commit still waiting for its timer, once its request has settled.
   *
   * @param generation The settled request; a newer one's pending commit is left alone
   */
  private _cancelPartialCommit(generation?: number): void {
    if (generation !== undefined && this._partialCommit?.generation !== generation) return;
    if (this._partialTimer !== null) {
      clearTimeout(this._partialTimer);
      this._partialTimer = null;
    }
    this._partialCommit = null;
  }

  /**
   * Record which calendars failed.
   *
   * @param failedEntities Calendar entity ids that could not be loaded
   */
  private _setFailures(failedEntities: string[]): void {
    const changed =
      failedEntities.length !== this._failedEntities.length ||
      failedEntities.some((id, i) => id !== this._failedEntities[i]);

    this._failedEntities = [...failedEntities];

    if (changed) {
      this.requestUpdate();
    }
  }

  /**
   * Let go of what the element already holds that may no longer be drawn for the current config:
   * everything, when it was loaded for another query, and otherwise each calendar's events once
   * 24 hours have passed since they loaded (`_drawnLoadedAtOf`), whatever the age of any other
   * calendar drawn. With nothing left, the card shows its loading state.
   */
  private _dropUndrawableResidentEvents(): void {
    // Events nothing on this card loaded carry no query to compare, so they are left alone.
    if (this._eventsInstanceId === '') return;

    const now = Date.now();
    const maxStaleMs = Constants.CACHE.MAX_STALE_HOURS * 60 * 60 * 1000;
    const sameQuery =
      this._eventsInstanceId === this._pages.instanceIdForPage(this._pages.pageRequested);
    const drawable = (event: Types.CalendarEventData): boolean =>
      sameQuery && now - this._drawnLoadedAtOf(event._entityId) < maxStaleMs;
    const events = this.events.filter(drawable);

    if (events.length > 0) {
      if (events.length === this.events.length) return;
      this._eventsFetchedAt = Math.min(
        ...events.map((event) => this._drawnLoadedAtOf(event._entityId)),
      );
      this.events = events;
      this._drawnRaw = this._drawnRaw.filter(drawable);
      return;
    }

    this.events = [];
    this._drawnRaw = [];
    this._drawnLoadedAt = {};
    this._eventsInstanceId = '';
    this._setFailures([]);
    this.isInitialLoad = true;
  }

  /**
   * Determine whether compact mode is actually limiting what the card renders: an event or day
   * limit, a calendar's own event limit, or compact heights that draw the card at another size
   * than its own (`ViewConfig.compactHeightsApply`), so it can fold by its height alone.
   */
  private hasCompactModeLimits(): boolean {
    if (!ViewConfig.viewAppliesCompactLimits(this.effectiveView)) {
      return false;
    }

    const isLimit = (value: unknown): boolean =>
      typeof value === 'number' && Number.isFinite(value);

    const config = this.effectiveConfig;
    if (isLimit(config.compact_events_to_show) || isLimit(config.compact_days_to_show)) {
      return true;
    }

    if (ViewConfig.compactHeightsApply(this.config, this.effectiveView, this._holdsSectionsSlot)) {
      return true;
    }

    // An entry its visibility conditions hide limits nothing on screen.
    return (config.entities ?? []).some(
      (entity) =>
        typeof entity === 'object' &&
        entity !== null &&
        isLimit(entity.compact_events_to_show) &&
        !Visibility.configEntryHidden(entity, this._visibility),
    );
  }

  /**
   * Toggle expanded state for view modes with limited events
   */
  toggleExpanded(): void {
    if (!this.hasCompactModeLimits()) return;
    // Folded, the days end with the page, so that has to be the one of the day being read.
    if (this._daysRun?.runs) this._daysRun.readNow();
    const day = this._daysRun?.runs ? this._daysRun.scrolledDay() : null;
    this.isExpanded = !this.isExpanded;
    if (day && !this._daysRun!.runs && !this._pages.adoptPage(day)) this._pages.goToPage(day);
  }

  /**
   * Handle user action
   */
  handleAction(actionConfig: Types.ActionConfig): void {
    const action = actionConfig === this.config.hold_action ? 'hold' : 'tap';
    Actions.handleAction(this, this.config, action, this._cardActions(), this._shownEntries);
  }

  //-----------------------------------------------------------------------------
  // RENDERING
  //-----------------------------------------------------------------------------

  /**
   * Render method with consistent, stable DOM structure for card-mod
   */
  render() {
    return this._drawCard();
  }

  private _drawCard() {
    this._gridRun.beforeDraw();
    this._relay.lift();
    // A card that starts elsewhere where it is narrow shows no layout before its width has settled.
    const waits = this._futureConfig ? 'futureConfig' : this._modes.startOpen && 'loading';
    if (waits) {
      const size = waits === 'loading' && this._startSize();
      return html`
        <ha-card style=${size ? styleMap(size) : nothing}
          >${Render.renderCardContent(waits, this.effectiveLanguage, this.hass)}</ha-card
        >
      `;
    }
    const customStyles = this.getCustomStyles();
    this._weekDrawn = null;
    const nowNext = (this._nowNextDrawn = this._nowNext());

    const handlers = {
      keyDown: (ev: KeyboardEvent) => {
        followKey(ev);
        this._handleKeyDown(ev);
      },
      keyUp: (ev: KeyboardEvent) => this._handleKeyUp(ev),
      click: (ev: MouseEvent) => this._handleClick(ev),
      pointerDown: (ev: PointerEvent) => this._handlePointerDown(ev),
      pointerMove: (ev: PointerEvent) => this._handlePointerMove(ev),
      pointerUp: (ev: PointerEvent) => this._handlePointerUp(ev),
      pointerCancel: (ev: PointerEvent) => this._handlePointerCancel(ev),
      pointerLeave: (ev: PointerEvent) => this._handlePointerLeave(ev),
      lostPointerCapture: (ev: PointerEvent) => this._handleLostPointerCapture(ev),
      touchMove:
        this._edits.drawsNewEvents ||
        this._edits.movesEvents ||
        this._edits.movesTodos ||
        this._swipe.edgeSwipeAvailable
          ? this._touchMove
          : undefined,
      touchEnd: this._handleTouchEnd,
      nativeDrag:
        this._edits.movesEvents || this._edits.movesTodos ? this._refuseNativeDrag : undefined,
    };

    let content: TemplateResult;
    // Whether the content holds at least one control of its own: an event that is a target, a
    // day's add button, a link in an event's row or the button that shows every calendar. Not while loading, and not for an error
    // or, for events, for days holding nothing but empty-day placeholders.
    let drawsEventTarget = false;
    const dayAdd = this._dayAddButtons;

    const shownDays = (days: Types.EventsByDay[]): Types.EventsByDay[] =>
      this._daysOnScreen(days, this._pages.pageShown);
    // The days drawn, to-dos composed in, where deciding whether to draw them asked for them first:
    // composed once, as `todos.js` counts each composition as a draw (`_drawsDaysBesideFailures`).
    let onScreen: Types.EventsByDay[] | undefined;
    let groupedOnce: Types.EventsByDay[] | undefined;
    const grouped = () => (groupedOnce ??= this._summaryGrouped());
    const noCalendarAnswered = this._shownFailures.length > 0 && !this._shownCalendarAnswered();
    const emptyDays = this._emptyDays;
    this._lanes.toldInLanes = new Set();
    // A narrow month's selected day and every day's list, decided once the events are in.
    let monthNarrow: MonthRender.MonthNarrow | undefined;
    this._month.monthListDrawn = null;
    // Built once per render, the first time either the list or the header asks for it.
    let headerToolbar: Toolbar.HeaderToolbar | undefined;
    // Whether the filter leaves no days to draw, which then scroll nowhere.
    this._daysHidden = false;
    const toolbarNow = () => (headerToolbar ??= this._headerToolbar());

    let slid: GridRunDraw | null = null;
    const renderDays = (days: Types.EventsByDay[]): TemplateResult => {
      if (this.effectiveView === 'grid') {
        if (days.length === 1) this._weekDrawn = this._weekDay();
        const lanes = this._lanes.tellFailures(
          this._lanes.laneHeadings(this._lanes.lanesDrawn),
          true,
        );
        const drawn = slid?.days ?? days;
        const inTurn = slid ? this._gridRun.first(drawn) : drawn;
        const dayDateAlone = this._dayDateAlone();
        const grid = Render.renderGridGroupedEvents(
          drawn,
          slid?.config ?? this.effectiveConfig,
          this.effectiveLanguage,
          this.weatherForecasts,
          this.safeHass,
          undefined,
          this._grid.cascadeThresholds,
          this._grid.overlaps,
          this._eventsActivatable,
          dayAdd && { ...dayAdd, stop: this._gridDateStop(days) },
          this._edits.bandOpenForNew,
          this._day.dayIsOpen || CardSize.fillsCard(this.config, 'grid', this._holdsSectionsSlot),
          lanes,
          (day, button) => this._openDayPanel(day, button, false, true),
          this._scroll.daysScrollPx,
          this._day.dayNote(days, Toolbar.drawsToolbar(toolbarNow()), (day) =>
            this._dayKeyAdd([day], toolbarNow()),
          ) ?? this._datedByHeading(days, toolbarNow(), dayDateAlone),
          this._dayPresses.hours !== 'card',
          this._lanes.namedLanes(lanes),
          this._grid.decideBand(() => this._shownEvents),
          dayDateAlone,
          this._gridRoom.drawsFirst(
            inTurn.map(({ timestamp }) => timestamp).join(),
            inTurn.flatMap(GridRender.timedOn),
          ),
          slid?.strip,
        );
        // Not in what the relay took for the days it leaves.
        return keyed(this._relay.lifted, grid) as TemplateResult;
      }

      if (this.effectiveView === 'month') {
        const rowsStart = this._month.monthRowsStart(this._pages.pageShown);
        const scrolls = this._month.scrollingWeeks(rowsStart, days);
        return Render.renderMonthGroupedEvents(
          days,
          rowsStart,
          this.effectiveConfig,
          this.effectiveLanguage,
          this._month.monthCapacity,
          this.safeHass,
          this._eventsActivatable,
          {
            more: (day, button) => this._openDayPanel(day, button),
            narrow: monthNarrow,
            focusDay: this._month.monthTabStop(rowsStart),
            selectedDay: this._month.headingDayOnPage(this._pages.pageShown, new Date()),
            scaleLines: this._month.monthScaleLines,
            dateLines: this._month.monthDateLines,
            emptyDays,
            press: this._monthDayPress,
            scrolls,
          },
        );
      }

      return this.effectiveView === 'column'
        ? Render.renderColumnGroupedEvents(
            slid?.days ?? days,
            slid?.config ?? this.effectiveConfig,
            this.effectiveLanguage,
            this.weatherForecasts,
            this.safeHass,
            this._eventsActivatable,
            dayAdd,
            this._lanes.tellFailures(this._lanes.laneHeadings(this._lanes.lanesDrawn)),
            this._scroll.daysScrollPx,
            ViewConfig.stacksDays(this._fitConfig, 'column')
              ? ViewConfig.daysAcross(this._shownFit)
              : 0,
            this._shownFit.namesOver,
            slid?.strip,
            this._gridRun.may,
          )
        : this._renderList(days, dayAdd, () => this._headingMonth(toolbarNow()));
    };

    if (this._todoSetup.kind === 'todo-only') {
      // A to-do-only card's body is the To-dos view alone, its own loading states included, ahead
      // of the calendar's loading line and its error for a card without calendars (spec §8.5).
      content = html``;
    } else if (this._yearDrawn && this.safeHass && this.config.entities.length) {
      // Its events are a load of its own, which waits for none of the card's.
      content = this._year.drawYear();
      drawsEventTarget = true;
      // A year rings nothing: what a search picks is shown on its day, opened over the year.
      this._searchRingDrawn = this._searchRingOnPage = this._searchRingPending = false;
      this._searchRingBehindMore = null;
    } else if (this.isInitialLoad) {
      content = Render.renderCardContent('loading', this.effectiveLanguage, this.hass);
    } else if (this.safeHass && !this.config.entities.length && this._todoSetup.kind === 'none') {
      // A card with no calendar and no list yet says what to do, not that something failed.
      content = Render.renderCardContent('setup', this.effectiveLanguage, this.hass);
    } else if (!this.safeHass || !this.config.entities.length) {
      content = Render.renderCardContent('error', this.effectiveLanguage, this.hass);
    } else if (
      this._calendarFilter.hidesEveryCalendar &&
      !this._drawsTodosOnDays(() => (onScreen ??= shownDays(this._composeTodoDays(grouped()))))
    ) {
      // The filter emptied the days, so the card says so, ahead of any word on empty days or on a
      // calendar that failed, and offers the way back.
      content = Render.renderCalendarsHidden(this.effectiveLanguage, this.hass, () =>
        this._calendarFilter.setAllCalendars(true),
      );
      drawsEventTarget = true;
      this._daysHidden = true;
    } else if (
      noCalendarAnswered &&
      // A day that waits for its events says so where its hours go, before what failed.
      !this._day.dayLoads &&
      !this._month.keepsReading &&
      !this._endless?.runs &&
      !this._drawsDaysBesideFailures(
        grouped,
        () => (onScreen ??= shownDays(this._composeTodoDays(grouped()))),
      )
    ) {
      // Nothing loaded and nothing kept: the notice below names what failed, and an empty
      // calendar here would claim there was nothing to show. Where a calendar did answer, its
      // empty days are drawn beside the notice (backlog item 837), and so are days holding to-dos.
      content = html``;
    } else {
      // No separate empty-events branch: `groupedEvents` groups `this.events`, which is
      // already the empty array in that case, with exactly the arguments a dedicated
      // branch would pass. Column and grid views both default `show_empty_days` on, so
      // an eventless card still fills from here — with empty day columns in column view
      // and a full empty time axis in grid.
      const ring = this._searchRing;
      const ringTarget = ring && this._pages.pageShown === ring.page ? ring.target : null;
      // To-dos join the days before the width sheds any, so it sheds them alike (spec §4.1).
      // Days that scroll on have them put there as they are listed (`ListDays`), and those one under
      // another are listed there alone.
      this._runListColumns(true);
      const composed = this._daysRun?.runs
        ? []
        : (onScreen ??
          shownDays(this._endless?.runs ? grouped() : this._composeTodoDays(grouped())));
      const ringed = Search.ringIn(composed, ringTarget);
      this._searchRingDrawn = this._searchRingOnPage = ringed.found;
      this._searchRingBehindMore = null;
      this._searchRingPending = false;
      const days = ringed.days;
      slid = this._gridRun.draw(
        composed,
        (config) => (this.effectiveView === 'grid' ? this._gridRoom.limited(config) : config),
        (drawn) => Search.ringIn(drawn, ringTarget).days,
      );
      // The band's events, as `sortDayEvents` takes them: all-day ones and timed ones drawn as a banner.
      const gridColumn =
        ringed.found && this.effectiveView === 'grid'
          ? days.findIndex((day) =>
              day.events.some(
                (event) => event._searchRing && (!event.start.dateTime || event._gridBanner),
              ),
            )
          : -1;
      this._searchRingGridDay =
        gridColumn < 0
          ? null
          : {
              column: GridRender.ringedMoreColumn(
                days,
                gridColumn,
                this.effectiveConfig,
                this._lanes.laneHeadings(this._lanes.lanesDrawn),
                slid?.strip,
              ),
              day: new Date(days[gridColumn].timestamp),
            };
      // A timed event in no hour drawn is no event on screen, so there is no ring to wait for. One only
      // a "+N" stands for has its ring in the day's panel. An all-day event is the band's to judge: its "+N more" hands the ring to the day's panel
      // (`_gridRingMore`).
      if (this.effectiveView === 'grid' && ringed.found) {
        this._searchRingDrawn = GridRender.gridDrawsRing(
          days,
          this.effectiveConfig,
          this._grid.cascadeThresholds,
          this._grid.overlaps,
          LaneRender.laneHeads(
            this._lanes.lanesDrawn,
            this.effectiveConfig,
            this.safeHass,
            undefined,
            this.effectiveLanguage,
          ),
        );
      }
      const month = this.effectiveView === 'month';
      const rowsStart = month ? this._month.monthRowsStart(this._pages.pageShown) : undefined;
      const narrowView = rowsStart && this._month.monthNarrowView(rowsStart, ringTarget);
      monthNarrow = narrowView ? narrowView.narrow : undefined;
      this._month.monthListDrawn = narrowView ? narrowView.list : null;
      // A month decides where a pick's ring is drawn once it knows what it discloses: a narrow
      // month in the selected day's list alone, once the card has fitted it, a wide one in its
      // weeks where it draws the event as a bar or a line, else in its day's panel
      // (`_syncSearchRing`).
      if (narrowView) {
        this._searchRingDrawn = narrowView.ringed;
        this._searchRingPending = narrowView.ringPending;
        if (narrowView.behindMore && ring) this._searchRingBehindMore = Paging.pageStart(ring.day);
      } else if (rowsStart && ring && ringed.found) {
        this._searchRingDrawn = MonthRender.monthDrawsRing(
          days,
          rowsStart,
          this._month.monthCapacity,
          MonthRender.monthLinesOf(this.effectiveConfig, this._month.monthScaleLines),
          ViewConfig.monthWeekRows(this.config),
          MonthRender.monthLinesAt(this._month.monthScaleLines),
          this.effectiveConfig,
          this._month.monthDateLines,
        );
        if (!this._searchRingDrawn) this._searchRingBehindMore = Paging.pageStart(ring.day);
      }
      content = renderDays(days);
      const drawnDays = this._endless?.daysDrawn ?? days;
      // A month's day cells are controls of their own, the grid's cells, in either form.
      drawsEventTarget =
        month ||
        (dayAdd !== undefined && drawnDays.length > 0) ||
        (this._eventsActivatable &&
          Render.drawsEvent(
            this.effectiveView,
            drawnDays,
            this.effectiveConfig,
            this._lanes.laneHeadings(this._lanes.lanesDrawn),
          )) ||
        Render.drawsMore(
          this.effectiveView,
          drawnDays,
          this.effectiveConfig,
          this._grid.cascadeThresholds,
          this._grid.overlaps,
          this._lanes.laneHeadings(this._lanes.lanesDrawn),
          this._grid.bandAt,
        ) ||
        Render.drawsLink(this.effectiveView, drawnDays, this.effectiveConfig);
    }

    const toolbar = toolbarNow();
    const holdControl = this._holdControl(toolbar);
    const drawnToolbar = this._showsTodos ? this._todosBodyToolbar(toolbar) : toolbar;
    this._startMenuHeld = Toolbar.menuControls(drawnToolbar);

    const notice = this._renderFetchErrorNotice();
    const daysRun = !this._daysHidden && this._daysRun?.runs ? this._daysRun : undefined;
    const runBack = daysRun?.wayBack(this.effectiveLanguage) ?? nothing;
    return Render.renderMainCardStructure(
      customStyles,
      this.effectiveTitle,
      content,
      handlers,
      this._loadsNow,
      this.isTitlePending,
      this.effectiveView,
      this._hasTapAction,
      this._hasHoldAction,
      runBack === nothing ? notice : html`${runBack}${notice}`,
      drawnToolbar,
      this._hostsControls(
        toolbar,
        drawsEventTarget ||
          holdControl !== undefined ||
          (!!nowNext &&
            nowNextTakesPresses(nowNext, this._eventsActivatable, this._lines.namesOne)),
      ),
      this._pages.pageLoads && !this.isInitialLoad && !this._yearDrawn && !this._day.dayLoads,
      this._refreshPhase,
      this._swipe.headSwipeAvailable
        ? 'head'
        : this._swipe.swipeAvailable && this._monthSwipesDown
          ? 'down'
          : this._swipe.swipeAvailable,
      this._tapControl(),
      this._weatherStale(Date.now()),
      this._lanes.listLanesScroll,
      this._todoStructure(),
      this._scroll.daysScroll,
      this._scroll.areaStops,
      this._areaName(),
      emptyDays === 'unknown',
      this._scroll.areaPins,
      this._daysHidden
        ? undefined
        : daysRun
          ? daysRun.hasLanes
            ? 'lanes'
            : 'summary'
          : this._gridRun.slides
            ? 'slide'
            : this._listColumns?.runs
              ? 'run'
              : this._listColumns?.scrolls
                ? 'scroll'
                : this._listColumns?.beside
                  ? 'beside'
                  : undefined,
      nowNext &&
        renderNowNext(nowNext, {
          config: this.config,
          language: this.effectiveLanguage,
          hass: this.safeHass,
          eventsTappable: this._eventsActivatable,
          namesOne: this._lines.namesOne,
          more: (button) => this._openDayPanel(Dates.startOfDay(nowNext.now), button, false, true),
        }),
      holdControl,
      this._skipControl(drawnToolbar),
    );
  }

  /**
   * What the events area is called: the card's title or its layout, and with List's columns waiting
   * beside it the days they hold, which nothing in view may say.
   *
   * @returns The name
   */
  private _areaName(): string {
    const language = this.effectiveLanguage;
    const name =
      this.effectiveTitle ||
      Localize.getTranslations(language)[
        this.effectiveView === 'list' && ViewConfig.summaryLines(this.config) !== undefined
          ? 'modeSummary'
          : Toolbar.VIEW_LABEL_KEYS[this.effectiveView]
      ];
    const day =
      this._day.dayDrawn ??
      (this._ownTitleDay() ? this._pages.pageRange(this._pages.pageShown).start : null);
    if (day) return `${name}, ${MonthRender.monthDayTitle(day, language)}`;
    if (!this._listColumns?.scrolls) return name;
    const now = new Date();
    const page = this._pages.pageRange(this._pages.pageShown, now);
    const from = this._listColumns.readFrom;
    if (from === null) return `${name}, ${Paging.rangeLabel(page, language, now)}`;
    // What was read of the page is left out: its earlier days, or its later ones where those come
    // first.
    const start = Paging.pageStart(from);
    const read = Dates.getCalendarDayDiff(page.start, start);
    const rest = this._pages.listsNewestFirst
      ? { start: page.start, days: read + 1 }
      : { start, days: page.days - read };
    return `${name}, ${Paging.rangeLabel(rest, language, now)}`;
  }

  /**
   * List's days: in columns, or measured for them, on a card whose days may run in columns, and as
   * they always were on every other.
   *
   * @param days - The days drawn
   * @param dayAdd - How to draw each day's button, or undefined for none
   * @param headingMonth - Answers a day in the month the toolbar's heading names, if any
   * @returns The list
   */
  private _renderList(
    days: Types.EventsByDay[],
    dayAdd: Activation.DayAddButtons | undefined,
    headingMonth: () => Date | undefined,
  ): TemplateResult {
    const failed = (ids: ReadonlyArray<string>) => ({
      names: ids
        .map((id) => CalendarNames.failedCalendarName(id, this.config, this.hass))
        .join(Localize.getTranslations(this.effectiveLanguage).separator),
      retry: () => void this.refreshEvents(),
    });
    const onlyMoved = this._onlyMoved;
    this._onlyMoved = true;
    const lanes = this._lanes.lanesInList();
    const laned = lanes && { ...lanes, heads: this._lanes.tellFailures(lanes.heads) };
    if (this._daysRun?.runs) {
      const areLines = ViewConfig.summaryLines(this.config) !== undefined;
      return this._daysRun.draw((drawn) => this._ringDays(drawn), {
        config: this.effectiveConfig,
        language: this.effectiveLanguage,
        hass: this.safeHass,
        eventsTappable: this._eventsActivatable,
        dayAdd,
        headingMonth: headingMonth(),
        ...(areLines
          ? { summary: this._summaryItems }
          : { weather: this.weatherForecasts, lanes: laned }),
        failed,
        onlyMoved,
      });
    }
    const draw = this._listColumns?.draw(days);
    if (draw) {
      return renderListColumns(draw.run ? { ...draw, days: this._ringDays(draw.days) } : draw, {
        config: this.effectiveConfig,
        language: this.effectiveLanguage,
        weatherForecasts: this.weatherForecasts,
        hass: this.safeHass,
        eventsTappable: this._eventsActivatable,
        dayAdd,
        headingMonth: headingMonth(),
        openEvent: (event, button) =>
          this._openEventDetails(
            event,
            EventUtils.getEntityAccentColorWithOpacity(
              event._entityId!,
              this.config,
              undefined,
              event,
              EntityColors.entityColors(),
              this.hass,
            ),
            originOf(button),
          ),
        failed,
      });
    }
    return Render.renderGroupedEvents(
      days,
      this.effectiveConfig,
      this.effectiveLanguage,
      this.weatherForecasts,
      this.safeHass,
      this._eventsActivatable,
      dayAdd,
      headingMonth(),
      laned,
      this._summaryDays(days),
    );
  }

  /** Rings what a search picked among days that scroll on, which are more than the card's page. */
  private _ringDays(among: Types.EventsByDay[]): Types.EventsByDay[] {
    const ring = this._searchRing;
    const target = ring && this._pages.pageShown === ring.page ? ring.target : null;
    const { days, found } = Search.ringIn(among, target);
    this._searchRingDrawn = this._searchRingOnPage = found;
    return days;
  }

  /** The page's days as they are loaded, for columns that scroll on past them. */
  private _loadedPage(): LoadedDays | null {
    const window = this.isInitialLoad ? null : this._pages.loadedDays();
    if (!window) return null;
    const { events, _failedEntities: failed } = this;
    const was = this._loadedOnce;
    if (
      was?.events === events &&
      was.window === window &&
      was.page.failed === failed &&
      was.page.loadedAt === this._drawnLoadedAt
    ) {
      return was.page;
    }
    const loadedAt = this._drawnLoadedAt;
    const page = { first: window.start, days: window.days, events, failed, loadedAt };
    this._loadedOnce = { events, window, page };
    return page;
  }

  private _loadedOnce: {
    readonly events: Types.CalendarEventData[];
    readonly window: Paging.PageRange;
    readonly page: LoadedDays;
  } | null = null;

  /** What List draws its days with where the card opens, the same object while nothing changes it. */
  private _listDaysConfig(): Types.Config {
    const was = this._listConfigOnce;
    if (was?.of === this.config && was.written === this._rawConfig) return was.config;
    const config = this._pages.drawnConfig(null, 'list');
    this._listConfigOnce = { of: this.config, written: this._rawConfig, config };
    return config;
  }

  /** The same for Grid, whose page never changes how its days are drawn. */
  private _gridDaysConfig(): Types.Config {
    const was = this._gridConfigOnce;
    const phone = isPhone();
    if (was?.of === this.config && was.written === this._rawConfig && was.phone === phone) {
      return was.config;
    }
    const config = ViewConfig.wholeDay(this._pages.drawnConfig(null, 'grid'), phone);
    this._gridConfigOnce = { of: this.config, written: this._rawConfig, phone, config };
    return config;
  }

  /** The same for Day Cards, or null where they keep pages: told to, without their empty days or in two rows. */
  private _columnDaysConfig(): Types.Config | null {
    const was = this._columnConfigOnce;
    let config = was?.config;
    if (!config || was?.of !== this.config || was.written !== this._rawConfig) {
      config = this._pages.drawnConfig(null, 'column');
      this._columnConfigOnce = { of: this.config, written: this._rawConfig, config };
    }
    const keeps =
      ViewConfig.scrolling(config.scroll) === 'off' ||
      !config.show_empty_days ||
      ViewConfig.stacksDays(this._fitConfig, 'column');
    return keeps ? null : config;
  }

  private _columnConfigOnce: {
    readonly of: Types.Config;
    readonly written: unknown;
    readonly config: Types.Config;
  } | null = null;

  private _gridConfigOnce: {
    readonly of: Types.Config;
    readonly written: unknown;
    readonly phone: boolean;
    readonly config: Types.Config;
  } | null = null;

  private _listConfigOnce: {
    readonly of: Types.Config;
    readonly written: unknown;
    readonly config: Types.Config;
  } | null = null;

  /** The days to-dos are put on, where those are others than the ones drawn. */
  private _composedRange: Paging.PageRange | null = null;

  /**
   * Whether the forecast drawn is out of date (`Weather.forecastStaleAt`).
   *
   * @param now - Epoch milliseconds
   * @returns True once any forecast type subscribed to has gone too long without an update
   */
  private _weatherStale(now: number): boolean {
    const staleAt = Weather.forecastStaleAt(this._weatherCurrentAt, this._weatherPlanned.types);
    return staleAt !== null && staleAt <= now;
  }

  /**
   * Which of the card's own buttons has focus: the card itself, the control that stands in for it
   * while the card hosts controls of its own, or the one for its hold.
   *
   * @returns The one with focus, or null for focus anywhere else
   */
  private _focusedTapTarget(): 'card' | 'control' | 'hold' | null {
    const active = this._focusedInCard();
    if (!active) return null;
    if (active.matches('ha-card')) return 'card';
    if (active.matches('ha-card > .key-control')) return 'hold';
    return active.matches('.card-tap-control') ? 'control' : null;
  }

  /**
   * Keeps focus on the card's tap when a render moves it between the card and its control.
   *
   * The card starts or stops hosting controls whenever events arrive or go, a load or a page
   * away. Left alone, a keyboard user on the card would stay on a container that has lost its
   * role and tab stop, and one on the control would drop to the page when it went. The focus
   * moves with the tap instead, without scrolling, so the keyboard is where it was.
   */
  private _keepTapFocus(): void {
    const before = this._tapFocusBefore;
    this._tapFocusBefore = null;
    if (!before) return;
    if (before === 'hold' && this.shadowRoot?.activeElement) return;
    const card = this.shadowRoot?.querySelector<HTMLElement>('ha-card');
    const control = card?.querySelector<HTMLElement>(':scope > .card-tap-control');
    const tap = control ?? (card?.hasAttribute('tabindex') ? card : null);
    // A hold taken away without a tap beside it: the first control the card still draws.
    const stops = before === 'hold' && !tap ? card?.querySelectorAll<HTMLElement>(TAB_STOPS) : [];
    const target = tap ?? Array.from(stops ?? []).find((each) => Helpers.isShown(each));
    if (!target || target === this.shadowRoot?.activeElement) return;
    // Only from one tap target to the other, or from one that went to nowhere: focus a render
    // left on anything else is not the tap's to move.
    if (this._focusedTapTarget() !== null || !this.shadowRoot?.activeElement) {
      target.focus({ preventScroll: true });
    }
  }

  /**
   * The control standing in for the card's tap while it hosts controls (`Render.TapControl`).
   *
   * Named as a button of the card's own that runs the same action is named, Home Assistant's
   * word for it: Refresh, Reset, Back, Add event, or the card's own Open full size. `add-event` is
   * named as a day's button is, since both open the form shared with a to-do. Every other
   * action is named after the card, its title or else its first calendar, as Home Assistant's own
   * cards name what a tap opens; `expand` adds whether the card is expanded, where it has events
   * to fold.
   *
   * @returns The control; the renderer draws it only while the card hosts controls
   */
  private _tapControl(): Render.TapControl | undefined {
    if (!this._hasTapAction) return undefined;
    const action = this.config.tap_action?.action;
    const activate = (control: HTMLElement) =>
      Actions.handleAction(
        this,
        this.config,
        'tap',
        this._cardActions(null, originOf(control)),
        this._shownEntries,
      );
    const command = this._commandName(action, this._listsTakeTodos);
    if (command) return { label: command.word ?? command.fallback, activate };
    const first = this._shownEntries[0];
    const firstId = typeof first === 'string' ? first : first?.entity;
    const label = this.effectiveTitle?.trim() || (firstId ? this._calendarName(firstId) : '');
    const expanded =
      action === 'expand' && this.hasCompactModeLimits() ? this.isExpanded : undefined;
    return { label, expanded, activate };
  }

  /**
   * The button that passes the toolbar, and a sidebar beside the days, for the keyboard (backlog item
   * 784): the card's first stop, seen only while the keyboard is on it.
   *
   * @param toolbar - The toolbar this render draws
   * @returns The button, or undefined on a card with nothing to pass
   */
  private _skipControl(toolbar: Toolbar.HeaderToolbar): Leaves.KeyControl | undefined {
    // While the card is edited nothing past them takes focus.
    if (this._isBeingEdited) return undefined;
    if (!Toolbar.drawsToolbar(toolbar) && !this._drawsSidebar) return undefined;
    const words = Localize.getTranslations(this.effectiveLanguage);
    const todos = this._showsTodos;
    const label = todos ? words.skipToTodos : words.skipToEvents;
    const title = this.effectiveTitle?.trim();
    return {
      label,
      // A list of a page's buttons says which card's it is.
      ...(title && { name: `${label}${words.separator}${title}` }),
      activate: () => {
        const root = this.renderRoot;
        const to = todos
          ? (root.querySelector<HTMLElement>('.todo-title-menu') ??
            root.querySelector<HTMLElement>('#todo-pane-title'))
          : null;
        if (!to) {
          void this._scroll.focusArea();
          return;
        }
        // Focusable only for as long as it is focused, so a press on it takes no focus. A stop, not
        // `-1`: with nothing after it in the card, Tab from there would start over at the skip.
        if (to.tabIndex < 0 && !to.hasAttribute('tabindex')) {
          to.tabIndex = 0;
          to.addEventListener('blur', () => to.removeAttribute('tabindex'), { once: true });
        }
        to.focus();
      },
    };
  }

  /**
   * The button that runs the card's hold for the keyboard, which has no hold of its own, where
   * neither the card's tap nor a control in the toolbar does the same. Named as the tap's control
   * is, after Home Assistant's word for a hold where its action has no name of its own.
   *
   * @param toolbar - The toolbar this render draws
   * @returns The control, or undefined where none is needed
   */
  private _holdControl(toolbar: Toolbar.HeaderToolbar): Leaves.KeyControl | undefined {
    if (!this._hasHoldAction || this._isBeingEdited) return undefined;
    const { hold_action: hold, tap_action: tap } = this.config;
    const action = hold?.action;
    const drawn = {
      [Constants.OVERLAY_ACTION]: toolbar.overlay,
      [Constants.RESET_ACTION]: toolbar.reset,
      [Constants.ADD_EVENT_ACTION]: toolbar.addEvent,
      refresh: toolbar.refresh,
    }[action as string];
    if (drawn || (this._hasTapAction && JSON.stringify(hold) === JSON.stringify(tap))) {
      return undefined;
    }
    const command = this._commandName(action, this._listsTakeTodos);
    const first = this._shownEntries[0];
    const firstId = typeof first === 'string' ? first : first?.entity;
    const named = [
      this._haString('ui.panel.lovelace.editor.card.generic.hold_action') ?? UNLOCALIZED_HOLD,
      this.effectiveTitle?.trim() || (firstId ? this._calendarName(firstId) : ''),
    ];
    return {
      label: command ? (command.word ?? command.fallback) : named.filter(Boolean).join(': '),
      activate: (control) =>
        Actions.handleAction(
          this,
          this.config,
          'hold',
          this._cardActions(null, originOf(control)),
          this._shownEntries,
        ),
    };
  }

  /**
   * Whether Grid draws its Day mode, where the date leaves out its weather and week number (backlog
   * items 1054 and 1057): the one answer for the date under the week row and the date's own header.
   * Over lanes they would read as the first lane's; without them, where the week row names the date,
   * they take a row of their own above the all-day events for two small badges. Asked of the mode,
   * never of how many days are drawn, as Several Days showing one day keeps them. A day opened over
   * Day keeps them too: there the week row does not stand in for the opened day's own date header.
   */
  private _dayDateAlone(): boolean {
    return this._layoutView === 'grid' && this._modes.modeDrawn === 'day' && !this._day.dayIsOpen;
  }

  /**
   * What Grid draws of its own one day's date where the heading names it (`_gridDay`): what the date's
   * header says besides. Undefined where the day has its own date. In Day it leaves out the date's
   * weather and week number (`_dayDateAlone`): the week row above already says the date.
   */
  private _datedByHeading(
    days: ReadonlyArray<Types.EventsByDay>,
    toolbar: Toolbar.HeaderToolbar,
    dateAlone: boolean,
  ): GridRender.DayNote | undefined {
    if (!this._weekDrawn || days.length !== 1) return undefined;
    const says = ({ timestamp }: Types.EventsByDay) =>
      this._day.dayFacts(new Date(timestamp), this.effectiveConfig, undefined, !dateAlone);
    return {
      headed: true,
      note: (day) => says(day) ?? nothing,
      add: (day) => this._dayKeyAdd([day], toolbar),
    };
  }

  /**
   * The button that adds on an opened day for the keyboard: where a press on its empty space adds,
   * the card's heading names the day, so no date is drawn to press, and the toolbar has no +.
   *
   * @param days - The days drawn
   * @param toolbar - The toolbar this render draws
   * @returns The button, or undefined where another control adds
   */
  private _dayKeyAdd(
    days: ReadonlyArray<Types.EventsByDay>,
    toolbar: Toolbar.HeaderToolbar,
  ): TemplateResult | undefined {
    if (!this._day.dayIsOpen && !this._weekDrawn) return undefined;
    if (toolbar.addEvent || this._dayPresses.date !== 'add') return undefined;
    const { tap_action: tap, hold_action: hold } = this.config;
    const adds = (action: Types.ActionConfig | null | undefined) =>
      action?.action === Constants.ADD_EVENT_ACTION;
    // The card's own button for the same stands before it.
    if ((this._hasTapAction && adds(tap)) || (this._hasHoldAction && adds(hold))) return undefined;
    return Leaves.renderKeyControl({
      label: this._addName(this._listsTakeTodos) ?? AddEvent.UNLOCALIZED_ADD_EVENT_NAME,
      activate: (button) =>
        this._runDayPress('add', undefined, originOf(button), days[0]?.timestamp, button),
    });
  }

  /**
   * The controls this render draws in the header toolbar, and whether the switcher shows words.
   *
   * @returns The toolbar; with no control in it, no toolbar is drawn
   */
  private _headerToolbar(): Toolbar.HeaderToolbar {
    // A to-do-only card has no calendar body: no month, dates or filter (spec §8.5). Its search
    // finds its to-dos (backlog item 530).
    const todoOnly = this._todoSetup.kind === 'todo-only';
    // A card with two lists or more draws its filter even with lists alone: its button, as
    // the To-dos body does (backlog items 708, 823).
    const menu = todoOnly ? undefined : this._modes.modeMenu();
    // Before the chips, which are known by it.
    this._modeWord = menu?.label ?? '';
    // A view come back to was measured before.
    this._monthFit = this._monthFits.get(this._monthFitSignature()) ?? this._monthFit;
    const legend = this._calendarFilter.filterLegend();
    const chipsShown = legend !== undefined && !legend.folded;
    this._chipsBeside = chipsShown;
    const wayBack = this._wayBack();
    const opened = this._openedStep();
    const step = menu || opened ? this._headingStep() : undefined;
    // The way back takes its place where both have no room: the date says what an opened day is
    // called, and Grid's menu has its switch.
    this._modeLeftOut = menu !== undefined && opened?.alone === true;
    const modes = menu &&
      step &&
      !this._modeLeftOut && {
        ...menu,
        form: chipsShown ? 'full' : step.mode,
      };
    const controls: ToolbarControls = {
      heading: todoOnly ? undefined : this._monthHeading(chipsShown, step, legend?.scrolls),
      ...(modes && { modes }),
      ...(wayBack && { wayBack }),
      navigation: todoOnly ? undefined : this._navigation(),
      legend,
      viewSwitcher:
        this._switcher.fullSwitcher() ??
        (Config.resolveToolbar(this.config).show ? this._switcher.minimalSwitcher() : undefined),
      todos: this._todosButton(),
      ...(this._reservesTodosSlot && { todosSlot: true }),
      reset: this._resetButton(),
      refresh: this._refreshButton(),
      search: this._searchButton(),
      overlay: this._overlayButton(),
      // In the title row where a card with lists draws one without a toolbar (`_titleRowParts`).
      close: this._titleRowParts()?.close ? undefined : this._closeButton(),
      addEvent: todoOnly ? this._todoOnlyAddButton() : this._addEventButton(),
      customButtons: this._customButtons(),
    };
    if (!controls.addEvent && this._keepsTodoAddRoom) controls.addSlot = true;
    // Last, because which of the start group's controls fold, and whether the switcher
    // collapses, depends on all the row holds.
    this._toolbarRow = this._actionRow(controls);
    const plan = this._rowPlan(this._toolbarRow, this._toolbarWidthPx);
    controls.startFold = this._startFold(plan);
    if (controls.viewSwitcher && plan.collapsed) {
      controls.viewSwitcher = { ...controls.viewSwitcher, collapsed: true };
    }
    this._toolbarLabelMinWidthPx = this._toolbarLabelMinWidth(controls);

    return {
      labeled: this._toolbarLabeledFor(controls),
      large: Config.resolveToolbar(this.config).size === 'large',
      ...controls,
    };
  }

  /** ‹ ⌂ ›, for the page, the day opened over it or the year. */
  private _navigation(): Toolbar.DateNavigation | undefined {
    const pages = this._pages.dateNavigation();
    return pages && this._yearDrawn
      ? this._year.yearNavigation(pages)
      : this._day.dayNavigation(pages);
  }

  /**
   * Whether the view switcher names its views in words rather than pictograms.
   *
   * Only the switcher ever does: the commands beside it are icons at every width, named by Home
   * Assistant's words in their tooltips. The switcher shows its words where the card is wide
   * enough for them beside those icons, and only while the whole row fits on one line
   * (`_syncToolbarLabelFit`).
   *
   * @param controls - The controls this render draws
   * @returns True to draw the words
   */
  private _toolbarLabeledFor(controls: ToolbarControls): boolean {
    const minWidth = this._toolbarLabelMinWidth(controls);
    if (this._toolbarWidthPx === null || minWidth === null) return false;

    const overflowed = this._toolbarLabelsOverflowed;
    const signature = this._toolbarLabelSignature(controls);
    if (
      overflowed &&
      overflowed.signature === signature &&
      this._toolbarWidthPx <= overflowed.widthPx
    ) {
      return false;
    }

    return this._toolbarWidthPx >= minWidth;
  }

  /**
   * The card width from which the view switcher shows its words, or null without a switcher.
   *
   * `ToolbarFold.switcherLabelWidth` holds for the switcher alone in its row, by the views it
   * offers. The commands
   * beside it add their two groups' widths exactly: the folded filter, add and the
   * configuration's own buttons at the start, one icon each and none in the menu, since the words
   * give way before any control folds; and reset, refresh and search at the end, each an icon,
   * with a gap between two in a group.
   *
   * @param controls - The controls this render draws
   * @returns A width in CSS pixels, or null
   */
  private _toolbarLabelMinWidth(controls: ToolbarControls): number | null {
    if (!controls.viewSwitcher) return null;
    const count = (members: ReadonlyArray<unknown>): number =>
      members.filter((member) => member !== undefined).length;
    const end = count([
      controls.reset,
      controls.refresh,
      controls.search,
      controls.overlay,
      Toolbar.closeInActionRow(controls) ? controls.close : undefined,
    ]);
    const views = controls.viewSwitcher.views.map((option) => option.view);
    return (
      ToolbarFold.switcherLabelWidth(views, views.includes('todos')) +
      (controls.todosSlot ? TODOS_SLOT_PX : 0) +
      ToolbarFold.groupWidth(Toolbar.startControls(controls).length) +
      ToolbarFold.groupWidth(end)
    );
  }

  /**
   * What the fit of the switcher's words depends on, other than the width.
   *
   * Only what the row holds: the language, which sets the words, and which commands sit beside
   * the switcher, the configuration's own buttons by how many there are. The title and the
   * dates sit in the heading row, so neither a templated title ticking over nor a page turned
   * retries words that did not fit.
   *
   * @param controls - The controls this render draws
   * @returns A string that changes whenever the row would
   */
  private _toolbarLabelSignature(controls: ToolbarControls): string {
    return [
      this.effectiveLanguage,
      `views:${controls.viewSwitcher?.views.map(({ view }) => view).join() ?? ''}`,
      controls.addEvent ? 'add' : '',
      controls.reset ? 'reset' : '',
      controls.refresh ? 'refresh' : '',
      controls.search ? 'search' : '',
      controls.overlay ? 'overlay' : '',
      controls.close ? 'close' : '',
      controls.legend && Legend.drawsFilterButton(controls.legend) ? 'filter' : '',
      `buttons:${controls.customButtons?.length ?? 0}`,
    ].join('\u0000');
  }

  /**
   * Drops the switcher's words when the action row does not fit on one line with them.
   *
   * The width thresholds are measured in English and German; a language with longer words can
   * need more. Read after the render that drew them: if a control wrapped onto a second line, or
   * reaches past the row, the card remembers the width, and draws the switcher's pictograms until
   * it is wider than that, or the language or the controls change. Never the other way round, so a measurement cannot set the card flipping
   * between the two.
   *
   * Only ever reads layout that exists. Without it — a card not laid out yet, or a test
   * environment with no layout engine — every box is empty, and nothing is concluded.
   */
  private _syncToolbarLabelFit(): void {
    const row = this.renderRoot.querySelector<HTMLElement>('.toolbar-actions');
    if (!row || !row.querySelector('.toolbar-button-label')) return;

    const controls = row.querySelectorAll<HTMLElement>('.toolbar-button, .view-switcher');
    if (!RowFit.overflowsLine(row, controls)) return;

    Logger.debug(`View switcher words do not fit at ${this._toolbarWidthPx}px`);
    this._toolbarLabelsOverflowed = {
      widthPx: this._toolbarWidthPx ?? 0,
      signature: this._toolbarLabelSignature(this._headerToolbar()),
    };
    this.requestUpdate();
  }

  /**
   * Whether this render draws interactive children of the card's own, so `ha-card` must not
   * present itself as a button around them.
   *
   * The one place that answers it, so every control that makes the card a host joins here:
   * the toolbar's controls, the events while they are targets, the days while each is a
   * button that runs `day_tap_action`, the links in event rows (`open_links`), and the events area
   * while it takes a tab stop of its own (`_scroll.syncAreaScrollStop`). Answered from what
   * this render draws rather than from the configuration: `event_tap_action: details` on a
   * card showing only "No events", an error or the loading line hosts nothing, and stays a
   * button. A card that hosts controls hands its tap action to a control of its own
   * (`_tapControl`).
   *
   * @param toolbar - The header toolbar this render draws
   * @param drawsEventTarget - Whether this render draws at least one event as a target, a
   *   day's add button, a day's "+N more", or a link in an event's row
   * @returns True while the card hosts at least one control
   */
  private _hostsControls(toolbar: Toolbar.HeaderToolbar, drawsEventTarget: boolean): boolean {
    return (
      toolbar.navigation !== undefined ||
      toolbar.legend !== undefined ||
      (toolbar.modes !== undefined && Toolbar.drawsToolbar(toolbar)) ||
      toolbar.viewSwitcher !== undefined ||
      toolbar.reset !== undefined ||
      toolbar.refresh !== undefined ||
      toolbar.search !== undefined ||
      toolbar.addEvent !== undefined ||
      toolbar.customButtons !== undefined ||
      toolbar.overlay !== undefined ||
      toolbar.close !== undefined ||
      drawsEventTarget ||
      // A failed calendar's Retry.
      ((!this.isInitialLoad || this._yearDrawn) && this._shownFailures.length > 0) ||
      // The events area's own tab stop, where days or lanes scroll sideways or it scrolls with
      // nothing in it to focus (backlog items 663 and 759).
      this._scroll.daysScroll ||
      this._lanes.listLanesScroll ||
      this._scroll.areaStops ||
      // Checkboxes and fields, from the first paint, on any card with lists (spec §4.1).
      this._todoSetup.kind !== 'none'
    );
  }

  /**
   * The notice naming calendars that could not be loaded, or nothing: a row for each, with Retry,
   * or one for all of them where none of the card's calendars loaded, as while Home Assistant
   * restarts (backlog item 782).
   *
   * Each is named as the card names it everywhere else, with one addition: an entity Home
   * Assistant does not know — the usual cause of a calendar that never loads — keeps its id
   * in view, after the name the configuration gives it or alone where it has none, because
   * the id is exactly what someone fixing the config needs to see
   * (`CalendarNames.failedCalendarName`). The line naming what a cold load still waits for
   * (`_renderWaitingNotice`) takes its place where nothing failed, and stands above it where an
   * earlier load's failures do.
   *
   * @returns The notice, the line, or `nothing`
   */
  private _renderFetchErrorNotice(): TemplateResult | typeof nothing {
    const failed =
      this.isInitialLoad && !this._yearDrawn
        ? []
        : this._namedFailures.filter((id) => !this._lanes.toldInLanes.has(id));
    // `todos.js` refused where no to-do surface is drawn to say so (`_todoSurface`): its dated
    // to-dos are missing from the days, so the to-do lists are named here.
    const todosUnsaid =
      this._todoLoadFailed &&
      this._todoSetup.kind !== 'none' &&
      !this._drawsSidebar &&
      !this._showsTodos;
    let notice: TemplateResult | typeof nothing = nothing;
    if (failed.length > 0 || todosUnsaid) {
      const names = this._failedNames(failed);
      const together = this._everyCalendarFailed;
      const retry = (): void => this._retryFailed();
      const rows: Render.FetchErrorRow[] =
        together && names.length > 0
          ? [{ key: 'calendars', names, ids: failed, retry }]
          : names.map((name, index) => ({
              key: failed[index],
              names: [name],
              ids: [failed[index]],
              retry,
            }));
      if (todosUnsaid) {
        rows.push({ key: 'todos', names: [this._haString('panel.todo') ?? 'To-do lists'] });
      }
      notice = Render.renderFetchErrorNotice(
        rows,
        this.effectiveLanguage,
        this.hass,
        this._refreshPhase !== 'idle',
        this._failuresSaid,
      );
    }
    if (this._waitingFor === null && notice === nothing) return nothing;
    // While a load waits, the line naming what it waits for stands above the notice, as a retry
    // or a page after a failure has both, in one template whether either is drawn or not: the line
    // stays the element that waited when an earlier load's failures clear under it, and a Retry
    // keeps its focus through the load it asked for.
    return html`${this._renderWaitingNotice()}${notice}`;
  }

  /**
   * The line naming the calendars a cold load still waits for, in the notice's place, or nothing
   * (backlog item 837). Drawn empty and hidden from the load's first draw, so a load that ends in
   * time leaves no trace; its delayed animation reveals it (`_revealWaiting`), and only then are
   * the calendars named. Those the viewer's visibility conditions hide are left out, as they are
   * from the notice.
   *
   * @returns The line, or `nothing`
   */
  private _renderWaitingNotice(): TemplateResult | typeof nothing {
    const waiting = this._waitingFor;
    if (waiting === null || waiting.calendars.length === 0) return nothing;
    let shown: { names: string[]; language: string; hass?: Types.Hass | null } | null = null;
    if (this._waitingShown) {
      const hidden = this._visibility.calendars;
      const names = waiting.calendars
        .filter((entityId) => !hidden.has(entityId))
        .map((entityId) => this._calendarName(entityId));
      if (names.length === 0) return nothing;
      shown = { names, language: this.effectiveLanguage, hass: this.hass };
    }
    // One element per request, revealed only for it: a load that replaces another starts its own
    // wait rather than inheriting what is left of the other's. Hidden and shown are the one
    // template, so the live region revealed is the element that waited.
    const reveal = (event: AnimationEvent): void => this._revealWaiting(event, waiting.generation);
    // Whenever its element is first drawn, it waits only what is left of the request's own wait.
    waiting.left ??= Math.max(
      0,
      Constants.TIMING.WAITING_NOTICE_DELAY - (Date.now() - waiting.since),
    );
    return html`${keyed(waiting.generation, Render.renderWaitingNotice(shown, reveal, waiting.left))}`;
  }

  /**
   * A calendar's name on this card: the name the configuration gives it, else Home
   * Assistant's, else its entity id (`CalendarNames.calendarName`).
   *
   * @param entityId - The calendar
   * @returns Its name
   */
  private _calendarName(entityId: string): string {
    return CalendarNames.calendarName(entityId, this.config, this.hass);
  }

  /**
   * One of Home Assistant's own strings, in its language, or undefined where it has none.
   *
   * @param key - The string's key
   * @returns The string
   */
  private _haString(key: string): string | undefined {
    const text = this.hass?.localize?.(key);
    return text && text !== key ? text : undefined;
  }

  /**
   * The date a new event starts on in Home Assistant's create dialog.
   *
   * Taken when the button is pressed rather than when it was drawn, so a card left open
   * past midnight still offers the right day. Taken from the page on screen, home included,
   * so a view that draws fewer days, or a narrow card that sheds some, never suggests a day
   * outside it. Within the page, rows are not consulted: a collapsed compact card, or an empty
   * day the card leaves out, still suggests today, the day an event is most often added for.
   * A month suggests the day its narrow form selects by itself (`_month.monthOwnDay`): at home, the
   * start date or today; elsewhere today where it falls in the month the heading names, else that
   * month's 1st, never a dimmed day of the month before that its first row opens on.
   *
   * @returns The dialog's `selectedDate`
   */
  private _newEventDate(): Date {
    const range = this._drawnRange;
    if (this.effectiveView === 'month') {
      const now = new Date();
      return AddEvent.newEventDate(this._month.monthOwnDay(this._pages.pageShown, now), 1, now);
    }
    const inYear = this._yearDrawn && this._year.yearDay;
    if (inYear) return AddEvent.newEventDate(Dates.startOfDay(inYear), 1);
    return AddEvent.newEventDate(range.start, range.days);
  }

  /**
   * The button opening the card full size (`toolbar.overlay`), when the configuration asks for it,
   * never on the overlay's own card, where Close stands in its place. Named by the card's own
   * words, since Home Assistant has none for it. While the card is being edited it is drawn and a
   * press does nothing, as for every toolbar control.
   *
   * @returns Button description for the wrapper, or undefined for none
   */
  private _overlayButton(): Toolbar.OverlayButton | undefined {
    const toolbar = Config.resolveToolbar(this.config);
    if (!toolbar.show || !toolbar.overlay || this.overlayFrame) return undefined;
    return {
      label: Localize.getTranslations(this.effectiveLanguage).openFullSize,
      onActivate: (button, pressed) => {
        if (this._isBeingEdited) {
          Logger.debug('Not opening the overlay while the card is being edited');
          return;
        }
        if (pressed) this._releasePressFocus();
        const at = originOf(button);
        this._openOverlay(at && { ...at, ...(pressed && { pointerType: pressed.pointerType }) });
      },
    };
  }

  /**
   * The button closing the overlay, on the overlay's card alone, whatever its toolbar asks for:
   * it is the one way out a pointer always has. Named by Home Assistant's own word, as the add
   * button is.
   *
   * @returns Button description for the wrapper, or undefined outside an overlay
   */
  private _closeButton(): Toolbar.CloseButton | undefined {
    const frame = this.overlayFrame;
    if (!frame) return undefined;
    return { label: this._haString('ui.common.close'), onActivate: () => frame.close() };
  }

  /**
   * The add-event button, when the card asks for one and has somewhere to write.
   *
   * @returns Button description for the wrapper, or undefined for no button
   */
  private _addEventButton(): Toolbar.AddEventButton | undefined {
    const toolbar = Config.resolveToolbar(this.config);
    if (!toolbar.show || !toolbar.addEvent) return undefined;
    // On a card with lists it adds a to-do too, which fills the room a calendar that takes no
    // new events keeps for it (spec §10.1, §10.3).
    const todos = this._listsTakeTodos;
    if (this._writableCalendars.length === 0 && !todos) return undefined;

    return {
      label: this._addName(todos),
      onActivate: (button, pressed) => {
        if (this._isBeingEdited) return;
        // A press leaves no focus behind for Home Assistant to ring when the dialog closes;
        // see `_releasePressFocus`. A key keeps it.
        if (pressed) this._releasePressFocus();
        // The popover opens below the button, as macOS opens its toolbar's, by pointer or key.
        const at = originOf(button);
        this._addEventAt(
          undefined,
          at && { ...at, ...(pressed && { pointerType: pressed.pointerType }), below: true },
          undefined,
          'last',
        );
      },
    };
  }

  /**
   * Opens the event popover on a new event, for a press: the add button, a tap on a day, or the
   * card's own `add-event` action.
   *
   * The new event starts where the press landed (`newEventTimesOn`): on a day, at the hour it
   * is now today and at 9:00 on any other; in a grid's time area, at the quarter hour pressed; in a grid's all-day band, as an
   * all-day event. With no day under the press, it starts on the date the add button uses
   * (`_newEventDate`). A timed one lasts an hour. The calendar is the first writable one the
   * legend shows (`preselectedCalendarId`), read when pressed so it follows the legend.
   *
   * On a card with lists, +, a pressed day and the card's own `add-event` on tap or hold open the
   * form shared with a to-do (spec §10.3, `_sharedAdd`): the to-do half due on a pressed day, at
   * the quarter hour pressed in a grid's time area, and undated with no day (backlog item 844), on
   * the list the press adds to, and the Event | To-do switch where the card can add both; where it
   * can add to-dos alone, the to-do form. A length drawn in a grid opens it too, the to-do due
   * where the length starts. A toolbar button of the author's own that runs `add-event` adds events
   * only, as it is named. A press in a list's own lane adds a to-do there (`_addTodoInLane`).
   *
   * @param hit - The day the press landed on, if any
   * @param origin - Where the press was, for the popover to open beside
   * @param dayTimestamp - A day to add on with no hit, from a day's add button or the Day Panel
   * @param form - The form it opens
   */
  private _addEventAt(
    hit: Activation.DayHit | undefined,
    origin?: Feedback.PressOrigin,
    dayTimestamp?: number,
    form: AddForm = 'event',
  ): void {
    // A narrow month adds on the day it lists, wherever nothing names another.
    const timestamp =
      hit?.timestamp ??
      dayTimestamp ??
      (this._month.drawsNarrowMonth ? this._month.monthSelectedDay().getTime() : undefined);
    const times =
      timestamp === undefined
        ? AddEvent.newEventTimes(this._newEventDate())
        : AddEvent.newEventTimesOn(timestamp, hit?.allDay ? 'all-day' : hit?.minute);
    // Only a pressed day dates the to-do (backlog item 844).
    const pressed = hit !== undefined || dayTimestamp !== undefined;
    // A press on a grid's hours, its all-day band or a day's date shows what is being added, where
    // the grid will draw it; the Day Panel (`last`) shows nothing under itself.
    const inGrid = pressed && form !== 'last';
    const add =
      form === 'event'
        ? undefined
        : this._sharedAdd(pressed ? times.start : undefined, hit?.minute !== undefined, form);
    if (add && !add.renderSwitch) {
      this._openTodoPopover(add.todo, undefined, origin);
      if (inGrid && this._edits.gridDaysAdd) add.todo.preview?.(true);
      return;
    }
    this._openCreateEventDialog(times, origin, inGrid, hit?.lane, add);
  }

  /**
   * The form shared with a to-do for a press on the calendar (spec §10.1), where a list can take
   * one now. It opens on what this device added last, but for a press in Grid, which always opens
   * on Event and remembers nothing: a pressed hour is where an appointment goes, whoever added a
   * to-do last on a shared screen. + and the Day Panel keep the last one in Grid too.
   *
   * @param day - The pressed day, at the time pressed; undefined for a press on no day
   * @param timed - Whether the press named that time, which dates the to-do to the quarter hour
   * @param form - What opened it
   * @param lists - The lane's lists, where a length was drawn in a list's own lane, which the to-do
   *   half opens on
   * @returns The to-do half and the switch, or undefined where the form adds events alone
   */
  private _sharedAdd(
    day: Date | undefined,
    timed: boolean,
    form: AddForm = 'press',
    lists?: ReadonlyArray<string>,
  ): PopoverModel.SharedAdd | undefined {
    if (this._isBeingEdited || !this._listsTakeTodos) return undefined;
    return this._todos?.sharedAdd?.(this._todoHost, {
      day: day ?? new Date(),
      seeded: day !== undefined,
      events: this._canAddEvents,
      ...(timed && { timed }),
      ...(lists && { lists }),
      ...(form === 'press' && this.effectiveView === 'grid' && { mode: 'event' as const }),
    });
  }

  /**
   * Opens the add form in To-do mode for a press in a list's own lane (backlog item 503), by
   * `day_tap_action` or the card's own `add-event` action: on the lane's first list that can take a
   * to-do, the others in its list picker, due on the day pressed, and in Grid at the quarter hour
   * pressed on each list chosen that keeps times. With the Event | To-do
   * switch where the card can add an event too, whose mode this press never remembers. Nothing
   * where the press was in no such lane, or no list of the lane can take a to-do now, which leaves
   * the press to add as it would on a card whose to-dos take none (`_addEventAt`).
   *
   * @param hit - The day the press landed on, if any
   * @param origin - Where the press was, for the popover to open beside
   * @returns Whether it opened the form
   */
  private _addTodoInLane(
    hit: Activation.DayHit | undefined,
    origin?: Feedback.PressOrigin,
  ): boolean {
    const lane = hit?.lane;
    if (lane === undefined || this._isBeingEdited) return false;
    const lists = this._lanes.lanesDrawn.find((candidate) => candidate.key === lane)?.lists;
    if (!lists || !this._listsTakeTodos) return false;
    const times = AddEvent.newEventTimesOn(hit!.timestamp, hit!.allDay ? 'all-day' : hit!.minute);
    const add = this._todos?.sharedAdd?.(this._todoHost, {
      day: times.start,
      seeded: true,
      events: this._canAddEvents,
      mode: 'todo',
      lists,
      timed: hit!.minute !== undefined,
    });
    if (!add) return false;
    if (add.renderSwitch) this._openCreateEventDialog(times, origin, true, undefined, add);
    else {
      this._openTodoPopover(add.todo, undefined, origin);
      if (this._edits.gridDaysAdd) add.todo.preview?.(true);
    }
    return true;
  }

  /**
   * Opens the event popover on a new event, and refetches once it has saved one.
   *
   * Refuses while the card is being edited: the button is still drawn there, so the
   * preview shows the layout the dashboard will have, but a press on it opens nothing.
   *
   * @param times - The span the new event starts with
   * @param origin - Where the press was, for the popover to open beside
   * @param showNew - Whether a grid shows what is added while the popover is open, one a press drew
   *   or a tap adds: a new event as a block (`_edits.newShown`), and the to-do half's to-do while the form
   *   shows that half (`TodoPopoverSession.preview`)
   * @param lane - The lane the press was in, where the grid draws lanes, whose calendars the
   *   popover starts in
   * @param shared - The to-do half and the switch, for the form shared with a to-do (spec §10.1)
   */
  private _openCreateEventDialog(
    times: Times.EventTimes,
    origin?: Feedback.PressOrigin,
    showNew = false,
    lane?: string,
    shared?: PopoverModel.SharedAdd,
  ): void {
    if (this._isBeingEdited) {
      Logger.debug('Not opening a new event while the card is being edited');
      shared?.todo.dispose();
      this._edits.dropNew();
      return;
    }

    const writable = this._writableCalendars;
    const calendarId = AddEvent.preselectedCalendarId(
      writable,
      this._addEventHiddenIds,
      this._lanes.laneCalendars(lane),
    );
    if (!calendarId) {
      shared?.todo.dispose();
      this._edits.dropNew();
      return;
    }

    // Only the block this press drew carries on into the popover. Any other is left from an
    // earlier one, still open or waiting on its saved event, and gives way.
    let shown = this._edits.heldDraft ? this._edits.newShown : null;
    if (!shown) this._edits.dropNew();
    if (showNew && this._edits.drawsNewEvents) {
      shown ??= {
        times,
        title: '',
        context: this._edits.draftContext(),
        inPopover: false,
        saved: false,
        arrived: false,
      };
      shown.times = times;
      shown.calendarId = calendarId;
      shown.lane ??= lane;
      shown.aside = shared?.mode === 'todo';
      shown.inPopover = true;
      this._edits.newShown = shown;
      this._edits.paintNew();
    }
    const follows = shown !== null && shown.inPopover;
    const todo = showNew && this._edits.gridDaysAdd ? shared?.todo : undefined;

    this._openPopover(
      {
        mode: 'new',
        ...(shared && { shared }),
        calendarId,
        calendars: writable.map((id) => this._popoverCalendar(id)),
        times,
        canEdit: true,
        canDelete: false,
        // Only where a calendar has a say in it; elsewhere the notes' marker alone does.
        ...(this.config.entities.some(EventDetails.decidesCount) && {
          countsFrom: (id, title, notes) =>
            EventDetails.countedFrom(this._eventIn({ start: {}, end: {} }, id), title, notes),
        }),
        anchor: origin,
        // The block stands for the event half: while the form shows a to-do, the grid shows that
        // to-do in its place, and the block comes back with the length it had.
        ...(shared &&
          (follows || todo) && {
            modeShown: (mode) => {
              todo?.preview?.(mode === 'todo');
              if (!shown || this._edits.newShown !== shown) return;
              shown.aside = mode === 'todo';
              this._edits.paintNew();
              this.requestUpdate();
            },
          }),
        // The popover names the calendar it wrote to; one that does not is any that accepts
        // new events.
        updated: (...ids) => {
          shared?.added('event');
          const saved = follows && shown && this._edits.newShown === shown ? shown : null;
          if (saved) {
            saved.saved = true;
            saved.calendarId = ids[0] ?? saved.calendarId;
          }
          return this._refreshAfterWrite(
            ids.length ? { ids } : { feature: Writes.CREATE_EVENT_FEATURE },
            saved ?? undefined,
          );
        },
        unconfirmed: (id) => this._refreshAfterWrite({ ids: [id] }),
        changed: follows
          ? (draft) => {
              if (this._edits.newShown === shown) this._edits.followNew(draft);
              return undefined;
            }
          : undefined,
        closed: follows
          ? () => {
              if (this._edits.newShown === shown) this._edits.newClosed();
              return undefined;
            }
          : undefined,
      },
      (held) => (this._writableCalendars.includes(calendarId) ? held : undefined),
    );
    if (shared?.mode === 'todo') todo?.preview?.(true);
  }

  //-----------------------------------------------------------------------------
  // DATE NAVIGATION
  //-----------------------------------------------------------------------------

  /**
   * The shared Month/Day title, or another layout's heading when the toolbar is shown.
   *
   * It names the page asked for, so a press on the arrows answers at once; the days below stay
   * those of the page whose events have arrived, dimmed, until the new page's land. The month is
   * that of the day the page's list starts from (its first day, or its last for a list read
   * latest first; `Paging.leadingDay`), and for month the month holding most of its weeks, or under
   * `month → start: week` the month of its first day (`_headerMonth`), in full while every month in
   * full fits beside the
   * arrows and in the language's short form while it does not (`_syncMonthFit`), and always in
   * full while the chips show, since they are drawn only where the full month leaves them room.
   * Everything comes from `Intl` in the card's language but the short names, which are the card's.
   *
   * @param chipsShown - Whether this render draws the legend's chips
   * @param step - How it shares the row with the mode button, where one is drawn
   * @param strip - Whether the chips scroll, beside which a shared title keeps the widest month's room
   * @returns The title and its fit inputs; nonshared headings need a toolbar
   */
  private _monthHeading(
    chipsShown: boolean,
    step?: ReturnType<CalendarCardPro['_headingStep']>,
    strip = false,
  ): Toolbar.MonthHeading | undefined {
    // A card without a toolbar draws no date of its own: the way back and the events area say it.
    if (!Config.resolveToolbar(this.config).show) return undefined;
    if (this._sharedMonthTitle()) {
      const { month, mode, budget, tight } = this._sharedTitleStep();
      const back = this._openedStep();
      const title = {
        titleBudget: budget,
        titleModes: this._modes.titleModes,
        titleRoom: strip ? this._titleRoom(month) : undefined,
        factsProbe: this._factsProbe(),
        words: this._titleWords,
      };
      const opened = this._day.dayHeading(
        month === 'short',
        back && { ...back, tight, month, mode },
      );
      if (opened) return { ...opened, ...title };
      const now = new Date();
      const language = this.effectiveLanguage;
      const page = this._pages.pageRange(this._pages.pageRequested, now);
      const day = this._ownTitleDay();
      const date = this._titleDate(page);
      const range = day
        ? MonthRender.monthDayTitle(day, language)
        : Paging.rangeLabel(this._month.weeksSaid ?? page, language, now);
      const seen = this._steps.said;
      // A picked Day names its mode first, as every mode does; then the day in full (spec B §8.5).
      const said = day
        ? this._modes.sayRange(range)
        : seen
          ? this._modes.sayRange(Paging.rangeLabel(seen, language, now))
          : (this._day.dayReturned(range) ?? this._modes.sayRange(range));
      return {
        sharedTitle: true,
        ...title,
        text: Paging.monthHeadingParts(date, language, month),
        reserve: [],
        full: Paging.monthHeadings(language, 'long'),
        shorter: [Paging.monthHeadings(language, 'short')],
        short: month === 'short',
        ...(month === 'short' && { spoken: Paging.monthHeading(date, language, 'long') }),
        tight,
        wraps: back?.wraps,
        range,
        said,
        unsaid: this._pages.datesUnsaid(said),
        languageMark: TextDirection.languageMark(language, this.hass),
      };
    }
    // Beside the chips the short form until the room they leave is measured (`_syncMonthFit`).
    const measured = this._monthFit?.signature === this._monthFitSignature();
    const shortDay = step ? step.month !== 'long' : this._monthFormShort();
    const day = this._day.dayHeading((chipsShown && !measured) || shortDay, step);
    if (day) return day;
    if (this._yearDrawn) return this._year.yearHeading(shortDay || this._yearHeadingNarrow);

    const now = new Date();
    const language = this.effectiveLanguage;
    const page = this._pages.pageRange(this._pages.pageRequested, now);
    // Without a mode button the date is weighed alone, once it is short or the way back joins it.
    const shared =
      step ?? (this._monthFormShort() || this._wayBackName ? this._headingStep() : undefined);
    const form = chipsShown && !this._wayBackName ? 'long' : (shared?.month ?? 'long');
    const own = this._gridDay;
    const range = Paging.rangeLabel(this._month.weeksSaid ?? page, language, now);
    // A page of List's columns can open inside a day the page before began (backlog item 784).
    const inside = this._listColumns?.opensInside;
    const dates = inside
      ? [Render.goesOnName({ timestamp: inside.getTime() }, language), range].join(
          Localize.getTranslations(language).separator,
        )
      : range;
    const { said: seen } = this._steps;
    // What an arrow brought into view since goes before what was said on the way back from a day.
    const said = seen
      ? this._modes.sayRange(Paging.rangeLabel(seen, language, now))
      : (this._day.dayReturned(range) ?? this._modes.sayRange(dates));

    const named = own ?? this._headerMonth(page);
    const text = (of: Paging.HeadingForm) =>
      own
        ? Paging.dayHeadingParts(own, language, of, now)
        : Paging.monthHeadingParts(named, language, of);
    // A day's all with a year, so that one of another year moves neither the chips nor any other day.
    const all = (of: Paging.HeadingForm) =>
      own
        ? Paging.dayHeadings(language, of, now, Zone.at(Zone.year(now) + 1, 0, 1))
        : Paging.monthHeadings(language, of);
    return {
      text: text(form),
      ...(form !== 'long' && { spoken: Paging.monthHeadingText(text('long')) }),
      reserve: all(form),
      full: all('long'),
      short: form !== 'long',
      ...(shared && {
        wraps: !chipsShown && shared.wraps,
        tight: !chipsShown && shared.tight,
        shorter: [all('short'), all('bare')],
      }),
      range,
      said,
      unsaid: this._pages.datesUnsaid(said),
      languageMark: TextDirection.languageMark(language, this.hass),
    };
  }

  /** Whether the card is narrow enough for Year to be headed by its years alone. */
  private get _yearHeadingNarrow(): boolean {
    return this._toolbarWidthPx !== null && this._calendarBodyWidth(this._toolbarWidthPx) < 600;
  }

  /**
   * A day in the month the toolbar's heading names, while the toolbar draws it.
   *
   * @param toolbar - The toolbar this render draws
   * @returns The day, or undefined without a heading on screen
   */
  private _headingMonth(toolbar: Toolbar.HeaderToolbar): Date | undefined {
    if (!toolbar.heading || !Toolbar.drawsToolbar(toolbar)) return undefined;
    return this._headerMonth(this._pages.pageRange(this._pages.pageRequested, new Date()));
  }

  /**
   * The day the heading names a page's month by: the day its list starts from
   * (`Paging.leadingDay`), and for month the first day of the month holding most of its weeks
   * (`Paging.majorityMonth`), since its first row often begins in the month before. For Weeks,
   * whose page is the coming weeks rather than a month, the last day of its top row, so a month's
   * 1st in that row names it, as it does over the month's own rows: one rule for every Month. A
   * month that follows a reader names the month read (`MonthController.namedMonth`).
   *
   * @param page - The page's days
   * @returns A day of the month to name
   */
  private _headerMonth(page: Paging.PageRange): Date {
    if (this.effectiveView === 'month' && this._month.monthStartsAtWeek) {
      return this._month.namedMonth ?? Paging.weeksMonth(this._month.weekOnTop ?? page.start);
    }
    return this.effectiveView === 'month'
      ? (this._month.namedMonth ?? Paging.majorityMonth(page))
      : Paging.leadingDay(page, this._pages.listsNewestFirst);
  }

  /** The configured one-day grid's date, even when it offers no navigation. */
  private _ownTitleDay(): Date | null {
    return !this._day.dayIsOpen &&
      this.effectiveView === 'grid' &&
      ViewConfig.layoutDays(this._fitConfig, 'grid') === 1
      ? Dates.startOfDay(this._pages.pageRange(this._pages.pageRequested).start)
      : null;
  }

  /** The title names the selected day's month, or the month the visible page belongs to. */
  private _titleDate(page: Paging.PageRange): Date {
    return this._day.dayAsked ?? this._ownTitleDay() ?? this._headerMonth(page);
  }

  /** The words of the title Month and Day share, as drawn. */
  private readonly _titleWords: Toolbar.HeadingWords = {};

  /** Names the month in view in those words, without a draw (`MonthHost.nameMonth`). */
  private _nameMonth(): boolean {
    if (!this._sharedMonthTitle() || this._day.dayIsOpen) return false;
    const date = this._titleDate(this._pages.pageRange(this._pages.pageRequested, new Date()));
    const language = this.effectiveLanguage;
    const { month } = this._sharedTitleStep();
    this._titleWords.say?.(Paging.monthHeadingParts(date, language, month));
    this._titleWords.spoken?.say?.(Paging.monthHeading(date, language, 'long'));
    return true;
  }

  /** Month and Day use the same headline rules. */
  private _sharedMonthTitle(): boolean {
    return this._day.dayIsOpen || this.effectiveView === 'month' || this._ownTitleDay() !== null;
  }

  /** Measurements shared across Month and Day instead of tied to the live controls. */
  private _sharedTitleRoom?: {
    signature: string;
    months: Readonly<Record<'long' | 'short', number>>;
    modes: Readonly<Record<HeadingFit.HeadingStep['mode'], number>>;
    fixed: number;
    inset: number;
  };

  /** The shared fit uses the same faces independent of which mode the button shows. */
  private _sharedTitleSignature(): string {
    const toolbar = Config.resolveToolbar(this.config);
    return JSON.stringify([
      this.effectiveLanguage,
      this._toolbarFontGeneration,
      this.config.title_font_size,
      toolbar.show,
      toolbar.size,
      this._modes.titleModes.map(({ label, brief }) => [label, brief]),
    ]);
  }

  /**
   * The widths from which each of `TITLE_STEPS` fits the canonical budget, widest first, so a
   * resize crossing one draws again (`_syncToolbarLabels`).
   */
  private _sharedTitleThresholds(): number[] {
    const room = this._sharedTitleRoom;
    if (!room || room.signature !== this._sharedTitleSignature()) return [];
    return HeadingFit.TITLE_STEPS.map(
      ({ month, mode }) => room.inset + room.months[month] + room.modes[mode] + room.fixed,
    );
  }

  /** All an opened day may say beside its month, drawn to be measured where the chips stand beside it. */
  private _factsProbe(): TemplateResult | undefined {
    const [day, config] = [this._day.dayAsked, this._day.dayConfig];
    return day && config && this._calendarFilter.wantsLegendChips
      ? FactsProbe.renderFactsProbe(day, config, this.weatherForecasts, this.effectiveLanguage)
      : undefined;
  }

  /** The room that takes, measured anew only once it, the fonts, the text's size or the theme change. */
  private _factsRoom: { key: string; theme?: unknown; px: number } = { key: '', px: 0 };

  /**
   * What a shared title takes at its widest: the widest month, the picker's arrow, and the most an
   * opened day may say.
   *
   * @param month - The form it is drawn in
   * @returns The width in CSS pixels, or undefined until it is measured
   */
  private _titleRoom(month: 'long' | 'short'): number | undefined {
    const room = this._sharedTitleRoom;
    if (room?.signature !== this._sharedTitleSignature()) return undefined;
    return room.months[month] + TITLE_ARROW + (this._day.dayIsOpen ? this._factsRoom.px : 0);
  }

  /** Choose one title form and a maximum ink width from the canonical budget. */
  private _sharedTitleStep(width = this._calendarBodyWidth(this._toolbarWidthPx ?? 0)) {
    const room = this._sharedTitleRoom;
    if (!room || room.signature !== this._sharedTitleSignature() || width <= 0) {
      return { ...HeadingFit.TITLE_STEPS[0], budget: undefined, tight: false, wraps: false };
    }
    const step = HeadingFit.titleStep(width - room.inset, room.months, room.modes, room.fixed);
    const mode = this._dayMode(width, step) ?? step.mode;
    const budget = Math.max(0, width - room.inset - room.modes[mode] - room.fixed);
    return { ...step, mode, budget, tight: mode === 'icon', wraps: false };
  }

  /** The form an opened day's mode button takes beside its title, once the row is measured. */
  private _dayMode(
    width: number,
    { month, mode }: HeadingFit.HeadingStep,
  ): HeadingFit.HeadingStep['mode'] | undefined {
    const [back, row] = [this._wayBackRoom, this._openedRow];
    if (!this._day.dayIsOpen || !this._modeWord || !back || !row) return undefined;
    const spare = (form: typeof mode) =>
      this._titleEnd(width, form) - row.months[month] + (form === 'icon' ? row.tight : 0);
    return HeadingFit.dayMode(mode, spare, back.arrow);
  }

  /**
   * How far an opened day's title may go as drawn, or it is cut: what the row leaves beside the mode
   * button and the arrows. What the browser lays out on whole pixels of the device may take one more.
   */
  private _titleEnd(width: number, mode: HeadingFit.HeadingStep['mode']): number {
    const { rest, modes } = this._openedRow!;
    return width - rest - (this._modeWord ? modes[mode] : 0) - TITLE_ARROW - 1;
  }

  /**
   * What the width the month fits in full from depends on, other than the card's width.
   *
   * @returns A string that changes whenever that width might
   */
  private _monthFitSignature(): string {
    if (this._sharedMonthTitle()) return this._sharedTitleSignature();
    return [
      this.effectiveLanguage,
      // The heading row's inline padding follows the view, and an opened day names itself.
      // Beside chips, which leave its name less room, it is measured anew.
      this._day.dayAsked
        ? `day ${this._chipsBeside} ${Zone.year(this._day.dayAsked)}`
        : this._gridDay
          ? 'a day'
          : this.effectiveView,
      String(this._toolbarFontGeneration),
      this._pages.wantsNavigation ? 'navigation' : '',
      String(this.config.title_font_size ?? ''),
      // The arrows beside the month are larger under `large`.
      Config.resolveToolbar(this.config).size,
      // The mode button beside it, as wide as what it says.
      this._modeWord,
    ].join('\u0000');
  }

  /**
   * Whether the month heading takes its short form at the heading row's width now, the card's or,
   * beside a docked sidebar, the calendar column's (`_calendarBodyWidth`): only once a measurement
   * found that every month in full does not fit there, with the same language, view, fonts,
   * navigation, title size and control size.
   *
   * @returns True to draw the short form
   */
  private _monthFormShort(): boolean {
    const fit = this._monthFit;
    if (!fit || this._toolbarWidthPx === null) return false;
    if (fit.signature !== this._monthFitSignature()) return false;
    return this._calendarBodyWidth(this._toolbarWidthPx) < fit.fullFromPx;
  }

  /**
   * Whether the header was last drawn before it was laid out: the card had its width, and its
   * `ha-card`, which lays out what it holds only once it has drawn itself, had not. What an update
   * measures of the header (the date, the chips, the words) is not there then, and a card at full
   * size whose events are at hand draws no second time. The next width delivered, the same or not,
   * comes after that layout and draws again.
   */
  private _headerUnlaid = false;

  /** What the way back takes of the heading row, and the name it was measured with. */
  private _wayBackRoom?: HeadingFit.WayBackWidths & {
    readonly name: string;
    /** The same with a short month, where it names one. */
    readonly short?: HeadingFit.WayBackWidths;
  };

  /** What the heading row shares out while something is open inside the card. */
  private _openedRow?: HeadingFit.OpenedRow;

  /** All the filter's chips as they were last drawn, in pixels, with the gaps around them. */
  private _chipsPx = 0;

  /**
   * Whether a title without a toolbar leaves the way back no room for its words, or only for a short
   * month's.
   */
  private _titleCrowds: boolean | 'short' = false;

  /** Whether the way back names its month short, as last drawn. */
  private _wayBackShort = false;

  /** Which of the way back and the mode button held focus as the coming render began. */
  private _wayBackFocused: 'back' | 'mode' | undefined;

  /**
   * What the way back is measured by: the view it leads to, `month` where it names one, whose room is
   * the widest month's, or `year`, one being as wide as another. '' where nothing is open inside the
   * card.
   */
  private get _wayBackName(): string {
    if (!this._day.dayIsOpen) return this._visit.monthIsOpen ? 'year' : '';
    if (this._day.monthBehind) return 'month';
    return this._layoutView === 'year' ? 'year' : this._modes.layoutName;
  }

  /** The way back from the day opened, or from the month under it. */
  private _wayBack(): TemplateResult | undefined {
    if (this._showsTodos) return undefined;
    const headed = Config.resolveToolbar(this.config).show;
    const crowds = !headed && this._titleCrowds;
    const { alone, brief, short, unlined } = (headed ? this._openedStep() : undefined) ?? {
      alone: !headed,
      brief: crowds === true,
      short: crowds === 'short',
    };
    const form = { alone, brief, short, unlined };
    this._wayBackShort = short === true;
    return this._day.wayBack(form, headed) ?? this._visit.wayBack(form);
  }

  /**
   * How the heading row takes the way back in at a width (`HeadingFit.openedStep`). Undefined where
   * nothing is open inside the card, and until it is measured, which draws it in full.
   *
   * @param headingPx - The row's width, the one it has now unless given
   * @returns The step, with the mode button's form where an open menu keeps that button in the row
   */
  private _openedStep(
    headingPx = this._calendarBodyWidth(this._toolbarWidthPx ?? 0),
  ):
    | (HeadingFit.OpenedStep &
        Partial<HeadingFit.BesideTitle> & { mode?: HeadingFit.HeadingStep['mode'] })
    | undefined {
    const [room, row, fit] = [this._wayBackRoom, this._openedRow, this._monthFit];
    if (!room || !row || headingPx <= 0 || room.name !== this._wayBackName) return undefined;
    if (fit?.signature !== this._monthFitSignature()) return undefined;
    if (this._day.dayIsOpen) {
      const { month, mode, budget, tight } = this._sharedTitleStep(headingPx);
      if (budget === undefined) return undefined;
      // It never takes a mode button's place (spec B §8.2); where there is none, on a phone it
      // stands beside the arrows with no line to set it off, as before.
      const alone = this._modeWord === '' && headingPx < WAY_BACK_LINED;
      const as = (back: HeadingFit.WayBackWidths): HeadingFit.WayBackWidths =>
        alone ? { ...back, lined: back.words } : back;
      const spare = this._titleEnd(headingPx, mode) - row.months[month];
      const line = alone ? 0 : WAY_BACK_LINE;
      const extra = HeadingFit.besideTitle(spare, as(room), line, room.short && as(room.short));
      return { ...extra, month, mode, tight, alone };
    }
    // On a phone no line, whether or not a mode button was there before it.
    const lined = this._modeWord !== '' || headingPx >= WAY_BACK_LINED;
    const stepOf = (back: HeadingFit.WayBackWidths) =>
      HeadingFit.openedStep(headingPx, row, back, this._day.dayIsOpen, lined);
    const long = stepOf(room);
    const brief = room.short && stepOf(room.short);
    // A month is named short before anything of the row gives way to it, the date's words included.
    const short = brief !== undefined && HeadingFit.givesUp(brief) < HeadingFit.givesUp(long);
    const step = { ...(short ? brief : long), short };
    if (!step.alone || !fit.fits || !Menu.hasOpenMenu(this.renderRoot, 'mode')) return step;
    const beside = headingPx - room.arrow - WAY_BACK_LINE;
    return { ...step, brief: true, ...HeadingFit.headingStep(beside, fit.fits), alone: false };
  }

  /**
   * Whether the row takes the way back in as it was drawn before it was measured: everything in full, and
   * what an opened day says beside its name too. Without chips nobody has measured that (`_factsRoom`). The
   * chips ask for their room themselves, after this.
   *
   * @param step - How the row takes it in, as measured
   * @returns Whether drawing it again would change nothing
   */
  private _isAsUnmeasured(step: NonNullable<ReturnType<CalendarCardPro['_openedStep']>>): boolean {
    const { month, alone, brief, tight, wraps, doubled, short } = step;
    if (month !== 'long' || alone || brief || tight || wraps || doubled || short) return false;
    return this._calendarFilter.wantsLegendChips
      ? step.over >= this._factsRoom.px
      : !this.renderRoot.querySelector('.day-facts');
  }

  /** What the row leaves the filter's chips beside a day or a month opened (`FilterHost`). */
  private get _openedChipsRoom(): number | null | undefined {
    if (!this._wayBackName) return undefined;
    const [step, row, room] = [this._openedStep(), this._openedRow, this._wayBackRoom];
    if (!step || !row || !room) return null;
    const { months, facts } = row;
    const gap = Constants.UI.LEGEND_ROW_GAP;
    if (this._day.dayIsOpen) {
      // All the row holds beside them as drawn: the title's budget, which `over` is of, keeps room for
      // the widest mode there is and not for all of the arrows.
      const back = (step.short && room.short) || room;
      const form = step.brief ? 'arrow' : step.alone ? 'words' : 'lined';
      const line = step.brief && !step.alone && !step.unlined ? WAY_BACK_LINE : 0;
      const modePx = row.modes[step.mode ?? 'full'];
      const width = this._calendarBodyWidth(this._toolbarWidthPx ?? 0) - row.rest - modePx;
      return width - months[step.month] - TITLE_ARROW - back[form] - line - facts - gap;
    }
    // An opened month stands in the form its title takes, and its picker's arrow is not in `over`.
    const date = months[this._sharedTitleStep().month] - months.short + TITLE_ARROW;
    return step.over - facts - Math.max(0, date) - gap;
  }

  /** What the mode button says, which its width and so the date's room follow. */
  private _modeWord = '';

  /** Whether the toolbar last drew the filter's chips in the heading row. */
  private _chipsBeside = false;

  /** Whether the mode button is left out for want of room, which then keeps the widths it was measured at. */
  private _modeLeftOut = false;

  /**
   * The widths the heading row gives way at, for the month it names now (`HeadingFit.fitsNaming`), or
   * undefined until they are measured. What is drawn and what a resize looks out for read the same.
   */
  private _headingFits(): number[] | undefined {
    const fit = this._monthFit;
    if (!fit?.fits || fit.signature !== this._monthFitSignature()) return undefined;
    if (this._day.dayIsOpen || this._yearDrawn || this._gridDay) return fit.fits;
    const page = this._pages.pageRange(this._pages.pageRequested, new Date());
    return HeadingFit.fitsNaming(fit.fits, fit.spares?.[Zone.month(this._headerMonth(page))] ?? 0);
  }

  /** The ways the heading row gives way in: a day's name lets go of its year before the button gives up anything. */
  private get _headingSteps(): ReadonlyArray<HeadingFit.HeadingStep> {
    return this._gridDay ? HeadingFit.DAY_STEPS : HeadingFit.HEADING_STEPS;
  }

  /**
   * How the heading row shares its width between the date and the mode button now
   * (`HeadingFit.headingStep`): in full until a measurement says what fits. Without a button the
   * shorter dates are measured once the full one does not fit, so until then it is the short one.
   */
  private _headingStep(): HeadingFit.HeadingStep & { wraps: boolean; tight: boolean } {
    if (this._sharedMonthTitle()) return this._sharedTitleStep();
    const opened = this._openedStep();
    if (opened) return { mode: 'full', ...opened };
    const fits = this._headingFits();
    if (!fits || this._toolbarWidthPx === null) {
      const step = this._headingSteps[this._monthFormShort() ? 1 : 0];
      return { ...step, wraps: false, tight: false };
    }
    const step = HeadingFit.headingStep(
      this._calendarBodyWidth(this._toolbarWidthPx),
      fits,
      this._headingSteps,
    );
    return { ...step, tight: step.mode === 'icon' && !step.wraps && this._modeWord !== '' };
  }

  /**
   * Measures the heading row's width from which every month in full fits in it beside the arrows,
   * and re-renders when that moves the month into the other form at this width.
   *
   * The heading row's width is the one `_monthFormShort` compares with it: the card's, or beside a
   * docked sidebar the calendar column's (`_calendarBodyWidth`), where the heading row is drawn. So
   * the answer is the same whether it was measured with the sidebar open or closed, and in any
   * layout whose row has the same padding.
   *
   * The heading's room is everything from its own start to the row's end, less the arrows, when
   * there are any, and the gap before the group at the row's end, which is drawn either way:
   * where the filter is folded the arrows keep to the row's end, and where the chips show the
   * month is drawn in full regardless. The heading's start is read against the block that holds
   * it with the title, which begins the row: while the sidebar slides, that block is drawn moved
   * by a transform the row is not (`todos/slide.ts`), so the two boxes are never compared. The
   * months in full are measured in a
   * hidden copy laid over one another, in the heading's own font, so the answer is the same
   * whichever form is drawn, and nothing the answer changes feeds back into it. The form never
   * changes the card's height, so this may act at once, inside a resize too.
   *
   * Only ever reads layout that exists. Without it — a card not laid out yet, a section folded
   * away, or a test environment with no layout engine — every box is empty, and nothing is
   * concluded.
   */
  private _syncMonthFit(): void {
    if (!this.isConnected) return;
    const row = this.renderRoot.querySelector<HTMLElement>('.toolbar-heading');
    const month = row?.querySelector<HTMLElement>('.toolbar-month');
    const probe = month?.querySelector<HTMLElement>('.toolbar-month-probe');
    if (!row || !month || !probe) return this._syncTitleRoom();
    this._watchToolbarFonts();

    // In the card's own pixels: the overlay's card is first measured while the overlay still grows,
    // as in `_syncHeadingMiddle`.
    const widthOf = RowFit.widthsIn(row);
    const rowWidth = widthOf(row);
    const headingWidth = this._calendarBodyWidth(widthOf(this));
    const full = widthOf(probe);
    this._headerUnlaid = headingWidth > 0 && rowWidth <= 0;
    if (headingWidth <= 0 || full <= 0 || rowWidth <= 0) return;
    const block = month.closest<HTMLElement>('.toolbar-title, .toolbar-identity') ?? month;
    const scaled = RowFit.isScaled(row);
    const monthBox = scaled ? RowFit.laidBox(month, block) : month.getBoundingClientRect();
    const blockBox = scaled ? { left: 0, right: block.offsetWidth } : block.getBoundingClientRect();

    const style = getComputedStyle(row);
    const gap = parseFloat(style.columnGap) || 0;
    // The group at the row's end is drawn with or without the arrows, and costs a gap either way.
    // Its own width grows while the chips show, so the arrows' group is what is read.
    const navigation = row.querySelector<HTMLElement>('.date-navigation');
    const navigationRoom = row.querySelector('.toolbar-heading-end')
      ? (navigation ? widthOf(navigation) : 0) + gap
      : 0;
    const content =
      rowWidth - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0);
    const inset =
      style.direction === 'rtl' ? blockBox.right - monthBox.right : monthBox.left - blockBox.left;
    const room = content - inset;
    // Half a pixel of give: layout widths are fractional, and a month that fits exactly must
    // not be judged short by the rounding.
    let fullFromPx = headingWidth + full - (room - navigationRoom) - 0.5;

    // Beside a mode button each form of the date is weighed with each of the button's.
    const probes = [...row.querySelectorAll('.toolbar-month-probe')];
    const own = this._gridDay !== null;
    const sharedTitle = this._sharedMonthTitle();
    const sharedSignature = sharedTitle ? this._sharedTitleSignature() : undefined;
    const [long, short, measuredBare] = probes.map((each) =>
      HeadingFit.probeWidth(each, widthOf, !sharedTitle && (this._day.dayIsOpen || own)),
    );
    const bare = measuredBare ?? short;
    // Without one the date alone gives way.
    const [word = 0, brief = 0, icon = 0] = [
      ...row.querySelectorAll('.mode-measure:not(.title-mode-measure) > .mode-button'),
    ].map(widthOf);
    const between = navigation && icon > 0 ? 8 : 0;
    const rest = headingWidth - room + navigationRoom - 0.5;
    const kept = this._modeLeftOut ? this._monthFit : undefined;
    const measured = !kept && short !== undefined;
    const fits = measured
      ? HeadingFit.headingFits({
          months: { long, short, bare },
          modes: { full: word, brief, icon },
          rest: rest + between,
          tight: navigation && icon > 0 ? HEADING_TIGHT : 0,
          steps: this._headingSteps,
        })
      : kept?.fits;
    // How much narrower than the widest each month is, short, so its year goes only where it must.
    const shorts = sharedTitle ? [] : [...(probes[1]?.children ?? [])].map(widthOf);
    const widest = Math.max(...shorts);
    const spares = shorts.map((width) => widest - width);

    // The resize observer reads the new width back from here (`_syncToolbarLabels`).
    const wasShort = this._monthFormShort();
    const strip = row.classList.contains('chips-scroll');
    const now = () => {
      const opened = this._openedStep();
      return JSON.stringify([
        this._headingStep(),
        opened && this._isAsUnmeasured(opened) ? undefined : opened,
        // Beside a strip the title keeps this room too (`_titleRoom`).
        strip && this._day.dayIsOpen && this._factsRoom.px,
      ]);
    };
    const was = now();
    if (sharedSignature !== undefined && short !== undefined) {
      const widestMode = (mode: HeadingFit.HeadingStep['mode']) =>
        Math.max(
          0,
          ...[...row.querySelectorAll(`.title-mode-measure > [data-form="${mode}"]`)].map(widthOf),
        );
      const arrow = row.querySelector('.title-arrow-probe');
      const fixed = 2 * (arrow ? widthOf(arrow) : 0) + TITLE_ARROW;
      this._sharedTitleRoom = {
        signature: sharedSignature,
        months: { long, short },
        modes: { full: widestMode('full'), brief: widestMode('brief'), icon: widestMode('icon') },
        fixed,
        inset: headingWidth - content,
      };
      // The shared title is in full from where its own budget says, not the live row's.
      fullFromPx = this._sharedTitleThresholds()[0]!;
    }
    const back = row.querySelector<HTMLElement>('.day-way-back > span');
    const before = this._wayBackName ? this._openedRow : undefined;
    this._openedRow = before;
    if (back && short !== undefined) {
      const { spare = 0, ...widths } = this._wayBackWidths(back);
      this._wayBackRoom = widths;
      back.parentElement!.style.marginInlineStart = spare > 0 ? `${spare.toFixed(2)}px` : '';
      const chips = row.querySelector('.toolbar-legend:not([data-motion]) .legend-chips');
      // The gaps beside them, and as much again as keeps them apart from an opened day's name.
      const chipsPx = chips ? widthOf(chips) + 3 * Constants.UI.LEGEND_ROW_GAP : this._chipsPx;
      const said = row.querySelector('.facts-probe');
      const icons = said?.querySelector('.weather-icon-room') !== null;
      // The button's word and the chips are in the same text size.
      const key = JSON.stringify([said?.textContent, icons, sharedSignature, word, chipsPx]);
      const theme = this.safeHass?.themes;
      if (key !== this._factsRoom.key || theme !== this._factsRoom.theme) {
        const px = said ? FactsProbe.factsRoom(said, widthOf, DAY_FACTS_GAP) : 0;
        this._factsRoom = { key, theme, px };
      }
      this._openedRow = {
        months: { long, short, bare },
        // The most a day may say, so one without a forecast beside one with it moves no chip.
        facts: this._factsRoom.px,
        // Left out, or gone with a narrow month's only mode, it takes what it took.
        modes:
          kept || !word
            ? (before?.modes ?? { full: 0, brief: 0, icon: 0 })
            : { full: word + between, brief: brief + between, icon: icon + between },
        rest,
        nav: navigationRoom,
        // Folded, they need what they did as they were drawn.
        chips: this._calendarFilter.wantsLegendChips ? (this._chipsPx = chipsPx) : 0,
        tight: navigation ? HEADING_TIGHT : 0,
      };
    }
    this._monthFit = {
      signature: this._monthFitSignature(),
      fullFromPx,
      ...(fits && { fits, spares }),
    };
    this._monthFits.delete(this._monthFit.signature);
    this._monthFits.set(this._monthFit.signature, this._monthFit);
    if (this._monthFits.size > 4) this._monthFits.delete(this._monthFits.keys().next().value!);
    if (this._monthFormShort() !== wasShort || now() !== was) {
      Logger.debug(
        `Month heading ${wasShort ? 'fits in full' : 'shortened'} at ${Math.round(headingWidth)}px`,
      );
      this.requestUpdate();
    }
  }

  /**
   * What the way back takes of a row, in each of its forms, with the gap after it. Its words are
   * measured whichever is drawn.
   *
   * @param words - Its words
   * @returns The widths, and the name they are of
   */
  private _wayBackWidths(words: HTMLElement): HeadingFit.WayBackWidths & {
    name: string;
    short?: HeadingFit.WayBackWidths;
    spare?: number;
  } {
    const style = getComputedStyle(words);
    const arrow = (parseFloat(style.fontSize) || 14) * WAY_BACK_ARROW;
    const widthsOf = (px: number): HeadingFit.WayBackWidths => {
      const alone = Math.ceil(px + arrow) + WAY_BACK_PADDING + WAY_BACK_GAP;
      return {
        lined: alone + WAY_BACK_LINE,
        words: alone,
        arrow: Math.max(WAY_BACK_LEAST, Math.ceil(arrow) + WAY_BACK_ARROW_PADDING) + WAY_BACK_GAP,
      };
    };
    const name = this._wayBackName;
    if (!this._day.monthBehind) return { name, ...widthsOf(words.scrollWidth) };
    // By the widest month there is, so turning from one to the next changes nothing of the row.
    const pen = document.createElement('canvas').getContext('2d');
    // The shorthand is empty where an element has figures of one width, which a canvas knows nothing of.
    if (pen) pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const own = words.scrollWidth / (words.textContent?.trim().length || 1);
    const widthOf = (said: string) => (pen ? pen.measureText(said).width : said.length * own);
    const widest = (form: Paging.MonthForm) =>
      Math.max(
        ...Array.from({ length: 12 }, (_, month) =>
          widthOf(Paging.monthName(Zone.at(2026, month, 1), this.effectiveLanguage, form)),
        ),
      );
    const [long, short] = [widest('long'), widest('short')];
    // The room of the widest stays free before a narrower one, so a title beside it breaks its lines alike.
    const spare = (this._wayBackShort ? short : long) - widthOf(words.textContent?.trim() ?? '');
    const isWord = !words.parentElement?.classList.contains('brief');
    return { name, ...widthsOf(long), short: widthsOf(short), spare: isWord ? spare : 0 };
  }

  /**
   * Without a toolbar's date the way back stands at the end of the title's line: as its arrow alone
   * where its words would wrap the title, so the card grows no line for them.
   */
  private _syncTitleRoom(): void {
    if (!this._wayBackName) this._titleCrowds = false;
    const words = this.renderRoot.querySelector<HTMLElement>('.day-way-back > span');
    const title = this.renderRoot.querySelector<HTMLElement>('.header-container .card-header');
    const row = title?.closest<HTMLElement>('.todo-title-row, .toolbar-heading, .header-container');
    const beside = [...(row?.children ?? [])].find((each) => each.contains(words));
    if (!words || !title || !row || !beside || Config.resolveToolbar(this.config).show) return;
    const drawn = row.getBoundingClientRect().width;
    if (drawn <= 0) return;

    // On one line, whichever it stands on now, and in the card's own pixels, as in `_syncMonthFit`.
    const own = row.offsetWidth / drawn;
    const widthOf = (part: Element | Range) => part.getBoundingClientRect().width * own;
    const text = document.createRange();
    text.selectNodeContents(title);
    title.style.whiteSpace = 'nowrap';
    const needed = widthOf(text);
    title.style.whiteSpace = '';

    const { paddingInlineStart, paddingInlineEnd, columnGap } = getComputedStyle(row);
    const around = [
      paddingInlineStart,
      paddingInlineEnd,
      columnGap,
      getComputedStyle(title).marginInlineStart,
    ].reduce((sum, each) => sum + (parseFloat(each) || 0), 0);
    const others = widthOf(beside) - widthOf(words.parentElement!);
    const back = this._wayBackWidths(words);
    const lacks = ({ words: px }: HeadingFit.WayBackWidths) =>
      needed > widthOf(row) - around - others - (px - WAY_BACK_GAP) + 0.5;
    const crowds = lacks(back) && (back.short && !lacks(back.short) ? 'short' : true);
    if (crowds === this._titleCrowds) return;
    this._titleCrowds = crowds;
    this.requestUpdate();
  }

  /**
   * Centers the controls beside the month on its capitals: writes how far the middle of the
   * month's capital letters stands above the foot of the heading row
   * (`--calendar-card-heading-middle`), which the stylesheet sets the middle of the arrows
   * and of each chip on. So they read as level with the month's words, as they would not with
   * their bottom edges on its baseline: a pill much taller than the letters then rises far above
   * them.
   *
   * Read from an empty box at the start of the month's words, one capital tall (`1cap`) and
   * standing on their baseline. The shared title's row can have another line for Back, so use
   * the title's own foot there. Measuring the whole row would let the controls' margin increase
   * the next measurement every time the card updates. Written straight onto the row, which
   * no render binds a style to, and only when it changed, so it costs no render. Until it is
   * first written, the stylesheet stands in 15px.
   *
   * Only ever reads layout that exists: a row with no height (the card hidden, or not yet laid
   * out) writes nothing. Both boxes are read in the viewport's coordinates, so a card scrolled
   * above the viewport, whose boxes read negative, measures the same height as one in view.
   *
   * Written in the card's own pixels, which the viewport's are not where an ancestor scales the
   * card: the overlay grows from a tenth of its size as it opens, and its card is first measured
   * then, when a height read in the viewport's pixels came out a tenth of the true one and stayed.
   * `offsetWidth` is whole pixels, so a row within a pixel of it is not scaled, as `title-fit.ts`
   * reads a row.
   */
  private _syncHeadingMiddle(): void {
    const row = this.renderRoot.querySelector<HTMLElement>('.toolbar-heading');
    const marker = row?.querySelector<HTMLElement>('.toolbar-month-cap');
    if (!row || !marker) return;
    const line = row.classList.contains('shared-title-row')
      ? marker.closest<HTMLElement>('.toolbar-title')
      : row;
    if (!line) return;
    let rowBox = line.getBoundingClientRect();
    if (rowBox.height <= 0) return;
    let cap = marker.getBoundingClientRect();
    // While the overlay grows, WebKit moves it on between two readings (`row-fit.ts`): read again
    // until the row stands where it did.
    for (let tries = 0; tries < 4; tries++) {
      const again = line.getBoundingClientRect();
      if (again.bottom === rowBox.bottom && again.width === rowBox.width) break;
      rowBox = again;
      cap = marker.getBoundingClientRect();
    }
    const scale =
      Math.abs(rowBox.width - line.offsetWidth) < 1 ? 1 : rowBox.width / line.offsetWidth || 1;

    const foot = rowBox.bottom - (parseFloat(getComputedStyle(line).paddingBottom) || 0) * scale;
    const value = `${Math.max(0, (foot - (cap.top + cap.bottom) / 2) / scale).toFixed(2)}px`;
    if (row.style.getPropertyValue('--calendar-card-heading-middle') !== value) {
      row.style.setProperty('--calendar-card-heading-middle', value);
    }
  }

  /**
   * Gives the lanes' band the corners of the docked sidebar's blocks (backlog item 619), written on
   * the dock (`--todo-dock-radius`), so a card without lists, which has no dock, is never touched
   * here. The sidebar's first block no longer meets the band: its heading stands at the top of the
   * dock, level with the calendar's, and the blocks start the density's room under it (backlog
   * item 662).
   */
  private _syncDockRadius(): void {
    const dock = this.renderRoot.querySelector<HTMLElement>('ha-card > .todo-dock');
    if (!dock) return;
    const block = dock.querySelector(':scope > .todo-sidebar > .todo-sb .todo-sb-block');
    const radius = block ? getComputedStyle(block).borderStartStartRadius : '';
    if (!/^\d*\.?\d+px$/.test(radius)) dock.style.removeProperty('--todo-dock-radius');
    else if (dock.style.getPropertyValue('--todo-dock-radius') !== radius) {
      dock.style.setProperty('--todo-dock-radius', radius);
    }
  }

  /** How a picker beside a to-do's field draws. */
  private _fieldPickerLook() {
    return {
      dark: this._panelsDark(),
      language: this.effectiveLanguage,
      ...this._panelFeedback,
    };
  }

  /**
   * Opens a picker beside a to-do's field, once the page has the dialogs.
   *
   * @param field - The field
   * @param didClose - Runs where it never opens, as it does once it has closed
   * @param open - Opens it
   * @returns What discards it, or nothing where there is none
   */
  private _openFieldPicker(
    field: HTMLButtonElement,
    didClose: () => void,
    open: (dialogs: DialogsLoader.Dialogs) => HTMLElement | undefined,
  ): (() => void) | undefined {
    let discarded = false;
    let picker: HTMLElement | undefined;
    const waits = this._withDialogs(
      (dialogs) => {
        if (discarded) return;
        picker = open(dialogs);
        if (!picker) didClose();
      },
      didClose,
      field,
    );
    if (!waits && !picker) return undefined;
    return () => {
      discarded = true;
      picker?.remove();
    };
  }

  /** Builds the Month conventions the heading, event and to-do pickers share. */
  private _datePickerCalendar(now = new Date()): DatePicker.DatePickerCalendar {
    const month =
      this.effectiveView === 'month'
        ? this.effectiveConfig
        : this._pages.drawnConfig(this._pages.pageRequested, 'month', now);
    return {
      firstDay: this._firstDayOfWeek,
      todayColor: this._resolvedColor(month.today_indicator_color),
      tints: MonthRender.monthTintProperties(month),
      isWeekend: (day) => FormatUtils.isWeekendDate(day, this.hass),
      weekNumber:
        month.show_week_numbers === null
          ? undefined
          : (start, row) => MonthDay.monthWeekNumber(start, row, month),
    };
  }

  /** Opens the card's date panel without changing the page until a day is chosen. */
  private _openDatePicker(button: HTMLElement, pressed: Toolbar.ButtonPress | undefined): void {
    if (this._isBeingEdited || this._datePicker) return;
    const now = new Date();
    const { pageRequested: requested, pagesAsked } = this._pages;
    const view = this.effectiveView;
    const config = this.config;
    const language = this.effectiveLanguage;
    const calendar = this._datePickerCalendar(now);
    const zone = Zone.currentRevision();
    const page = this._pages.pageRange(requested, now);
    const opened = this._day.dayAsked;
    const inYear = this._yearDrawn;
    // Weeks browsed to have no day picked in them.
    const browsed = opened ? null : this._month.browsedDay;
    const date =
      opened ??
      browsed ??
      (inYear ? this._year.yearDay : null) ??
      this._month.headingDayOnPage(requested, now) ??
      (view === 'month' || this._pages.carriedDay !== null ? this._pages.dateInView(now) : null) ??
      (view === 'month' ? this._month.monthOwnDay(requested, now) : this._headerMonth(page));
    const current = () =>
      button.isConnected &&
      this.isConnected &&
      !this.hidden &&
      this._pages.wantsNavigation &&
      !this._isBeingEdited &&
      this.config === config &&
      this.effectiveView === view &&
      // What was scrolled to becomes the page as it comes to rest or its events are there, which is no
      // other page to a viewer.
      (this._pages.pageRequested === requested ||
        this._pages.pagesAsked === pagesAsked ||
        this._pages.pageRange(this._pages.pageRequested).start.getTime() ===
          page.start.getTime()) &&
      this._day.dayAsked?.getTime() === opened?.getTime() &&
      this.effectiveLanguage === language &&
      this._firstDayOfWeek === calendar.firstDay &&
      Zone.currentRevision() === zone;
    button.focus({ preventScroll: true });
    const anchor = originOf(button);
    const params: DatePicker.DatePickerParams = {
      date,
      ...(browsed && { unselected: true }),
      ...calendar,
      language,
      anchor: anchor && {
        ...anchor,
        ...(pressed && { pointerType: pressed.pointerType }),
        below: true,
      },
      keyboard: pressed === undefined,
      dark: this._panelsDark(),
      ...this._panelFeedback,
      pick: (day) => {
        if (!current()) return;
        if (opened) {
          this._day.slideToDay(day);
          return;
        }
        if (inYear) {
          this._year.showYearOf(day);
          return;
        }
        this._pages.slidePage(() => this._pages.goToPickedDate(Paging.pageKey(day)));
        this._pages.keepHeadingDay(day);
        this.requestUpdate();
      },
      attach: (close) => {
        const opened = { close, current };
        this._datePicker = opened;
        if (!current()) queueMicrotask(close);
        return () => {
          if (this._datePicker === opened) this._datePicker = undefined;
          return undefined;
        };
      },
    };
    this._showDialog(DialogNames.DATE_PICKER_TAG, params);
  }

  //-----------------------------------------------------------------------------
  // REFRESH
  //-----------------------------------------------------------------------------

  /** Whether anything on screen is still loading: the card's events, or the year's. */
  private get _loadsNow(): boolean {
    return this.isLoading || (this._yearDrawn && this._year.yearLoads);
  }

  /**
   * The refresh button, when the configuration asks for it.
   *
   * Named by Home Assistant's own word, as the add button is. While the card is being edited
   * it is drawn and a press does nothing.
   *
   * @returns Button description for the wrapper, or undefined for none
   */
  private _refreshButton(): Toolbar.RefreshButton | undefined {
    const toolbar = Config.resolveToolbar(this.config);
    if (!toolbar.show || !toolbar.refresh) return undefined;

    return {
      label: this._haString('ui.common.refresh'),
      phase:
        this._refreshPhase !== 'idle' ? this._refreshPhase : this._loadsNow ? 'turning' : 'idle',
      unasked: this._refreshPhase === 'idle' && this._loadsNow,
      onActivate: () => {
        if (this._isBeingEdited) {
          Logger.debug('Not refreshing from the toolbar while the card is being edited');
          return;
        }
        this._requestRefresh();
      },
    };
  }

  /**
   * Loads the events again because someone asked to: the refresh button, or a `refresh` tap
   * or hold action.
   *
   * Shows that it did, wherever it is shown: on the refresh button, or in the card's corner
   * where there is none. It turns for at least one turn (`REFRESH_MIN_TURN`) and for as long
   * as the load takes, then shows a check, or an alert where a calendar could not be loaded,
   * for `REFRESH_CONFIRMATION`. On a fast network the load ends within a frame or two, and
   * without the minimum a press would show nothing at all. A load the card starts by itself
   * shows only while it lasts, with nothing after.
   *
   * The outcome is the one on screen. Where another load replaced this one before it answered
   * (a page turned, the card was edited, a calendar was written to), this one commits nothing,
   * so the sequence keeps turning until the card is done loading, and reads that load's.
   *
   * Does nothing until all of that is over, nor while any load is under way, so a second
   * press never starts a second request beside the first, nor before the card's first load
   * has drawn anything. The guard is here rather than in `refreshEvents`, which a calendar
   * write must still be able to force.
   */
  private _requestRefresh(): void {
    // Every list is subscribed afresh, beside the calendars' load (spec §7.10); a to-do-only card
    // has nothing else to load.
    this._todos?.refresh?.(this._todoHost);
    if (this._todoSetup.kind === 'todo-only') return;
    this._year.refreshYear();
    if (this._refreshPhase !== 'idle') {
      Logger.debug('Not refreshing: the last refresh is still showing');
      return;
    }
    if (this.isLoading || this.isInitialLoad) {
      Logger.debug('Not refreshing: a load is already under way');
      return;
    }
    Logger.debug('Refreshing on request');
    const ticket = ++this._refreshTicket;
    const startedAt = Date.now();
    this._setRefreshPhase('turning');
    const load = this.refreshEvents();
    // `updateEvents` takes its own ticket before it first awaits, so this is that ticket.
    const generation = this._eventRequestGeneration;
    void load
      .then(
        () => false,
        () => true,
      )
      .then((rejected) => {
        if (ticket !== this._refreshTicket) return;
        // One that replaced it, or days in view beside the page, may still be on their way.
        const isReplaced = generation !== this._eventRequestGeneration && this.isLoading;
        this._refreshAwaitsLoad = { ticket, startedAt, rejected: rejected && !isReplaced };
        this.requestUpdate();
      });
  }

  /**
   * Show how a refresh someone asked for ended, once it has turned for its minimum, and then
   * end it.
   *
   * @param startedAt - When it was asked for
   * @param rejected - Whether the load came to nothing; else it failed where the notice names a calendar
   */
  private _showRefreshOutcome(startedAt: number, rejected: boolean): void {
    const turnLeft = Math.max(0, Constants.TIMING.REFRESH_MIN_TURN - (Date.now() - startedAt));
    this._refreshPhaseTimer = setTimeout(() => {
      const failed = rejected || this._namedFailures.length > 0;
      if (failed) this._failuresSaid += 1;
      this._setRefreshPhase(failed ? 'failed' : 'done');
      this._refreshPhaseTimer = setTimeout(
        () => this._settleRefreshPhase(),
        Constants.TIMING.REFRESH_CONFIRMATION,
      );
    }, turnLeft);
  }

  /**
   * Why the day of the Day Panel, of Month's Day List or an opened one is empty where the filter hides the events it holds
   * (backlog item 782), with a button that shows them. A day without any, and one a failed calendar
   * may fill, say nothing here.
   *
   * @param day - The day, at local midnight
   * @param config - What decides the day's events, as its rows are listed
   * @param loaded - The events of the load the day is drawn from, where that is not the card's own
   * @returns The words and the button, or undefined where the filter took nothing from the day
   */
  private _filterEmptied(
    day: Date,
    config: Types.Config,
    loaded: ReadonlyArray<Types.CalendarEventData> = this._heldEvents,
  ): TemplateResult | undefined {
    if (this._calendarFilter.activeHiddenCalendars.size === 0) return undefined;
    const events = loaded.filter((event) => !Visibility.entryHidden(event, this._visibility));
    const held = MonthDay.monthDayEvents(events, config, day, this.effectiveLanguage, this.hass);
    const text = held.length > 0 ? this._calendarFilter.emptiedText() : undefined;
    return text === undefined
      ? undefined
      : Render.renderCalendarsHidden(
          this.effectiveLanguage,
          this.hass,
          () => this._calendarFilter.setAllCalendars(true),
          text,
        );
  }

  /** Asks for the events again from a failed calendar's row, as the refresh button does. */
  private _retryFailed(): void {
    if (this._isBeingEdited) {
      Logger.debug('Not retrying while the card is being edited');
      return;
    }
    // Drawn unavailable then, it stays focusable and still hears a press.
    if (this._refreshPhase !== 'idle') {
      Logger.debug('Not retrying: the last refresh is still showing');
      return;
    }
    // Year asks the calendars that failed, and no other.
    if (this._yearDrawn) this._year.retryYear();
    else this._requestRefresh();
  }

  /**
   * Gives focus somewhere to go where a Retry that held it went with its row: the refresh button
   * that shows how the load ended, else the toolbar's first control, else the card.
   */
  private _handFocusFromRetry(): void {
    const held = this._retryHeldFocus;
    this._retryHeldFocus = false;
    if (!held) return;
    const root = this.renderRoot;
    const active = this._focusedInCard();
    if (active !== null && active !== root.querySelector('ha-card')) return;
    this._takeFocusBack();
  }

  /** Focuses the refresh button, else the toolbar's first control, else the card. */
  private _takeFocusBack(): void {
    const root = this.renderRoot;
    const target =
      root.querySelector<HTMLElement>('.refresh-button') ??
      root.querySelector<HTMLElement>('.card-toolbar button') ??
      root.querySelector<HTMLElement>('.card-tap-control');
    if (target) target.focus({ preventScroll: true });
    else Render.focusCard(root.querySelector<HTMLElement>('ha-card'));
  }

  /**
   * Show how a refresh ended, once the card is done loading: the load that replaced it where one did, and
   * the days in view beside the card's page.
   */
  private _syncReplacedRefresh(): void {
    const awaiting = this._refreshAwaitsLoad;
    if (!awaiting || this.isLoading || (!this._yearDrawn && this._endless?.awaitsInView)) return;
    this._refreshAwaitsLoad = null;
    if (awaiting.ticket !== this._refreshTicket) return;
    this._showRefreshOutcome(awaiting.startedAt, awaiting.rejected);
  }

  /**
   * Move a refresh someone asked for on to its next step, and draw it.
   *
   * @param phase - The step
   */
  private _setRefreshPhase(phase: Toolbar.RefreshPhase): void {
    this._refreshPhase = phase;
    this.requestUpdate();
  }

  /**
   * End a refresh someone asked for wherever it stands, with nothing left to move it on.
   * Also on disconnect, so a card put back is never stuck showing one.
   */
  private _settleRefreshPhase(): void {
    this._refreshTicket++;
    this._refreshAwaitsLoad = null;
    clearTimeout(this._refreshPhaseTimer);
    this._refreshPhaseTimer = undefined;
    if (this._refreshPhase !== 'idle') this._setRefreshPhase('idle');
  }

  //-----------------------------------------------------------------------------
  // SEARCH
  //-----------------------------------------------------------------------------

  /**
   * The search button, when the configuration asks for it and the card has its date navigation:
   * a picked result pages the card, and home is the way back. A card with lists alone has no date
   * navigation and pages nothing, since a pick opens a to-do's details, so it needs none there.
   *
   * Named by Home Assistant's own word, as refresh is. While the card is being edited it is drawn
   * and a press does nothing.
   *
   * @returns Button description for the wrapper, or undefined for none
   */
  private _searchButton(): Toolbar.SearchButton | undefined {
    const toolbar = Config.resolveToolbar(this.config);
    if (!toolbar.show || !toolbar.search) return undefined;
    if (!toolbar.navigation && this._todoSetup.kind !== 'todo-only') return undefined;

    return {
      label: this._haString('ui.common.search'),
      onActivate: (button, pressed) => this._openSearch(button, pressed),
    };
  }

  /**
   * Opens the search panel below the magnifier, through Home Assistant's dialog manager as the
   * event popover is, and readies the year-wide load it searches (`SearchSession.prepare`).
   *
   * The magnifier takes focus first, so focus comes back to it when the panel closes, whichever
   * browser pressed it: Home Assistant and the dialog itself both give focus back to what held it
   * when the panel opened, and Safari leaves a pressed button unfocused. Nothing opens while the
   * card is being edited.
   *
   * @param button - The magnifier
   * @param pressed - Where a pointer pressed it, and with what; undefined for a key
   */
  private _openSearch(button: HTMLElement, pressed: Toolbar.ButtonPress | undefined): void {
    if (this._isBeingEdited) {
      Logger.debug('Not searching while the card is being edited');
      return;
    }
    const session = (this._search ??= new SearchSession(() => this._searchHost(), {
      picked: (row) => this._pickSearchResult(row),
      gone: () => this._searchGone(),
    }));
    if (session.isOpen) return;
    this._letPickGo();
    this._todos?.cancelSearchReveal?.(this._todoHost);
    session.prepare();

    button.focus({ preventScroll: true });
    this._searchPanelGone = false;
    const at = originOf(button);
    const params: SearchPanel.SearchPanelParams = {
      source: session,
      anchor: at && { ...at, ...(pressed && { pointerType: pressed.pointerType }), below: true },
      // Over the card: the magnifier ends the row, so the panel hangs back across it.
      hang: getComputedStyle(button).direction === 'rtl' ? 'right' : 'left',
      dark: this._panelsDark(),
      ...this._panelFeedback,
      language: this.effectiveLanguage,
      pastOpacity: this.effectiveConfig.past_event_opacity / 100,
    };
    this._showDialog(DialogNames.SEARCH_PANEL_TAG, params);
    Logger.debug('Opened the search panel');
  }

  /**
   * What a search reads of the card: its calendars and how it matches events to them, the view
   * on screen's configuration, the events it holds, the calendars the filter hides and the
   * entries the visibility conditions hide, and how it names and colors a calendar.
   *
   * @returns What the search reads now
   */
  private _searchHost(): SearchHost {
    return {
      hass: this.hass,
      config: this.config,
      viewConfig: this.effectiveConfig,
      view: this.effectiveView,
      language: this.effectiveLanguage,
      hidden: this._hiddenNow,
      visibility: this._visibility,
      held: this.events,
      templateVersion: this._templateVersion,
      today: this._haString('ui.components.calendar.today'),
      // A row merged from two or more calendars takes their accent where the card sets one, as
      // the card's own rows do (`presentation.ts`).
      colorOf: (event) =>
        this._resolvedColor(
          ((event._mergedFrom?.length ?? 0) > 1 && this.effectiveConfig.duplicate_accent_color) ||
            EventUtils.getEntityAccentColorWithOpacity(
              event._entityId,
              this.config,
              undefined,
              event,
              EntityColors.entityColors(),
              this.hass,
            ),
        ),
      // Who each result is for, as its row draws them in the view on screen (A43).
      peopleOf: (event) =>
        Presentation.eventAvatars(event, this.effectiveConfig, this.effectiveLanguage, this.hass),
      // The roster is a new object exactly when a profile's name or avatar moves, its picture too.
      faces: this._todoRoster(),
      failedNameOf: (entityId) =>
        CalendarNames.failedCalendarName(entityId, this.config, this.hass),
      // A card of lists alone finds its to-dos alone; every other finds them beside its events, in
      // either body, on the lists the filter shows (backlog item 673).
      todosOnly: this._todoSetup.kind === 'todo-only',
      // A card whose lists were removed since keeps its runtime, but builds no session for it.
      todos: () =>
        this._todoSetup.kind === 'none' ? undefined : this._todos?.searchTodos?.(this._todoHost),
    };
  }

  /**
   * Pages the card to a picked result's day, through the date picker's path so the page lines up
   * with home's, in the view on screen, and rings the event once that page draws it. Home brings
   * the card back, as after any jump.
   *
   * A month pages to the result's month, selects its day where it is narrow, and puts its tab
   * stop on the day either way; where its ring is drawn is decided once the page shows what it
   * discloses (`render`, `_syncSearchRing`).
   *
   * @param row - The result picked
   */
  private _pickSearchResult(row: Search.SearchRow): void {
    // An earlier pick's ring, still waiting for its page, would otherwise open its day later.
    this._settleSearchRing();
    this._pickWatch = watchPick(this, () => this._letPickGo());
    if (row.todo) {
      this._searchTodoPick = row;
      return;
    }
    // From the To-dos view, an event is found on the calendar: the layout last shown, else the
    // starting one, paged to its day and ringed as in a layout (backlog item 673).
    if (this._showsTodos) this._find(() => this._showTodos(false));
    this._pickSearchDay(row.day);
    this._searchRing = {
      target: row.target,
      page: this._pages.pageRequested,
      day: row.day,
      focus: true,
      listFitted: false,
      inPanel: false,
    };
    Logger.debug(`Search: paging to ${row.day} to ring a result`);
    this.requestUpdate();
  }

  /**
   * Opens the Day Panel of a day on the page for a to-do a search picked that the page draws only
   * behind the day's "+N more" (backlog item 680), as `_ringBehindMore` does for an event, or opens
   * the day itself where a layout without one leaves the to-do out (backlog item 938): a narrow
   * month's from its Day List's "+N more", a wide month's or one too low for that list from the
   * day's cell, a Summary's from the day's "+N", Grid's from the "+N more" or collapsed marker that
   * holds it, and a card's too low for a day from the magnifier, focus starting on the row the
   * panel rings.
   *
   * @param key - The day, `YYYY-MM-DD`
   * @param anchor - Grid's: what holds the to-do on the day, or none where no day drawn has it
   * @returns Whether the panel opened
   */
  private _openSearchPanel(key: string, anchor?: HTMLElement): boolean {
    if (this._isBeingEdited || this.isLoading || this._pages.pageLoads) return false;
    const [year, month, date] = key.split('-').map(Number);
    const day = Zone.at(year, month - 1, date);
    if (anchor) {
      if (!anchor.isConnected) return false;
      // Where the panel opens beside, and focus goes back to: a crammed grid may have scrolled it
      // out of view, or under its hour axis, which the area's scroll padding keeps it clear of.
      this._scroll.measureArea();
      anchor.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      this._openDayPanel(day, anchor, true, true);
      return true;
    }
    const more = this.effectiveView === 'list' ? this._summary.moreOn(day) : null;
    if (more) {
      more.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      this._openDayPanel(day, more, true, true);
      return true;
    }
    if (this.effectiveView !== 'month') {
      // Past a card's limit, in a column its width leaves out or on a day the layout does: its day
      // draws it, and the pick goes on there. On a card too low for a day the panel does. Either
      // way with the day's events, which may take a to-do's place.
      if (!this._pages.loadCovers(day) && this._pages.loadThrough(day)) return false;
      if (!this._day.dayIsOpen && this._day.hasRoomForDay) {
        this._day.openDayFor(day);
        return false;
      }
      const button = this.renderRoot.querySelector<HTMLElement>('.search-button');
      if (!button) return false;
      this._openDayPanel(day, button, true, true);
      return true;
    }
    if (this._month.listsMonthDay) {
      // Only once the day's list is drawn with the fit the card last made for it: before that it
      // draws no rows, and the fit may still move the pick into view.
      const drawn = this._month.monthListShownDrawn;
      const fit = this._month.monthListFit;
      if (
        drawn?.day !== key ||
        drawn.shown === undefined ||
        fit?.day !== key ||
        fit.shown !== drawn.shown
      ) {
        return false;
      }
      const listMore = this.renderRoot.querySelector<HTMLElement>(
        '.month-day-list .month-day-list-more',
      );
      if (!listMore) return false;
      this._openDayPanel(day, listMore, true, true);
      return true;
    }
    const cell = this._month.monthCellFor(day);
    if (!cell) return false;
    this._openDayPanel(day, cell, true);
    return true;
  }

  /** Pages to a search result's day and selects it in Month. */
  private _pickSearchDay(day: string): void {
    if (this._isBeingEdited) return;
    if (this._day.dayIsOpen) {
      this._day.showDay(Paging.pageStart(day));
      return;
    }
    this._month.headingSelection = null;
    this._pages.sayDates();
    this._pages.goToDay(Paging.pageStart(day));
    if (this._year.yearShown) this._year.yearToDay(Paging.pageStart(day));
    if (this.effectiveView === 'month') {
      // After the page, which lets go of a selection made on another.
      this._month.monthSelection = MonthDay.monthSelectionOf(
        Paging.pageStart(day),
        this._pages.pageRequested,
      );
      this._month.monthFocusDay = day;
    }
  }

  /**
   * The search panel has closed. Home Assistant gives focus back to the magnifier a frame after
   * it hears so, so a ringed event takes focus only once that has happened, two frames on.
   */
  private _searchGone(): void {
    const afterRender = (then: () => void) => requestAnimationFrame(() => setTimeout(then));
    afterRender(() =>
      afterRender(() => {
        this._searchPanelGone = true;
        const todo = this._searchTodoPick;
        this._searchTodoPick = null;
        if (todo) {
          // `todos.js` watches the same way from here on.
          this._pickWatch?.();
          this._find(() => this._todos?.revealSearchTodo?.(this._todoHost, todo));
        }
        this.requestUpdate();
      }),
    );
  }

  /**
   * Lets go of what a search picked, as the user turned to something else before it was shown
   * (`watchPick`): nothing opens for it any more, and a ring already drawn keeps its time without
   * taking focus.
   */
  private _letPickGo(): void {
    this._pickWatch?.();
    this._searchTodoPick = null;
    const ring = this._searchRing;
    if (!ring) return;
    ring.focus = false;
    if (ring.until === undefined) this._settleSearchRing();
  }

  /**
   * Shows an event a pick paged to that its page doesn't draw: past a card's limit of events, in a
   * column its width leaves out, on a Saturday a working week does. Its day opens inside the card,
   * where the ring goes on. The day's panel takes it instead where the event only waits behind one
   * of Grid's "+N", where the opened day itself hides it behind one, and on a card too low for a
   * day (backlog item 938). No filter changes.
   *
   * The day's events are loaded first where the page's load ends before it. Nothing opens for an
   * event the card doesn't hold: focus goes to the Retry of the line naming the calendar that
   * failed, or stays where it is for an event that has gone since the search loaded.
   *
   * @param ring - The ring
   */
  private _showLeftOut(ring: NonNullable<CalendarCardPro['_searchRing']>): void {
    const day = Paging.pageStart(ring.day);
    if (!this._pages.loadCovers(day) && this._pages.loadThrough(day)) return;
    if (!this._shownEvents.some((event) => Search.isRingTarget(event, ring.target))) {
      const { focus, target } = ring;
      this._settleSearchRing();
      if (focus && this._shownFailures.includes(target.entityId)) {
        // Its lane's, its row's in the notice, or the one for all of them.
        [...this.renderRoot.querySelectorAll<Render.RetryButton>('.fetch-error-retry')]
          .find((retry) => retry.calendarCardFailed?.includes(target.entityId))
          ?.focus();
      }
      return;
    }
    if (!this._searchRingOnPage && !this._day.dayIsOpen && this._day.hasRoomForDay) {
      this._day.openDay(day, true);
      Logger.debug('Search: the page leaves the result picked out; opening its day');
      return;
    }
    const anchor = this.renderRoot.querySelector<HTMLElement>('.search-button');
    if (!anchor || !Search.ringRows(this._panelEvents(day), ring.target).found) {
      this._settleSearchRing();
      return;
    }
    const focus = ring.focus;
    ring.focus = false;
    this._startSearchRing(ring);
    ring.inPanel = true;
    this._openDayPanel(day, anchor, focus, true);
    Logger.debug("Search: the result picked is in no row; ringing it in its day's panel");
  }

  /**
   * Rings the event a pick paged to once the page draws it, for `SEARCH_RING`, and moves focus to
   * it once the panel has gone where it is a target; where the page leaves it out, its day opens
   * (`_showLeftOut`). Called after every update.
   *
   * A wide month that draws the event only in a day's "+N more" opens that day's panel, ringing
   * the event's row there and starting focus on it, once the search panel has gone and Home
   * Assistant has put focus back where it was: opened sooner, that would take focus from it.
   *
   * A ring already drawn in a narrow month's list whose row a new fit leaves out, as after a
   * resize, is routed the same way rather than left on nothing: to its day's panel, for the ring's
   * whole time again, with focus on its row there where the list held focus.
   */
  private _syncSearchRing(): void {
    const ring = this._searchRing;
    if (!ring) return;

    const behindMore = this._searchRingBehindMore;
    if (ring.until === undefined) {
      // A narrow month's list not fitted yet may list the pick or leave it behind "+N more";
      // the render the fit makes says which.
      if (this._searchRingPending) return;
      const gridMore = this._searchRingDrawn
        ? (this._summary.ringMore() ?? this._gridRingMore())
        : null;
      if (gridMore) {
        if (!this._searchPanelGone) return;
        const focus = ring.focus;
        ring.focus = false;
        this._startSearchRing(ring);
        ring.inPanel = true;
        // Where the panel opens beside, and focus goes back to: a crammed grid starts a new page
        // at its first day (`_scroll.syncDaysScrollStart`), which may leave this day out of view.
        gridMore.button.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
        this._openDayPanel(gridMore.day, gridMore.button, focus, true);
        Logger.debug('Search: the pick is behind the day\'s "+N"; ringing it in its panel');
        return;
      }
      if (this._searchRingDrawn) {
        this._startSearchRing(ring);
      } else if (behindMore) {
        if (!this._searchPanelGone) return;
        const focus = ring.focus;
        ring.focus = false;
        this._ringBehindMore(ring, behindMore, focus);
        return;
      } else if (this._pages.pageShown === ring.page && !this.isLoading && !this.isInitialLoad) {
        if (this._searchPanelGone && !this._pages.pageLoads) this._showLeftOut(ring);
        return;
      }
    } else if (
      behindMore &&
      !ring.inPanel &&
      !this._searchRingDrawn &&
      this._month.drawsNarrowMonth &&
      this._searchPanelGone
    ) {
      // Focus is owed to the ring, or was on the list, which a new fit moves to "+N more"
      // (`_month.keepMonthListFocus`) when it takes the row that had it.
      const focus = ring.focus || this._month.focusedMonthListPart() !== null;
      ring.focus = false;
      this._ringBehindMore(ring, behindMore, focus);
      return;
    }

    if (ring.focus && ring.until !== undefined && this._searchPanelGone) {
      ring.focus = false;
      // A month's tab stop goes to the day as well, so the keyboard carries on from there.
      if (this.effectiveView === 'month') {
        this._month.monthFocusDay = ring.day;
        this.requestUpdate();
      }
      const ringed = this.renderRoot.querySelector<HTMLElement>('.search-ring');
      const target = ringed?.matches(FOCUSABLE_EVENT)
        ? ringed
        : ringed?.querySelector<HTMLElement>(FOCUSABLE_EVENT);
      target?.focus({ preventScroll: true });
      ringed?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      if (ringed) this._listColumns?.showItem(ringed);
    }
  }

  /**
   * Rings a pick its month draws only behind a day's "+N more" in that day's panel, for
   * `SEARCH_RING` from now. A narrow month's list opens the panel from its own "+N more", which
   * focus comes back to; a wide month from the day's cell.
   *
   * @param ring - The ring
   * @param day - The day, at local midnight
   * @param focus - Whether the panel starts focus on the ringed row
   */
  private _ringBehindMore(
    ring: { until?: number; inPanel: boolean },
    day: Date,
    focus: boolean,
  ): void {
    this._startSearchRing(ring);
    ring.inPanel = true;
    const listMore = this._month.drawsNarrowMonth
      ? this.renderRoot.querySelector<HTMLElement>('.month-day-list .month-day-list-more')
      : null;
    const cell = this._month.monthCellFor(day);
    if (listMore) this._openDayPanel(day, listMore, focus, true);
    else if (cell) this._openDayPanel(day, cell, focus);
    Logger.debug('Search: the pick is behind "+N more"; ringing it in its day\'s panel');
  }

  /**
   * Grid's band's "+N more" that counts the all-day event a pick rings, and its day, where the band
   * has no row for the event: nothing in the card is rung, and the day's "+N more" stands in the
   * event's first column on screen, counting it there as in every day it spans.
   *
   * @returns The button and its day, or null where the event is drawn or is not Grid's to count
   */
  private _gridRingMore(): { button: HTMLElement; day: Date } | null {
    // A timed event behind the "+N" of an overlap.
    const [strip] = seenIn(this.renderRoot, 'button[data-search-ring]');
    const body = strip?.closest('.grid-day-body');
    const slot = body && Activation.daySlotOn(body);
    if (slot && 'timestamp' in slot) return { button: strip, day: new Date(slot.timestamp) };
    const at = this._searchRingGridDay;
    if (!at || this.renderRoot.querySelector('.search-ring')) return null;
    const button = seenIn(this.renderRoot, '.grid-more').find(
      (each) => each.style.gridColumn === at.column,
    );
    return button ? { button, day: at.day } : null;
  }

  /**
   * Starts the ring's time: it shows for `SEARCH_RING` from now, then settles.
   *
   * @param ring - The ring
   */
  private _startSearchRing(ring: { until?: number }): void {
    ring.until = Date.now() + Constants.TIMING.SEARCH_RING;
    clearTimeout(this._searchRingTimer);
    this._searchRingTimer = setTimeout(
      () => this._settleSearchRing(),
      Constants.TIMING.SEARCH_RING,
    );
  }

  /**
   * Keeps an open search panel true to the to-dos, after every update: it reads its results again
   * where what it finds of them changed, as after a write, a push or a list renamed in Home
   * Assistant (`SearchSession.todosChanged`). Both bodies find the same (backlog item 673). The
   * same for its events' faces, where a profile's name, color or picture changed
   * (`SearchSession.facesChanged`, backlog item 850), and for what is over by now
   * (`SearchSession.timePassed`).
   */
  private _syncSearchBody(): void {
    if (!this._search?.isOpen) return;
    this._search.todosChanged();
    this._search.facesChanged();
    this._search.timePassed();
  }

  /** Ends a ring wherever it stands: at its end, at another pick, and on disconnect. */
  private _settleSearchRing(): void {
    clearTimeout(this._searchRingTimer);
    this._searchRingTimer = undefined;
    this._pickWatch?.();
    if (this._searchRing === null) return;
    this._searchRing = null;
    this.requestUpdate();
  }

  /**
   * Whether the card's panels, the event popover and the search panel, are drawn dark: as Home
   * Assistant's dark mode, else as the system's.
   *
   * @returns True for dark
   */
  private _panelsDark(): boolean {
    return (
      this.safeHass?.themes?.darkMode ??
      window.matchMedia?.('(prefers-color-scheme: dark)')?.matches ??
      false
    );
  }

  /**
   * The profiles' stylesheet, on a card that draws an avatar or a tag, or a one-line entry whose
   * icon label gives way to its title: every card has profiles, so one that draws none of them
   * adopts exactly the sheets it always did. Read after each render, before it paints, so what the
   * render drew decides.
   */
  private _syncIdentitySheet(): void {
    if (!this.shadowRoot) return;
    // The sheet also holds Only's rules (backlog item 823), drawn whether or not a chip has a face,
    // and the filter menu's profile rows with their disclosure buttons (backlog item 889).
    const wanted =
      needsIdentityStyles(this.config) ||
      this._calendarFilter.wantsOnly ||
      this.shadowRoot.querySelector(
        '.ccp-avatar, .label-tag, [data-gives-way], .legend-menu-kind, .legend-menu-disclose',
      ) !== null;
    syncIdentityStyles(this.shadowRoot, wanted, wanted && this._panelsDark());
    syncLaneRingStyles(
      this.shadowRoot,
      wanted && this.shadowRoot.querySelector('.lane-label .ccp-avatar') !== null,
    );
  }

  /**
   * The profiles' stylesheet in the Day Panel's root too, which draws the card's rows apart from
   * its shadow root: their avatars and tags (backlog item 821).
   */
  private _syncPanelIdentityStyles(): void {
    const root = this._dayPanel?.root();
    if (!root) return;
    // Decided before its rows are drawn, so from what the card can draw rather than from its DOM.
    const wanted =
      (this.shadowRoot !== null && hasIdentityStyles(this.shadowRoot)) ||
      needsIdentityStyles(this.config) ||
      mayDrawAvatar(this.config);
    syncIdentityStyles(root, wanted, wanted && this._panelsDark());
  }

  /**
   * Gives way on a one-line Month or Grid entry's tags, then its avatars and icon labels, where its
   * title would keep fewer than six characters (`utils/month-line-fit.ts`); only where the card
   * draws any, which adopts the profiles' sheet that hides them.
   */
  private _fitMonthLineLabels(): void {
    const view = this.effectiveView;
    if ((view !== 'month' && view !== 'grid') || !this.shadowRoot) return;
    if (!hasIdentityStyles(this.shadowRoot)) {
      return;
    }
    MonthLineFit.fitMonthLineLabels(this.renderRoot);
  }

  /**
   * Re-measures the heading row whenever a font finishes loading, since a late web font can
   * change the width of the month or a chip without changing anything else. Held from the first
   * measurement while the card is attached.
   */
  private _watchToolbarFonts(): void {
    if (this._toolbarFontsCleanup) return;
    const fonts = typeof document === 'undefined' ? undefined : document.fonts;
    if (!fonts || typeof fonts.addEventListener !== 'function') return;

    const onLoaded = () => {
      this._far.wake();
      if (this.isConnected) this._month.fitWeekdays();
      if (!this.isConnected || !Config.resolveToolbar(this.config).show) return;
      this._toolbarFontGeneration++;
      this.requestUpdate();
    };
    fonts.addEventListener('loadingdone', onLoaded);
    this._toolbarFontsCleanup = () => fonts.removeEventListener('loadingdone', onLoaded);
  }

  //-----------------------------------------------------------------------------
  // THE CONFIGURATION'S OWN BUTTONS
  //-----------------------------------------------------------------------------

  /**
   * The buttons the configuration adds to the toolbar, when it adds any.
   *
   * Drawn after add, in the order written, each named by `_customButtonNames`. Where the action
   * row runs out of room they fold into its menu from the last, before add does (`_startFold`).
   * While the card is being edited everything is drawn, folded as on the dashboard, and nothing
   * runs or opens.
   *
   * @returns Each button's description for the wrapper, or undefined for none
   */
  private _customButtons(): ReadonlyArray<Toolbar.CustomButton> | undefined {
    const toolbar = Config.resolveToolbar(this.config);
    if (!toolbar.show || toolbar.buttons.length === 0) return undefined;

    return toolbar.buttons.map((button): Toolbar.CustomButton => ({
      icon: button.icon!.trim(),
      ...this._customButtonNames(button),
      onActivate: (element, pressed) => this._pressCustomButton(button, element, pressed),
    }));
  }

  /**
   * A toolbar button's names: its accessible name, which a folded menu also shows as the row's
   * words, and its tooltip.
   *
   * Its `name` is both. Without one, a button running `back`, `refresh`, `add-event`, `reset` or
   * `overlay` is named as the card's own button for it is, `back` as Home Assistant's own arrow:
   * by Home Assistant's word, which is its tooltip too, or in English for assistive technology
   * alone where Home Assistant has none, and `overlay` by the card's own words (`_commandName`). Anything else is named by its icon's words
   * (`iconWords`), for assistive technology alone, which is why the editor asks for a name.
   *
   * @param button - The button, as configured
   * @returns Its accessible name, and its tooltip where it has one
   */
  private _customButtonNames(button: Types.ToolbarButtonConfig): {
    label: string;
    tooltip: string | undefined;
  } {
    const name = typeof button.name === 'string' ? button.name.trim() : '';
    if (name !== '') return { label: name, tooltip: name };

    const command = this._commandName(button.tap_action?.action);
    if (command) return { label: command.word ?? command.fallback, tooltip: command.word };

    const icon = button.icon!.trim();
    const words = Helpers.iconWords(icon) || icon;
    const warning = `Toolbar button ${icon} has no "name"; screen readers hear "${words}"`;
    warnOnce(unnamedButtonsReported, icon, warning);
    return { label: words, tooltip: undefined };
  }

  /**
   * The name a command's own button goes by, for a button of the configuration's own that runs
   * it: Home Assistant's word, resolved exactly as that button resolves it, and the English
   * name the button falls back on; for `overlay`, which Home Assistant has no word for, the
   * card's own words in its language.
   *
   * @param action - The action a button runs
   * @param todos - Whether its `add-event` adds a to-do too, which a toolbar button's never does
   * @returns The names, or undefined for an action no button of the card's own runs
   */
  private _commandName(
    action: unknown,
    todos = false,
  ): { word: string | undefined; fallback: string } | undefined {
    switch (action) {
      case Constants.BACK_ACTION:
        return { word: this._haString('ui.common.back'), fallback: Toolbar.UNLOCALIZED_BACK_NAME };
      case 'refresh':
        return {
          word: this._haString('ui.common.refresh'),
          fallback: Toolbar.UNLOCALIZED_REFRESH_NAME,
        };
      case Constants.ADD_EVENT_ACTION:
        return {
          word: this._addName(todos),
          fallback: AddEvent.UNLOCALIZED_ADD_EVENT_NAME,
        };
      case Constants.RESET_ACTION:
        return {
          word: this._haString('ui.common.reset'),
          fallback: Toolbar.UNLOCALIZED_RESET_NAME,
        };
      case Constants.OVERLAY_ACTION: {
        const word = Localize.getTranslations(this.effectiveLanguage).openFullSize;
        return { word, fallback: word };
      }
      default:
        return undefined;
    }
  }

  /**
   * Runs a toolbar button's action for a press, as the card runs its own `tap_action`: the
   * card's own actions through their callbacks, every other one handed to Home Assistant with the
   * button's `entity` (`Actions.handleButtonAction`).
   *
   * As for the add button, a pointer's press leaves no focus behind for Home Assistant to ring
   * once a dialog the action opens closes, and the popover `add-event` opens points at the button
   * pressed, below it. Nothing runs while the card is being edited, as for every toolbar control.
   *
   * @param button - The button, as configured
   * @param element - The button pressed, or the menu button for a row of its menu
   * @param pressed - Where a pointer pressed it, and with what; undefined for a key
   */
  private _pressCustomButton(
    button: Types.ToolbarButtonConfig,
    element: HTMLElement,
    pressed: Toolbar.ButtonPress | undefined,
  ): void {
    if (this._isBeingEdited) {
      Logger.debug('Not running a toolbar button while the card is being edited');
      return;
    }
    if (pressed) this._releasePressFocus();
    const at = originOf(element);
    const origin = at && {
      ...at,
      ...(pressed && { pointerType: pressed.pointerType }),
      below: true,
    };
    Actions.handleButtonAction(
      this,
      button,
      this._shownEntries,
      this._cardActions(null, origin, null, 'event'),
    );
  }

  //-----------------------------------------------------------------------------
  // THE START GROUP'S MENU
  //-----------------------------------------------------------------------------

  /**
   * What the action row holds, as the start group's plan reckons with it: its start group's
   * controls in order, its end group's, how many views the switcher draws, and how far the row
   * stands in from the card's edges in this view.
   *
   * @param controls - The controls this render draws
   * @returns The row
   */
  private _actionRow(controls: ToolbarControls): ToolbarFold.ActionRow {
    const end: ToolbarFold.EndControl[] = [];
    if (controls.reset) end.push('reset');
    if (controls.refresh) end.push('refresh');
    if (controls.search) end.push('search');
    if (controls.overlay) end.push('overlay');
    if (Toolbar.closeInActionRow(controls)) end.push('close');
    const views = controls.viewSwitcher?.views ?? [];
    return {
      start: Toolbar.startControls(controls),
      end,
      views: views.length,
      insetPx: Constants.UI.TOOLBAR_ROW_INSET[this.effectiveView],
      ...(views.some((option) => option.view === 'todos') && { todos: true }),
      ...(controls.viewSwitcher?.fixed && { fixed: true }),
      ...(controls.todosSlot && { spacerPx: TODOS_SLOT_PX }),
    };
  }

  /**
   * The action row's plan at a card width: which of the start group's controls it draws and which
   * fold into its menu, and whether the view switcher collapses into one button
   * (`ToolbarFold.planRow`).
   *
   * Decided at render, from the width the resize observer last reported, by arithmetic alone:
   * every control the plan reckons with is as wide as the stylesheet makes it, and every plan is
   * one line tall, so none changes the card's height, and the observer's own callback may decide
   * it before anything is painted. The switcher's words give way first, since they are drawn only
   * where every control fits beside them (`_toolbarLabelMinWidth`).
   *
   * A card not measured yet draws the narrowest row: the start group's first control and the menu
   * button, and the switcher collapsed, as it draws its pictograms. Not every control: the
   * observer's first report would then find a row too wide for a narrow card, wrapped onto a
   * second line, and the plan drawn in its callback would change the card's height while the
   * browser delivered that report, which it reports as an error. From the narrowest row the first
   * report only gives controls back, and the row stays one line throughout.
   *
   * @param row - What the row holds
   * @param widthPx - A card width, or null for none yet
   * @returns The plan
   */
  private _rowPlan(row: ToolbarFold.ActionRow, widthPx: number | null): ToolbarFold.RowPlan {
    const width = widthPx ?? 0;
    return ToolbarFold.planRow(row, width, this._foldRequest(row, width));
  }

  /**
   * The start group's fold, from the row's plan.
   *
   * @param plan - The row's plan
   * @returns The fold, or undefined where every control fits
   */
  private _startFold(plan: ToolbarFold.StartPlan): Toolbar.StartFold | undefined {
    if (plan.overflow.length === 0) return undefined;
    return { plan, menuName: this._haString('ui.common.menu'), inert: this._isBeingEdited };
  }

  /**
   * What the plan draws at a card width for the row drawn last, in a form a resize compares: how
   * many controls the menu holds and whether the switcher collapses.
   *
   * @param widthPx - A card width, or null for none yet
   * @returns A string that changes whenever the plan does
   */
  private _rowPlanKey(widthPx: number | null): string {
    const row = this._toolbarRow;
    if (row === null) return '';
    const plan = this._rowPlan(row, widthPx);
    return `${plan.overflow.length}:${plan.collapsed ? 'collapsed' : 'segments'}`;
  }

  /**
   * The folds the guard asks for at a card width: what it recorded at exactly that width for
   * exactly this row, and none anywhere else (`_syncStartFoldFit`).
   *
   * @param row - What the row holds
   * @param widthPx - A card width
   * @returns The folds to make
   */
  private _foldRequest(row: ToolbarFold.ActionRow, widthPx: number): ToolbarFold.FoldRequest {
    const guard = this._startFoldGuard;
    if (guard === null || guard.widthPx !== widthPx || guard.signature !== JSON.stringify(row)) {
      return { atLeast: 0, collapse: false };
    }
    return guard.request;
  }

  /**
   * Folds one more step of the action row where the row, drawn by the plan, still wraps or
   * reaches past its edge: a theme's border, a card-mod rule or a zoom's rounding the arithmetic
   * cannot see. A step is one more of the start group's controls into its menu, and once none is
   * left to fold, the switcher collapsed.
   *
   * One way only. It records, for the width the row was drawn at and what the row held, one step
   * more than the row drew there, and never fewer. So at one width the folds only grow, up to
   * every control that can fold and the switcher collapsed, and the passes at a width end. Nothing
   * but the width brings a control back, through the arithmetic alone, since a new width clears the
   * record (`_syncToolbarLabels`). So it cannot oscillate, and needs no hysteresis. Neither can it
   * move the width it was recorded at: every fold it adds leaves the row one line tall, never
   * taller, and is drawn before the browser looks at the card's size again, so the row it
   * corrected never reaches the resize observer, and every one-line row is as tall as every other.
   *
   * The switcher's words give way first: while it draws them, their own check decides
   * (`_syncToolbarLabelFit`), and the row is judged again once it draws its pictograms. Only
   * ever reads layout that exists. Without it, a card not laid out yet or a test environment with
   * no layout engine, every box is empty, and nothing is concluded.
   */
  private _syncStartFoldFit(): void {
    const widthPx = this._toolbarWidthPx;
    const row = this._toolbarRow;
    const actions = this.renderRoot.querySelector<HTMLElement>('.toolbar-actions');
    if (widthPx === null || row === null || !actions) return;
    if (actions.querySelector('.toolbar-button-label')) return;

    const controls = actions.querySelectorAll<HTMLElement>('.toolbar-button, .view-switcher');
    if (!RowFit.overflowsLine(actions, controls)) return;

    // The planner's own next step, so the guard never asks for a fold it cannot make. With none
    // left, everything that can fold has: the end group wraps, as it does with no menu at all.
    const request = ToolbarFold.nextPlan(row, this._rowPlan(row, widthPx));
    if (request === null) return;

    Logger.debug(`Toolbar row does not fit on one line at ${widthPx}px; folding one more step`);
    this._startFoldGuard = { widthPx, signature: JSON.stringify(row), request };
    this.requestUpdate();
  }

  /**
   * Whether an open menu of the start group still has its button after the coming render.
   *
   * @returns False where every control comes back into the row, the card is being edited, or
   *   hidden
   */
  private _startMenuMayStayOpen(): boolean {
    if (this._isBeingEdited || this.hidden) return false;
    return this._headerToolbar().startFold !== undefined;
  }

  /**
   * What holds focus inside the card, as an update reads it to keep focus where it was.
   *
   * 🚨 Null while the card is disconnected, as a browser answers for a removed card. Lit still
   * runs an update requested after removal, and in happy-dom a removed card's shadow root can
   * throw from `activeElement` where focus moved to a node removed during that move: its walk up
   * the roots reaches a node with no host. The same guard as the editor's `_syncPick`. Read
   * through here wherever an update reads focus: before the render, and in `_month.syncMonthFocus`
   * after it, whose key may have been pressed before the card was removed.
   *
   * @returns The focused element, or null
   */
  private _focusedInCard(): Element | null {
    if (!this.isConnected) return null;
    if (this.preview && this.editMode) {
      // The dialog can focus its editor instead. Read only the branch that holds focus;
      // happy-dom cannot resolve activeElement on a sibling shadow tree.
      let active = this.ownerDocument.activeElement;
      while (active && active !== this) active = active.shadowRoot?.activeElement ?? null;
      if (active !== this) return null;
    }
    return this.shadowRoot?.activeElement ?? null;
  }

  /** Whether nothing on the page has focus. */
  private get _focusLost(): boolean {
    const { activeElement, body } = this.ownerDocument;
    return !activeElement || activeElement === body;
  }

  /**
   * The start group's control that holds focus, where one does: add, or a button of the
   * configuration's own by its place in the list.
   *
   * @returns The control, or null
   */
  private _focusedStartControl(): ToolbarFold.StartControl | null {
    const active = this._focusedInCard();
    return active instanceof HTMLElement ? this._startControlOf(active) : null;
  }

  /**
   * The start group's control an element of the row is: add, the dock's button, the filter's
   * button, or a button of the configuration's own by its place among those drawn, which is its
   * place in the list, as the menu holds the group's last controls.
   *
   * @param element - An element of the card
   * @returns The control, or null where the element is none drawn in the row
   */
  private _startControlOf(element: HTMLElement): ToolbarFold.StartControl | null {
    if (element.parentElement?.classList.contains('toolbar-start') !== true) return null;
    if (element.classList.contains('add-event-button')) return { kind: 'add' };
    if (element.classList.contains('todos-button')) return { kind: 'todos' };
    if (element.classList.contains('legend-button')) return { kind: 'filter' };
    if (!element.classList.contains('custom-button')) return null;
    const drawn = [...this.renderRoot.querySelectorAll('.toolbar-start > .custom-button')];
    return { kind: 'button', index: drawn.indexOf(element) };
  }

  /**
   * Whether the start group's menu button holds focus.
   *
   * @returns True where it does
   */
  private _focusedMenuButton(): boolean {
    const active = this._focusedInCard();
    return active instanceof HTMLElement && active.classList.contains('custom-menu-button');
  }

  /**
   * The part of the dock that holds focus, where one does: `◧`, or the sidebar with its divider.
   *
   * @returns The part, or null
   */
  private _focusedDockPart(): 'button' | 'sidebar' | null {
    const active = this._focusedInCard();
    if (!(active instanceof HTMLElement)) return null;
    this._dockDragged = active.classList.contains('pointer-focus');
    if (active.classList.contains('todos-button')) return 'button';
    return active.closest('.todo-sidebar, .todo-resize') ? 'sidebar' : null;
  }

  /**
   * Hands focus on where the render just made took away the dock's part that held it (spec §6.2,
   * §9.1): to what still leads to the to-dos, `◧` or the switcher's To-do, else the switcher's
   * pressed segment, else the collapsed switcher's pill, else the first start control, else the card
   * itself, so a keyboard is not dropped at the start of the page. A handoff into the To-dos view
   * has put focus on its pane's title already.
   */
  private _handFocusFromDock(): void {
    const before = this._dockFocusBefore;
    this._dockFocusBefore = null;
    if (before === null) return;
    const active = this._focusedInCard();
    if (active !== null && active !== this.renderRoot.querySelector('ha-card')) return;
    const root = this.renderRoot;
    const target =
      root.querySelector<HTMLElement>('.todos-button') ??
      root.querySelector<HTMLElement>('.view-switcher-segment[data-view="todos"]') ??
      root.querySelector<HTMLElement>('.view-switcher-segment[aria-pressed="true"]') ??
      root.querySelector<HTMLElement>('.view-switcher-pill') ??
      root.querySelector<HTMLElement>('.toolbar-start > button') ??
      root.querySelector<HTMLElement>('ha-card');
    target?.focus({ preventScroll: true, ...(this._dockDragged && { focusVisible: false }) });
  }

  /**
   * Hands focus on to the mode button where a pick closed the to-do lists: the heading row leaves the
   * calendar's column for the card's width, and its button, which the menu gives focus back to, is drawn
   * anew there. Not where focus went elsewhere, or is in the menu still.
   */
  private _handFocusToMode(): void {
    const active = this._focusedInCard();
    if (active !== null && active !== this.renderRoot.querySelector('ha-card')) return;
    // On the page, or on what holds the card, as full size: a field beside it keeps what it has.
    if (active === null && !focusIsLostAround(this)) return;
    this.renderRoot
      .querySelector<HTMLElement>('.mode-button')
      ?.focus({ preventScroll: true, ...(!this._pickRings && { focusVisible: false }) });
  }

  /**
   * Hands focus to the menu button where the render just made folded the control that held it,
   * so a keyboard is not dropped at the start of the page. Where it took the control away instead,
   * as the filter takes + from the To-dos view once it hides every list that could take a to-do
   * (backlog item 670), focus goes to the filter's button, else the start's first control, else
   * the switcher.
   */
  private _handFocusToMenu(): void {
    const focused = this._focusBeforeFold;
    this._focusBeforeFold = null;
    const row = this._toolbarRow;
    const widthPx = this._toolbarWidthPx;
    if (focused === null || row === null || widthPx === null) return;

    const { overflow } = this._rowPlan(row, widthPx);
    const folded = overflow.some(
      (control) =>
        control.kind === focused.kind &&
        (control.kind !== 'button' ||
          (focused.kind === 'button' && control.index === focused.index)),
    );
    if (folded) {
      this.renderRoot
        .querySelector<HTMLElement>('.custom-menu-button')
        ?.focus({ preventScroll: true });
      return;
    }
    const root = this.renderRoot;
    // Only where + itself went and took focus to the page with it: a press that opened a dialog
    // moved focus there, and keeps it.
    const page = document.activeElement;
    if (
      focused.kind !== 'add' ||
      root.querySelector('.toolbar-start > .add-event-button') !== null ||
      (page !== null && page !== document.body && page !== this)
    ) {
      return;
    }
    const active = this._focusedInCard();
    if (active !== null && active !== root.querySelector('ha-card')) return;
    const target =
      root.querySelector<HTMLElement>('.toolbar-start > .legend-button') ??
      root.querySelector<HTMLElement>('.toolbar-start > button') ??
      root.querySelector<HTMLElement>('.view-switcher-segment[aria-pressed="true"]') ??
      root.querySelector<HTMLElement>('.view-switcher-pill');
    target?.focus({ preventScroll: true });
  }

  /**
   * Notes what the start group's menu holds as drawn, for `_handFocusFromMenu` to read where its
   * button has focus as the next render begins.
   */
  private _noteStartMenu(): void {
    const widthPx = this._toolbarWidthPx;
    this._startMenuDrawn =
      this.renderRoot.querySelector('.custom-menu-button') !== null
        ? { held: this._startMenuHeld, config: this.config, widthPx }
        : null;
  }

  /**
   * Hands focus to the first control the menu showed where a new width, the configuration
   * unchanged, unfolded the menu and took its button away while that button held focus: the
   * reverse of `_handFocusToMenu`, so a keyboard is not dropped at the start of the page. Mostly
   * the card widening, and also a narrower card where that takes the dock's ◧ away, which gives its
   * room back to the row.
   *
   * Only once the row has settled: the fit check (`_syncStartFoldFit`) may fold it again in the
   * update it asks for, and where that brings the menu back, its button takes focus back. Focus
   * the page moved anywhere else, as a dialog a blur handler opened, is left where it is.
   */
  private _handFocusFromMenu(): void {
    const before = this._menuFocusBefore;
    this._menuFocusBefore = null;
    if (before === null || !this._focusDropped()) return;
    const root = this.renderRoot;
    const button = root.querySelector<HTMLElement>('.custom-menu-button');
    if (button !== null) {
      button.focus({ preventScroll: true });
      return;
    }
    if (before.config !== this.config || before.widthPx === this._toolbarWidthPx) return;
    if (this.isUpdatePending) {
      this._menuFocusBefore = before;
      this._menuFocusCarried = true;
      return;
    }
    const target = before.held
      .map((control) => this._startControlElement(control))
      .find((element) => element !== null);
    target?.focus({ preventScroll: true });
  }

  /**
   * Whether focus has dropped out of the card to the page: nothing in the card holds it, or the
   * card itself, and nothing else on the page does either.
   *
   * @returns True where it has
   */
  private _focusDropped(): boolean {
    const active = this._focusedInCard();
    const card = this.renderRoot.querySelector('ha-card');
    if (active !== null && active !== card) return false;
    let page = document.activeElement;
    while (page?.shadowRoot?.activeElement) page = page.shadowRoot.activeElement;
    return page === null || page === document.body || page === this || page === card;
  }

  /**
   * The element the row draws for one of the start group's controls.
   *
   * @param control - The control
   * @returns Its element, or null where the row does not draw it
   */
  private _startControlElement(control: ToolbarFold.StartControl): HTMLElement | null {
    const root = this.renderRoot;
    if (control.kind === 'button') {
      return (
        root.querySelectorAll<HTMLElement>('.toolbar-start > .custom-button')[control.index] ?? null
      );
    }
    const kind = { add: 'add-event-button', todos: 'todos-button', filter: 'legend-button' }[
      control.kind
    ];
    return root.querySelector<HTMLElement>(`.toolbar-start > .${kind}`);
  }

  //-----------------------------------------------------------------------------
  // RESET
  //-----------------------------------------------------------------------------

  /** Whether a tap or hold expands the card, the one way it can be expanded. */
  private get _hasExpandAction(): boolean {
    const tapAction: Types.ActionConfig | null | undefined = this.config.tap_action;
    const holdAction: Types.ActionConfig | null | undefined = this.config.hold_action;
    return tapAction?.action === 'expand' || holdAction?.action === 'expand';
  }

  /**
   * Whether this card lets a device choose how it is drawn: its layout on the switcher, or a mode or
   * a number in the menu beside the date.
   */
  private get _offersLayouts(): boolean {
    return this._switcher.wantsViewSwitcher || this._modes.offersChoice;
  }

  /**
   * Whether the card has something a reset could ever undo: the date navigation, the view
   * switcher, the mode menu, the legend or an `expand` action. Decided by the configuration alone, never by
   * what the card shows, so neither the reset button nor a `reset` action comes and goes.
   */
  private get _hasResettable(): boolean {
    return (
      this._pages.wantsNavigation ||
      this._offersLayouts ||
      this._calendarFilter.offersFilter ||
      this._hasExpandAction ||
      this._todoSetup.kind !== 'none'
    );
  }

  /**
   * Whether the configuration asks for the reset button, and the card has something it could
   * ever undo (`_hasResettable`). Without that the button could only ever be hidden, so it is
   * not drawn, and it never moves the controls after it.
   */
  private get _wantsReset(): boolean {
    const toolbar = Config.resolveToolbar(this.config);
    return toolbar.show && toolbar.reset && this._hasResettable;
  }

  /**
   * Whether a `reset` action may run: the card has something a reset could ever undo, with
   * or without the button, and is not being edited, when it shows its configuration anyway.
   * Elsewhere `reset` is no action at all (`_cardActionRuns`).
   *
   * Also while an expansion shows that no `expand` action can undo any more: a configuration
   * change keeps the card expanded, so an edit that swaps `expand` for `reset` would otherwise
   * leave it expanded until a reload. Asked of the action only; the button keeps its rule.
   */
  private get _canReset(): boolean {
    if (this._isBeingEdited) return false;
    return this._hasResettable || (this.isExpanded && this.hasCompactModeLimits());
  }

  /**
   * Whether the card shows something its configuration does not, on this device: a page away
   * from home, a layout picked with the switcher (`_viewChoiceShows`), a calendar hidden or shown
   * against how the configuration starts it (`FilterController.legendDiffersFromStart`), or a compact card
   * expanded. Never while it is being
   * edited, when every control is inert: the page, the layout and the calendars show the
   * configuration then, and an expansion is left as it is for when editing ends.
   *
   * The page is the one asked for, so a press answers at once while home loads. An expansion
   * counts only where it shows, as a pick does: a card expanded as a list and switched to a
   * layout without compact limits keeps the flag and draws nothing different, and a lit button
   * with nothing to undo on screen would read as broken. A reset clears that flag too.
   */
  private get _differsFromConfiguration(): boolean {
    if (this._isBeingEdited) return false;
    return (
      this._day.dayIsOpen ||
      this._visit.monthIsOpen ||
      this._pages.pageRequested !== null ||
      this._year.yearAway ||
      this._viewChoiceShows ||
      this._calendarFilter.legendDiffersFromStart ||
      this._calendarFilter.onlyActive !== null ||
      this._todosDiffer ||
      (this._todosShown && !!this._todos?.chrome?.(this._todoHost).sortDiffers) ||
      // A held width can be cleared even while a narrow card has no divider.
      this._storedSidebarWidth !== undefined ||
      (this.isExpanded && this.hasCompactModeLimits()) ||
      this._month.monthSelectionAway
    );
  }

  /**
   * Whether this device shows the card's to-dos otherwise than it starts: the other body, or a
   * sidebar the viewer opened or closed against the policy at this width (spec §6.3).
   */
  private get _todosDiffer(): boolean {
    const setup = this._todoSetup;
    if (setup.kind !== 'mixed') return false;
    const width = this._cardWidthPx ?? 0;
    return (
      this._todosShown !== setup.startsOnTodos ||
      // A sidebar the viewer left otherwise than a first visit opens it, past the hysteresis.
      (this._docked &&
        this._storedSidebar !== undefined &&
        this._sidebarShown !==
          TodoConfig.sidebarOpens(
            setup,
            this._layoutView,
            width,
            undefined,
            true,
            (px) => this._layoutRoomy(this._layoutView, px),
            this._configuredSidebarWidth(width, this._layoutView),
            this._monthOpensSidebarFrom,
          )) ||
      // A mode drawn other than the author's would draw, where the sidebar shows it. The sidebar
      // first, as the To-dos view is made before `◧` reads its rail: made again later in the render
      // that draws it, it was not here to ask, and Reset waited for the next render.
      (this._drawsSidebar &&
        this._todoSurfaceOf('sidebar') !== undefined &&
        !!this._todos?.chrome?.(this._todoHost).sidebarDiffers)
    );
  }

  /**
   * Whether a layout picked with the switcher is held: one other than `view` (`SwitcherController.chooseLayout`
   * never stores `view` itself). It counts whatever it draws, since the pick is held, so a pick
   * the card is too narrow for, drawn as the same list the configuration draws there too, is
   * still something a reset undoes: the layout asked for goes back to `view`.
   */
  private get _viewChoiceShows(): boolean {
    return this._viewChoice !== null || this._modes.picksDiffer;
  }

  /**
   * The reset button, when the configuration asks for it.
   *
   * Named by Home Assistant's own word, as refresh is. Hidden while the card shows its
   * configuration, which it always does while it is being edited, after a check for a moment
   * where a press brought it back.
   *
   * @returns Button description for the wrapper, or undefined for none
   */
  private _resetButton(): Toolbar.ResetButton | undefined {
    if (!this._wantsReset) return undefined;

    return {
      label: this._haString('ui.common.reset'),
      active: this._differsFromConfiguration,
      confirmation: this._resetConfirmation ?? undefined,
      onActivate: () => this._resetToConfiguration(),
    };
  }

  /**
   * Shows the reset button's check for `RESET_CONFIRMATION`, then lets it fade out for
   * `RESET_FADE` still showing the check, and only then gives it its U-turn back, by which time it
   * is hidden: drawing the U-turn for the fade made the button flash back before it went. A press
   * during any of it does nothing, there being nothing left to undo; a change made during it shows
   * the button as itself again at once, since `active` wins over the check.
   */
  private _confirmReset(): void {
    clearTimeout(this._resetConfirmTimer);
    this._resetConfirmation = 'showing';
    this._resetConfirmTimer = setTimeout(() => {
      this._resetConfirmation = 'leaving';
      this.requestUpdate();
      this._resetConfirmTimer = setTimeout(() => {
        this._resetConfirmTimer = undefined;
        this._resetConfirmation = null;
        this.requestUpdate();
      }, Constants.TIMING.RESET_FADE);
    }, Constants.TIMING.RESET_CONFIRMATION);
  }

  /** Ends a reset's check at once, as on disconnect, so a card put back is never stuck on it. */
  private _settleResetConfirmation(): void {
    clearTimeout(this._resetConfirmTimer);
    this._resetConfirmTimer = undefined;
    this._resetConfirmation = null;
  }

  /**
   * Brings the card back to its configuration on this device: the days it opens with, `view`,
   * the calendars it starts hidden and a compact card collapsed. Forgets the layout and the calendars
   * remembered for this configuration, in one write.
   *
   * Every other card with this configuration shares that memory, and takes up the calendars
   * shown at once, as after a legend press. Its layout stays until it is reset itself, reloaded
   * or edited, since the switcher's choice is never announced.
   *
   * The view goes first: home's days follow the view on screen. Nothing is fetched for the view
   * or the calendars; home is drawn from its cache, and fetched only where it is due or a
   * calendar changed while the card was away.
   */
  private _resetToConfiguration(): void {
    if (this._isBeingEdited) {
      Logger.debug('Not resetting while the card is being edited');
      return;
    }
    if (!this._canReset) return;

    Logger.debug('Resetting to the configuration');
    let forgotten: boolean | undefined;
    if (this._choosing !== null) {
      // The to-do choices go with it: the body, sidebar and list sort orders, and the sidebar's
      // width on this page. So does what v7 kept, which would come back.
      const path = this.ownerDocument.location?.pathname;
      forgotten = this._kept(DeviceChoices.resetChoices(this._choosing, path));
    } else if (this._layoutsOf !== null) {
      forgotten = this._kept(DeviceChoices.resetFullSize(this._layoutsOf.card));
    }
    if (this._todoSetup.kind !== 'none') {
      this._sidebarResize?.cancel();
      if (this._storedSidebarWidth !== undefined || this._sidebarWidthTimer !== undefined) {
        clearTimeout(this._sidebarWidthTimer);
        this._sidebarWidthTimer = this._storedSidebarWidth = undefined;
      }
      this._todoSurfaces.get('view')?.resetSorts?.();
    }
    this._bringBack(EVERY_PART, forgotten, true);
    // The check belongs to the button; a card reset by its action alone has none to show it.
    if (this._wantsReset) this._confirmReset();
  }

  /**
   * Brings parts of the card back to their start, in what is on screen: what the device chose is
   * forgotten by then, or left out. Reset brings back all of it and more, `idle_return` the parts
   * its author names.
   *
   * @param parts - Which
   * @param forgotten - Whether `localStorage` took it, or undefined where nothing was stored
   * @param pressed - Whether somebody asked for it, or the card does it by itself
   */
  private _bringBack(
    parts: ReadonlySet<IdleReturn.ReturnPart>,
    forgotten: boolean | undefined,
    pressed: boolean,
  ): void {
    this._pages.sayDates();
    // What the days were, to fade them in where another layout, mode, page or body comes back.
    const was = {
      view: this._effectiveView,
      mode: this._modes.modeDrawn,
      page: this._pages.pageRequested,
      day: parts.has('view') ? this._day.dropDay() : null,
      todos: this._todosShown,
      dock: this._drawsSidebar,
      sidebar: this._drawsSidebar && this._todos?.chrome?.(this._todoHost).sidebarDiffers,
    };
    if (parts.has('view')) {
      this._visit.dropMonth();
      this._bringViewBack();
    }
    if (parts.has('calendars')) this._calendarFilter.resetChoices(forgotten);
    if (parts.has('today')) {
      this._reading.forget();
      this._month.headingSelection = null;
      this._month.monthSelection = null;
      this._month.monthFocusDay = null;
      this._pages.carriedDay = null;
      this._pages.goToPage(null);
      this._year.resetYear(pressed);
      this._gridRoom.placeAgain();
      // Where the opened day stays, it is home's.
      if (this._day.dayIsOpen) this._day.showDay(this._pages.dayForOneDay());
    }
    // The body switches without the motion a press makes, so the one drawn anew fades in here:
    // another body, or the calendar in another layout or mode, or on another page. The calendars shown again alone do
    // not.
    if (
      this._todosShown !== was.todos ||
      (!this._todosShown &&
        (this._effectiveView !== was.view ||
          this._modes.modeDrawn !== was.mode ||
          this._pages.pageRequested !== was.page ||
          was.day !== null ||
          this._drawsSidebar !== was.dock ||
          (parts.has('view') && was.sidebar)))
    ) {
      this._swipe.queueBodyArrival(undefined, was.sidebar === true);
    }
    if (!pressed) this._pages.quiet();
    this.requestUpdate();
  }

  /**
   * The layout, its mode, count and switches as the configuration starts them, the to-dos' body and
   * sidebar with them, and a compact card folded. The day opened has gone already.
   */
  private _bringViewBack(): void {
    const chose = this._viewChoiceShows;
    const showedTodos = this._todosShown;
    const forget = () => {
      this._viewChoice = null;
      this._modes.forgetPicks(this._settledWidth);
    };
    // A start for narrow cards is decided anew, by the width now, whether or not anything was picked,
    // and before the to-dos, which it may start on.
    const { hasNarrowStart } = this._modes;
    if (hasNarrowStart) forget();
    if (this._todoSetup.kind !== 'none') {
      const shows = this._todoSetup.kind === 'todo-only' || this._todoSetup.startsOnTodos;
      // The body switches as a press would switch it, the height held or released with it (spec §7.9).
      if (shows && !showedTodos) this._holdTodoHeight();
      if (!shows) {
        this._todoHold = null;
        this._todoCold = false;
      }
      this._todosShown = shows;
      this._storedSidebar = undefined;
      // The author's mode, held, so neither the opener's nor a write storage refused brings back
      // the one just taken away.
      this._heldSidebarMode = this._todoSetup.sidebarMode;
      this._heldSidebarList = null;
      this._sidebarDecided = false;
      // The sidebar's mode starts over with it, the author's again (spec §6.3).
      this._todoSurfaces.get('sidebar')?.dispose();
      this._todoSurfaces.delete('sidebar');
    }

    if (chose || hasNarrowStart) {
      if (!hasNarrowStart) forget();
      const fit = ViewConfig.resolveColumnFitIfPicked(
        this.requestedView,
        this._fitConfig,
        this._measuredWidthPx,
      );
      this._takeFit(fit);
    }
    // After the pick goes, so the dock is decided for the layout that comes back, and that layout
    // fitted to the width the dock leaves it (spec §6.2).
    if (this._todoSetup.kind !== 'none') this._reconcileDock();
    this.isExpanded = false;
  }

  /**
   * Brings the parts `idle_return` names back, once nobody touched the card for long enough or its
   * page was loaded anew (`IdleReturnController`). What the device chose goes with them, and nothing
   * else it keeps.
   *
   * @param parts - Which
   * @param reload - Whether it is a reload, before the first draw: what was chosen is left out at
   *   once, and forgotten once the card has found itself on a dashboard, since a preview must
   *   forget nothing and may only be told later that it is one
   */
  private _returnToStart(parts: ReadonlySet<IdleReturn.ReturnPart>, reload: boolean): void {
    const card = this._choosing;
    if (card === null) return;
    let forgotten: boolean | undefined;
    if (reload) {
      DeviceChoices.leaveOut(card, parts);
      this._settleSoon(card);
    } else forgotten = this._kept(DeviceChoices.returnChoices(card, parts));
    if (parts.has('view')) {
      // Its page, which it reads as it is made.
      this._todoSurfaces.get('view')?.dispose();
      this._todoSurfaces.delete('view');
    }
    this._bringBack(parts, forgotten, false);
    if (parts.has('today')) {
      this._month.monthToStart(true);
      this._scrollsToStart = true;
    }
  }

  /** Whether everything that scrolls in the card goes back to its start with the next draw. */
  private _scrollsToStart = false;

  /**
   * Scrolls everything in the card back to where it starts, after a return drew it: a wall left
   * scrolled would hide today. One day's hours go to where they open. The month's weeks and lists
   * stand at their day by themselves, and so does the year, whose start is no place to be: its months
   * side by side begin a year ago (`MonthController.monthToStart`, `YearController.resetYear`).
   */
  private _scrollToStart(): void {
    if (!this._scrollsToStart) return;
    this._steps.forget();
    this._endless?.toStart();
    const placed =
      this._yearDrawn || this._endless?.runs
        ? this.renderRoot.querySelector('.content-container')
        : null;
    for (const element of this.renderRoot.querySelectorAll<HTMLElement>(
      ':not(.month-weeks, .month-track):not(.month-days)',
    )) {
      if (placed?.contains(element)) continue;
      if (element.scrollTop !== 0) element.scrollTop = 0;
      // Days that slide go back to their first by themselves.
      if (this._gridRun.slides && element.matches('.content-container')) continue;
      if (element.scrollLeft !== 0) element.scrollLeft = 0;
    }
    this._viewHost.gridPinned();
  }

  /**
   * The card's `reset` action: what the toolbar's reset button does, run only where the card
   * shows something its configuration does not. Elsewhere there is nothing to undo, so it
   * writes nothing and shows no check, as the button, hidden then, cannot be pressed.
   */
  private _resetFromAction(): void {
    if (!this._differsFromConfiguration) {
      Logger.debug('Nothing to reset');
      return;
    }
    this._resetToConfiguration();
  }
}

//-----------------------------------------------------------------------------
// ELEMENT REGISTRATION
//-----------------------------------------------------------------------------

interface CalendarCardConstructor extends CustomElementConstructor {
  getStubConfig?: typeof Config.getStubConfig;
}

const element = customElements.get('calendar-card-pro-dev');
if (element) {
  (element as CalendarCardConstructor).getStubConfig = Config.getStubConfig;
}

// Entries of days opened before a reload may lie behind this page, on any view.
dayHistory.resume();

window.customCards = window.customCards || [];
window.customCards.push({
  type: 'calendar-card-pro-dev',
  name: 'Calendar Card Pro',
  preview: true,
  description:
    'Events and to-dos in one card, grouped by person or purpose, as a list, columns, a time grid or a month.',
  // Home Assistant shows it as the help icon of its card editor dialog, so it opens on the docs.
  documentationURL: 'https://calendar-card-pro.alexpfau.com',
  getEntitySuggestion: entitySuggestion,
});
