/**
 * List-view rendering functions for Calendar Card Pro.
 */

import { TemplateResult, html, nothing } from 'lit';
import { classMap } from 'lit/directives/class-map.js';
import { keyed } from 'lit/directives/keyed.js';
import { repeat } from 'lit/directives/repeat.js';
import { styleMap } from 'lit/directives/style-map.js';

import * as Activation from './activation';
import { renderDateLevel } from './date-level';
import { weekDates } from './day-separators';
import { type FadeOptions, fadeEdges } from './edge-fade';
import { gridDrawsEvent, gridDrawsMore } from './grid';
import * as LaneRender from './lanes';
import * as Leaves from './leaves';
import * as Presentation from './presentation';
import * as Styles from './styles';
import {
  type SummaryDate,
  type SummaryDays,
  renderSummaryCell,
  renderSummaryDate,
  summaryDates,
} from './summary';
import * as TextScale from './text-scale';
import { type EventRun, todoLeaves } from './todo-seam';
import * as Toolbar from './toolbar';
import { DEFAULT_CONFIG } from '../config/config';
import * as Constants from '../config/constants';
import * as Types from '../config/types';
import * as ViewConfig from '../config/view';
import * as Localize from '../translations/localize';
import * as ColorMix from '../utils/color-mix';
import { getCalendarDayDiff } from '../utils/dates';
import * as FormatUtils from '../utils/format';
import * as Helpers from '../utils/helpers';
import * as Links from '../utils/links';
import { WEEKS_DRAWN } from '../utils/month-follow';
import * as Paging from '../utils/paging';
import * as TextDirection from '../utils/text-direction';
import * as Zone from '../utils/zone';

/**
 * Re-exported so the card can dispatch between views through a single import namespace. Keeping every renderer reachable as `Render.*` means the call sites in the card's view dispatch read as a set rather than pulling from different modules.
 */
export { renderColumnGroupedEvents } from './column';
export { renderGridGroupedEvents } from './grid';
export { renderMonthGroupedEvents } from './month';

/**
 * Whether a view draws at least one event for these days, rather than only empty-day
 * placeholders, a grid `+N` block or nothing at all.
 *
 * Asked before the content renders, because the card decides from it whether `ha-card`
 * hosts tap targets, and so whether it may still present itself as a button. List and
 * column views draw every event their days hold; grid view draws a subset, which
 * `gridDrawsEvent` works out.
 *
 * @param view - The view that renders the days
 * @param days - The days it renders, after any width-driven reduction
 * @param config - Card configuration, resolved for that view
 * @param lanes - The lanes Grid divides its days among
 * @returns True when at least one event is drawn
 */
export function drawsEvent(
  view: Types.EffectiveView,
  days: Types.EventsByDay[],
  config: Types.Config,
  lanes?: Parameters<typeof gridDrawsEvent>[2],
): boolean {
  if (view === 'grid') return gridDrawsEvent(days, config, lanes);
  return days.some((day) => day.events.some((event) => !event._isEmptyDay));
}

/**
 * Whether a view draws a "+N" of its own outside Month, whose day cells are controls anyway: Grid's,
 * in its all-day band and its hours.
 *
 * @param view - The view that renders the days
 * @param days - The days it renders, after any width-driven reduction
 * @param config - Card configuration, resolved for that view
 * @param cascadeThresholdMin - As Grid lays its hours out with them (`renderGridGroupedEvents`)
 * @param overflowStripPct - The width it gives a strip
 * @param lanes - The lanes it divides them among
 * @param bandAt - The moment its all-day band is laid out for
 * @returns True when at least one is drawn; in Agenda's Summary, when one may be, since the width
 *   decides it after the render
 */
export function drawsMore(
  view: Types.EffectiveView,
  days: Types.EventsByDay[],
  config: Types.Config,
  cascadeThresholdMin?: Parameters<typeof gridDrawsMore>[2],
  overflowStripPct?: Parameters<typeof gridDrawsMore>[3],
  lanes?: Parameters<typeof gridDrawsMore>[4],
  bandAt?: number,
): boolean {
  if (view === 'list') return ViewConfig.summaryLines(config) !== undefined && days.length > 0;
  return (
    view === 'grid' &&
    gridDrawsMore(days, config, cascadeThresholdMin, overflowStripPct, lanes, bandAt)
  );
}

/**
 * Whether a view draws at least one link in its events' rows (`open_links`).
 *
 * Asked before the content renders, as `drawsEvent` is: a card holding a link may not present
 * itself as a button, because a button's content is no place for a link.
 *
 * @param view - The view that renders the days
 * @param days - The days it renders, after any width-driven reduction
 * @param config - Card configuration, resolved for that view
 * @returns True when at least one row draws a link
 */
export function drawsLink(
  view: Types.EffectiveView,
  days: Types.EventsByDay[],
  config: Types.Config,
): boolean {
  // A month's cells draw a title and a time alone; its rows, with their links, are the day
  // list's, which is drawn in a panel of its own rather than in the card.
  if (
    view === 'month' ||
    !ViewConfig.VIEW_SCOPE.open_links.has(view) ||
    !Presentation.rowLinksOn(config)
  ) {
    return false;
  }
  return days.some((day) =>
    day.events.some((event) => {
      if (event._isEmptyDay) return false;
      const links = Links.rowLinks(Presentation.shownRowText(event, config), event._source);
      return links.location !== undefined || links.description !== undefined;
    }),
  );
}

//-----------------------------------------------------------------------------
// MAIN CARD STRUCTURE RENDERING
//-----------------------------------------------------------------------------

/**
 * Render the corner's answer to a refresh someone asked for, on a card with no refresh
 * button: the button's check, or its alert where a calendar could not be loaded, in place of
 * the spinner that turned before it.
 *
 * A picture only, hidden from assistive technology: as a live region with nothing in it but
 * an icon it would promise an announcement it never makes. A calendar that failed is named
 * in words by the notice at the card's foot.
 *
 * @param outcome How the refresh ended
 * @returns The corner indicator
 */
function renderRefreshOutcome(outcome: 'done' | 'failed'): TemplateResult {
  return html`<div
    class=${`loading-indicator ${Toolbar.REFRESH_PHASE_CLASS[outcome]}`}
    aria-hidden="true"
  >
    <svg class="loading-indicator-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d=${Toolbar.REFRESH_PHASE_ICON[outcome]}></path>
    </svg>
  </div>`;
}

/**
 * The control that runs the card's own `tap_action` while the card hosts controls of its own.
 *
 * A button may not contain another, so a card whose events, links or toolbar are buttons
 * cannot be one itself. This control stands in for it: a native button, first in the card's
 * Tab order, which runs the card's tap from the keyboard and from assistive technology. It
 * takes no pointer input, so a tap on the card still lands where it always did.
 */
/**
 * What a card with to-do lists draws beside or in place of the calendar (spec §6.1): the docked
 * sidebar's region, the To-dos view while it shows, and a title row of its own where no toolbar
 * draws one, holding + and the minimal switcher.
 */
export interface TodoStructure {
  sidebar?: TemplateResult;
  sidebarSeparator?: TemplateResult;
  /**
   * The To-dos view, handed the toolbar's heading row to draw over its pane, as the dock draws it
   * over the calendar (spec §7.2); undefined where the toolbar draws no heading row.
   */
  view?: (heading?: TemplateResult) => TemplateResult;
  titleRow?: (title: TemplateResult, wayBack?: TemplateResult) => TemplateResult;
  /**
   * The To-dos view's type, the card's own sizes rather than the layout's, as the sidebar's
   * region carries them too.
   */
  surfaceType?: Readonly<Record<string, string>>;
  /**
   * What the to-do surfaces last said, read out by the card's status region: a text node of its
   * own each time, so the same words said twice are committed, and read out, twice.
   */
  status?: string | Text;
  /**
   * What `ha-card` takes for the To-dos view's height (spec §7.9): a height held across the swap,
   * a to-do-only card's floor and caps.
   */
  style?: Record<string, string>;
  /** Its classes for the same: the cold start's height, the to-do-only floor. */
  className?: string;
}

/**
 * The card's corner while no refresh button is drawn: how a refresh someone asked for ended, or
 * the spinner while the card loads. Both templates draw it.
 *
 * Kept at the indentation it had inside the card's template, since the whitespace around the
 * spinner is drawn, and a card without lists must draw it as it always did.
 *
 * @param phase - The refresh's phase
 * @param isLoading - Whether the card loads
 * @returns The corner, or nothing
 */
// prettier-ignore
function renderCorner(
  phase: Toolbar.RefreshPhase,
  isLoading: boolean,
): TemplateResult | typeof nothing {
  if (phase === 'done' || phase === 'failed') return renderRefreshOutcome(phase);
  if (!isLoading && phase !== 'turning') return nothing;
  return html`
                  <div
                    class=${phase === 'turning'
                      ? 'loading-indicator'
                      : 'loading-indicator unasked'}
                    role="status"
                    aria-live="polite"
                    title="Loading"
                  >
                    <div class="spinner" aria-hidden="true"></div>
                  </div>
                `;
}

export interface TapControl extends Leaves.KeyControl {
  /** For `expand`, whether the card is expanded; undefined for any other action. */
  expanded?: boolean;
}

/** The cards holding a tab stop only for the focus `focusCardItself` gave them. */
const cardsFocusedItself = new WeakSet<HTMLElement>();

/**
 * Focuses a card with lists as its focus of last resort (spec §13.3) without leaving it a tab stop.
 *
 * `ha-card` is a shadow host, and in Chromium and WebKit alike a host whose tabindex is negative
 * takes everything slotted into it out of the Tab order: bound as `tabindex="-1"` for this, it left
 * no control of a card with lists reachable by Tab, and a card focused that way still sends WebKit's
 * next Tab past all of them. So the card takes `tabindex="0"` for this focus alone, and gives it up
 * once focus leaves it, at once where it did not take focus, and as the card is taken off the page,
 * where WebKit fires no blur (`releaseCardItself`). The card's own button keeps its.
 * Bound as the card's `focus`, so everything that focuses the card goes through it.
 *
 * @param options - As for `HTMLElement.focus`
 */
function focusCardItself(this: HTMLElement, options?: FocusOptions): void {
  if (this.hasAttribute('tabindex')) {
    HTMLElement.prototype.focus.call(this, options);
    return;
  }
  this.setAttribute('tabindex', '0');
  cardsFocusedItself.add(this);
  HTMLElement.prototype.focus.call(this, options);
  if ((this.getRootNode() as Document | ShadowRoot).activeElement === this) {
    this.addEventListener('blur', releaseOnBlur);
  } else {
    releaseCardItself(this);
  }
}

/** Gives up the card's stop as focus leaves it (`focusCardItself`). */
function releaseOnBlur(this: HTMLElement): void {
  releaseCardItself(this);
}

/**
 * Focuses the card itself where nothing in it is left to focus, on any card (`focusCardItself`).
 *
 * @param card - The card's `ha-card`
 */
export function focusCard(card: HTMLElement | null): void {
  if (card) focusCardItself.call(card, { preventScroll: true });
}

/**
 * Gives up the tab stop `focusCardItself` gave a card, if it still holds one.
 *
 * @param card - The card's `ha-card`
 */
export function releaseCardItself(card: HTMLElement | null): void {
  if (!card || !cardsFocusedItself.delete(card)) return;
  card.removeEventListener('blur', releaseOnBlur);
  if (card.getAttribute('role') !== 'button') card.removeAttribute('tabindex');
}

/**
 * Render the main calendar card structure. Creates a stable DOM structure for card-mod compatibility.
 *
 * @param customStyles Custom style properties from configuration
 * @param title Card title from configuration
 * @param content Main card content (events or status)
 * @param handlers Event handler functions
 * @param isLoading Flag to mark the card as busy while events load
 * @param titlePending True while a templated title awaits its first value
 * @param effectiveView The view actually being rendered, after any width fallback
 * @param hasTapAction Whether the card has a keyboard-accessible tap action
 * @param hasHoldAction Whether the card has a pointer hold action
 * @param notice The fetch-failure notice, drawn after the content
 * @param toolbar The controls for the header toolbar; none draws no toolbar
 * @param hostsControls Whether the card draws interactive children of its own
 * @param contentPending Whether the days drawn are about to be replaced by another page's
 * @param refreshPhase Where a refresh someone asked for stands; the corner shows it where no
 * refresh button does
 * @param swipePaging Whether a swipe pages the card, which hands the browser only vertical
 * panning on the card, its toolbar's rows and its body (`swipe-paging`), or from the heading and
 * the day's date alone, over lanes that scroll (`swipe-head`); a month a finger turns up or down
 * as well takes no panning at all on its weeks (`swipe-down`)
 * @param tapControl The control standing in for the card's tap while it hosts controls
 * @param weatherStale Whether the forecast drawn is out of date (`weather-stale`), which dims it
 * @param lanesScroll Whether a list's lanes scroll sideways (`lanes-scroll`), which the events
 * area then does under its pinned dates
 * @param todo The card's to-do surfaces, where it has lists
 * @param daysScroll Whether Columns or Grid holds its days at `min_day_width` under `cramp` and
 * the events area scrolls them sideways (`days-scroll`)
 * @param scrollsAlone Whether the events area scrolls up and down and holds nothing that takes
 * focus, which gives it a tab stop as scrolling sideways does
 * @param areaName What the events area is called where it takes a tab stop or more waits past an
 * edge of it: the card's title, or else the layout's name
 * @param unknownEmptyDays Whether to hide empty-day notices while keeping their space
 * @param areaPins Reads what stays in place over the events area while it scrolls, which never
 * fades (`edge-fade.ts`)
 * @param listColumns Whether List's days stand in columns (`list-in-columns`), or in more of them
 * than are in view, which the events area scrolls sideways (`columns-scroll`), as they are held to
 * pages (`scroll`) or scroll on without an end (`run`, `columns-run`); or that Agenda's Summary does,
 * down the area (`summary`, `days-run-on`), or that Grid's days slide through it (`slide`,
 * `days-slide`)
 * @param nowNext Now & Next above the days (`now-next.ts`), null where the page on screen has
 * none, and undefined on a card without it, which keeps the header's nodes as they are
 * @param holdControl The button that runs the card's hold for the keyboard, where no other control does
 * @returns TemplateResult for the complete card
 */
export function renderMainCardStructure(
  customStyles: Record<string, string>,
  title: string | undefined,
  content: TemplateResult,
  handlers: {
    keyDown: (ev: KeyboardEvent) => void;
    keyUp: (ev: KeyboardEvent) => void;
    click: (ev: MouseEvent) => void;
    pointerDown: (ev: PointerEvent) => void;
    pointerMove: (ev: PointerEvent) => void;
    pointerUp: (ev: PointerEvent) => void;
    pointerCancel: (ev: PointerEvent) => void;
    pointerLeave: (ev: PointerEvent) => void;
    lostPointerCapture: (ev: PointerEvent) => void;
    /**
     * A listener that may refuse a finger's scroll, bound only where the card can be drawing
     * a new event; anywhere else the card binds none, so a touch never waits on it.
     */
    touchMove?: EventListenerObject;
    /**
     * Hears every `touchend` on the card, which ends the ripple's press, and refuses the lifting
     * finger's while it opens the popover; see the card.
     */
    touchEnd?: (ev: TouchEvent) => void;
    /**
     * Refuses the browser's own text selection and drag while a press may move an event,
     * bound only on a card that moves events by drag.
     */
    nativeDrag?: (ev: Event) => void;
  },
  isLoading: boolean = false,
  titlePending: boolean = false,
  effectiveView: Types.EffectiveView = 'list',
  hasTapAction: boolean = false,
  hasHoldAction: boolean = false,
  notice: TemplateResult | typeof nothing = nothing,
  toolbar: Toolbar.HeaderToolbar = {},
  hostsControls: boolean = false,
  contentPending: boolean = false,
  refreshPhase: Toolbar.RefreshPhase = 'idle',
  swipePaging: boolean | 'head' | 'down' = false,
  tapControl?: TapControl,
  weatherStale: boolean = false,
  lanesScroll: boolean = false,
  todo?: TodoStructure,
  daysScroll: boolean = false,
  scrollsAlone: boolean = false,
  areaName?: string,
  unknownEmptyDays: boolean = false,
  areaPins?: FadeOptions['pins'],
  listColumns?: 'beside' | 'scroll' | 'run' | 'summary' | 'slide',
  nowNext?: TemplateResult | typeof nothing | null,
  holdControl?: Leaves.KeyControl,
  skipControl?: Leaves.KeyControl,
): TemplateResult {
  const isPointerInteractive = hasTapAction || hasHoldAction;
  // A button may not contain another. While the card hosts controls of its own it stops
  // presenting itself as one to assistive technology, and its tap moves to a control of its
  // own, first in its Tab order (`TapControl`), so the card is not a focusable container
  // whose Enter nobody announces. A pointer tap anywhere off the controls still runs the tap
  // action, which is why the ripple and cursor stay. The ripple's binding carries the control,
  // so a card without one keeps exactly the nodes it had.
  const isCardButton = hasTapAction && !hostsControls;
  const tapButton =
    hasTapAction && hostsControls && tapControl
      ? html`<button
          class="card-tap-control"
          type="button"
          aria-label=${tapControl.label}
          aria-expanded=${tapControl.expanded === undefined ? nothing : String(tapControl.expanded)}
          @keydown=${Leaves.pressOnce}
          @click=${(ev: MouseEvent) => {
            ev.stopPropagation();
            tapControl.activate(ev.currentTarget as HTMLElement);
          }}
        ></button>`
      : nothing;
  const ripple = isPointerInteractive ? html`<ha-ripple></ha-ripple>` : nothing;
  // Past what stands over the days, for the keyboard, before anything else of the card.
  const skipButton = skipControl ? Leaves.renderKeyControl(skipControl, 'skip-control') : nothing;
  const holdButton = holdControl ? Leaves.renderKeyControl(holdControl) : nothing;
  const lead =
    skipControl || holdControl
      ? html`${skipButton}${tapButton}${holdButton}${ripple}`
      : tapButton === nothing
        ? ripple
        : html`${tapButton}${ripple}`;
  const hasTitle = Boolean(title || titlePending);
  const ownTitle = hasTitle
    ? html`<h1 class="card-header">${title}</h1>`
    : html`<div class="card-header-placeholder"></div>`;
  // Without a toolbar the way back stands at the end of its own line below the title.
  const headed = Toolbar.drawsToolbar(toolbar);
  const wayBack = headed ? undefined : toolbar.wayBack;
  const bare = !headed && toolbar.heading?.sharedTitle ? toolbar.heading : undefined;
  const identity = bare ? html`${ownTitle}${Toolbar.renderHeading(bare, undefined)}` : ownTitle;
  const titleBlock = bare
    ? html`${identity}${wayBack ?? nothing}`
    : wayBack
      ? html`${ownTitle}${wayBack}`
      : ownTitle;
  // The header toolbar rule:
  // - no control: no toolbar, and the header exactly as it was before there was one. Hence
  //   a single binding below; a second, even one rendering nothing, adds a marker and a
  //   text node to the header.
  // - with a control: two rows above the events. The action row (a folded filter and add,
  //   the view switch, reset and refresh) when it holds a control, then the heading row: the
  //   title as a small label over the month the page starts in, the date navigation, and the
  //   filter's chips where they all fit.
  // With a toolbar the title moves into the heading row, as a small label over the month,
  // keeping its element and classes inside `.header-container`; `.header-container
  // h1.card-header` still finds it, `.header-container > h1.card-header` only without one.
  const toolbarBlock = Toolbar.renderHeaderToolbar(toolbar, titleBlock);
  const headerClass = toolbarBlock
    ? 'header-container has-toolbar'
    : bare
      ? 'header-container shared-title-bare'
      : 'header-container';
  // Last above the days, in the row's own binding: one template whether the lines are drawn or not,
  // so paging to and from today keeps the header's controls, and focus on them.
  const above = (row: unknown) => (nowNext === undefined ? row : html`${row}${nowNext}`);
  // Days about to give way to another page's are dimmed until its events arrive. A class
  // only while that is so, so the container reads as it always has otherwise.
  const contentClass = `content-container${contentPending ? ' page-pending' : ''}${unknownEmptyDays ? ' unknown-empty-days' : ''}`;
  // The area takes a tab stop of its own where a keyboard user could otherwise not scroll it, as
  // WebKit gives a scroller none: where days or lanes scroll sideways in it (backlog item 663), and
  // where it scrolls up and down with nothing in it that takes focus (backlog item 759). Named as a
  // group there, so a screen reader says what the stop is, and wherever more waits past an edge.
  const columnsScroll = listColumns === 'scroll' || listColumns === 'run';
  const daysRunOn = listColumns === 'summary';
  const daysSlide = listColumns === 'slide';
  const scrollsHere = daysScroll || lanesScroll || columnsScroll || daysRunOn || scrollsAlone;
  const scrollStop = scrollsHere ? '0' : nothing;
  const fades = fadeEdges({
    axis: columnsScroll ? 'x' : daysScroll || lanesScroll || daysSlide ? 'both' : 'y',
    name: areaName,
    group: scrollsHere,
    // A card that is a button itself holds no landmark.
    region: !isCardButton,
    // Nothing stays over days that scroll on, whose every part would be styled anew for its ground.
    ...(daysRunOn ? { before: WEEKS_DRAWN.before } : { pins: areaPins }),
  });
  // `viewCssClass` returns '' for list view, so the filter is what keeps a stray
  // separator out of the class attribute. `swipe-paging` only while a swipe pages the card,
  // so a card that does not swipe keeps the browser's touch behavior untouched.
  const cardClasses = [
    'calendar-card-pro',
    ViewConfig.viewCssClass(effectiveView),
    isPointerInteractive ? 'card-interactive' : '',
    swipePaging === 'head'
      ? 'swipe-head'
      : swipePaging === 'down'
        ? 'swipe-paging swipe-down'
        : swipePaging
          ? 'swipe-paging'
          : '',
    weatherStale ? 'weather-stale' : '',
    lanesScroll ? 'lanes-scroll' : '',
    daysScroll ? 'days-scroll' : '',
    daysRunOn ? 'days-run-on' : listColumns && !daysSlide ? 'list-in-columns' : '',
    daysSlide ? 'days-slide' : '',
    columnsScroll ? 'columns-scroll' : '',
    listColumns === 'run' ? 'columns-run' : '',
  ]
    .filter((cls) => cls !== '')
    .join(' ');
  // Where List's dates stand at the top of their days, for the level they have there (`date-level.ts`).
  const topClass =
    effectiveView === 'list' && customStyles[Styles.DATE_ALIGNMENT] === 'top'
      ? ' dates-on-top'
      : '';
  // Whether List's or Columns' events are tinted, which keeps their washes and rings to the event's
  // own box; untinted, they start before its edge, the accent bar inside them (backlog items 864
  // and 870). Read off the inset a tint writes for its bars, so the layout's configuration is not
  // resolved again. Last, after a card with lists' own classes, so those keep their order.
  const tintClass =
    (effectiveView === 'list' || effectiveView === 'column') &&
    customStyles[Styles.TINTED_BAR_INSET] !== undefined
      ? ' events-tinted'
      : '';

  // Whether a weekend's dates have a background, in Agenda.
  const weekendClass = customStyles[Styles.WEEKEND_DATES] === undefined ? '' : ' weekend-dates';

  if (todo) {
    // A card with to-do lists draws through a template of its own, so a card without keeps this
    // one, node for node (spec §6.1). Docked, the toolbar's heading row moves into the calendar
    // column beside the sidebar; the To-dos view takes the calendar's place while it shows, and
    // the heading row moves into its pane, beside the rail, alike. The action row keeps its one
    // place in the header in every body, so a press on a control there keeps its element and
    // focus across a switch.
    const rows = Toolbar.toolbarRows(toolbar, titleBlock);
    const header = rows?.[0] ?? todo.titleRow?.(identity, wayBack) ?? titleBlock;
    const beside = Boolean(todo.sidebar || todo.view);
    const heading = beside ? nothing : above(rows?.[1] ?? nothing);
    // The days sit flush inside the area, with no text node either side, as a card without lists
    // draws them; Prettier would break the line around them.
    // prettier-ignore
    const calendar = html`<div class=${contentClass} tabindex=${scrollStop} ${fades}>${content}</div>`;
    const viewType = styleMap(todo.surfaceType ?? {});
    // Focusable from script on a card with lists, the end of every focus chain (spec §13.3), through
    // its own focus rather than a tabindex (`focusCardItself`).
    return html`<ha-card
      class=${`${todo.className ? `${cardClasses} ${todo.className}` : cardClasses}${topClass}${tintClass}${weekendClass}`}
      style=${styleMap({ ...customStyles, ...todo.style })}
      tabindex=${hasTapAction && tapButton === nothing ? '0' : nothing}
      .focus=${focusCardItself}
      role=${isCardButton ? 'button' : nothing}
      aria-busy=${isLoading ? 'true' : 'false'}
      @keydown=${handlers.keyDown}
      @keyup=${handlers.keyUp}
      @click=${handlers.click}
      @pointerdown=${handlers.pointerDown}
      @pointermove=${handlers.pointerMove}
      @pointerup=${handlers.pointerUp}
      @pointercancel=${handlers.pointerCancel}
      @pointerleave=${handlers.pointerLeave}
      @lostpointercapture=${handlers.lostPointerCapture}
      @touchmove=${handlers.touchMove ?? nothing}
      @touchend=${handlers.touchEnd ?? nothing}
      @selectstart=${handlers.nativeDrag ?? nothing}
      @dragstart=${handlers.nativeDrag ?? nothing}
    >
      ${lead}${toolbar.refresh ? nothing : renderCorner(refreshPhase, isLoading)}
      <div class=${headerClass}>${header}${heading}</div>
      ${
        todo.view
          ? html`<div class="todo-view" style=${viewType}>${todo.view(rows?.[1])}</div>`
          : todo.sidebar
            ? html`<div class="todo-dock">
                ${todo.sidebar} ${todo.sidebarSeparator ?? nothing}
                <div class="todo-calendar">${above(rows?.[1] ?? nothing)}${calendar}</div>
              </div>`
            : calendar
      }
      ${notice}<span class="todo-status" role="status">${todo.status ?? ''}</span>
    </ha-card>`;
  }

  // The header's binding stands on a line of its own, as it did before there was a toolbar, so a
  // card without one keeps the same whitespace on either side of its title, byte for byte.
  // Prettier treats the space at a block element's edges as insignificant and pulls the binding
  // onto the div's line, so this template is kept as written; match its style by hand.
  //
  // The title is always rendered with the same structure, even if empty. A templated title holds
  // the h1 open from first paint, so the header does not gain 16px of margin the moment its value
  // arrives. That is a claim about the *pending* window only: once a value is in hand the header
  // behaves exactly as it would for a static title of the same text, so a template resolving to an
  // empty string collapses back to the zero-height placeholder rather than leaving an empty heading
  // taking up space forever. The content container is always present.
  //
  // Neither note is an HTML comment, which every card would carry in its DOM.
  // prettier-ignore
  return html`
    <ha-card
      class=${cardClasses + topClass + tintClass + weekendClass}
      style=${styleMap(customStyles)}
      tabindex=${hasTapAction && tapButton === nothing ? '0' : nothing}
      role=${isCardButton ? 'button' : nothing}
      aria-busy=${isLoading ? 'true' : 'false'}
      @keydown=${handlers.keyDown}
      @keyup=${handlers.keyUp}
      @click=${handlers.click}
      @pointerdown=${handlers.pointerDown}
      @pointermove=${handlers.pointerMove}
      @pointerup=${handlers.pointerUp}
      @pointercancel=${handlers.pointerCancel}
      @pointerleave=${handlers.pointerLeave}
      @lostpointercapture=${handlers.lostPointerCapture}
      @touchmove=${handlers.touchMove ?? nothing}
      @touchend=${handlers.touchEnd ?? nothing}
      @selectstart=${handlers.nativeDrag ?? nothing}
      @dragstart=${handlers.nativeDrag ?? nothing}
    >
      ${lead}
      ${
        // The refresh button turns while the card loads and shows how a refresh someone asked
        // for ended, so the corner says nothing beside it. Without the button the corner does
        // both (`refreshPhase`).
        toolbar.refresh ? nothing : renderCorner(refreshPhase, isLoading)
      }

      <div class=${headerClass}>
        ${above(toolbarBlock ?? titleBlock)}
      </div>

      <div class=${contentClass} tabindex=${scrollStop} ${fades}>${content}</div>
      ${notice}
    </ha-card>
  `;
}

/** A row of {@link renderFetchErrorNotice}: what could not be loaded, and what asks for it again. */
export interface FetchErrorRow {
  /**
   * What the row stands for, so it stays the same element while others come and go: a Retry whose
   * calendar recovers takes its focus with it rather than hand it to the next calendar's.
   */
  key: string;
  /** Display names of what failed. */
  names: string[];
  /** The calendars that failed. */
  ids?: ReadonlyArray<string>;
  /** Asks again; undefined for a row with nothing to press. */
  retry?: () => void;
}

/** A Retry, with the calendars it stands for. */
export interface RetryButton extends HTMLElement {
  calendarCardFailed?: ReadonlyArray<string>;
}

/**
 * The button that asks again for what failed.
 *
 * @param word - What it says
 * @param name - What it is called, that word among it
 * @param ids - The calendars that failed, by which it is found
 * @param busy - Whether a refresh someone asked for is under way, which a press does not start again
 * @param retry - Asks again
 * @returns The button
 */
function renderRetry(
  word: string,
  name: string,
  ids: ReadonlyArray<string>,
  busy: boolean,
  retry: () => void,
): TemplateResult {
  return html`<button
    type="button"
    class=${busy ? 'toolbar-button fetch-error-retry unavailable' : 'toolbar-button fetch-error-retry'}
    aria-label=${name}
    aria-disabled=${busy ? 'true' : nothing}
    .calendarCardFailed=${ids}
    @pointerdown=${Toolbar.stopCardGesture}
    @click=${(ev: Event) => {
      ev.stopPropagation();
      retry();
    }}
  >
    ${word}
  </button>`;
}

/**
 * What a lane says after its name where its calendar failed (backlog item 770): that it is
 * unavailable, and the button that asks again, "Unavailable · Retry". It takes the place of the
 * calendar's row in the notice at the card's foot, and is a status as that is.
 *
 * @param name - The lane's name
 * @param ids - Its calendars
 * @param language - Language code for translations
 * @param busy - Whether a refresh someone asked for is under way
 * @param said - Moves each time a refresh someone asked for ends in a failure
 * @param aloud - Whether it is a status, which one of a lane's headers is where it has several
 * @param retry - Asks again
 * @returns The note
 */
export function renderLaneFailure(
  name: string,
  ids: ReadonlyArray<string>,
  language: string,
  busy: boolean,
  said: number,
  aloud: boolean,
  retry: () => void,
): TemplateResult {
  const words = Localize.getTranslations(language);
  const spoken = `${name}, ${words.laneUnavailableSpoken}`;
  return html`<span class="lane-failed" lang=${language}
    ><span class="lane-failed-word" aria-hidden="true">${words.laneUnavailable}</span
    ><span class="lane-failed-dot" aria-hidden="true"> · </span>${
      aloud
        ? html`<span class="lane-failed-status" role="status"
            >${keyed(said, html`${spoken}`)}</span
          >`
        : nothing
    }${renderRetry(words.retry, `${spoken}, ${words.retry}`, ids, busy, retry)}</span
  >`;
}

/**
 * Render the rows naming the calendars that could not be loaded, each with a button that tries
 * again (backlog item 782).
 *
 * A label followed by the names rather than a sentence with a slot in it, so it reads
 * naturally in every language without the card needing an interpolation mechanism. The
 * label carries its own colon, because the punctuation differs by language, and is marked
 * on its own where the card's language runs against the dashboard, so the colon stays at
 * its end; the names are the calendars' own.
 *
 * The words are a status, the button beside them is not, so a screen reader is told what failed
 * and not what to press. They are drawn anew once a Retry ends in the same failure (`said`), or it
 * would be told nothing.
 *
 * @param rows What failed, a row each
 * @param language Language code for translations
 * @param hass Home Assistant instance, which says which way the dashboard runs
 * @param busy Whether a refresh someone asked for is under way, which a press does not start again
 * @param said Moves each time a refresh someone asked for ends in a failure
 * @returns Template result for the notice
 */
export function renderFetchErrorNotice(
  rows: ReadonlyArray<FetchErrorRow>,
  language: string,
  hass?: Types.Hass | null,
  busy = false,
  said = 0,
): TemplateResult {
  const translations = Localize.getTranslations(language);
  const label = TextDirection.inLanguageDirection(
    translations.loadFailed,
    TextDirection.languageMark(language, hass),
  );

  return html`${repeat(
    rows,
    (row) => row.key,
    ({ names, ids = [], retry }) => {
      const text = names.join(', ');
      return html`
        <div class="fetch-error">
          <ha-icon class="fetch-error-icon" icon="mdi:alert-circle-outline"></ha-icon>
          <span class="fetch-error-text" role="status">${keyed(said, html`${label} ${text}`)}</span>
          ${
            retry &&
            renderRetry(translations.retry, `${translations.retry}, ${text}`, ids, busy, retry)
          }
        </div>
      `;
    },
  )}`;
}

/**
 * Render what stands in place of the days while the calendar filter hides every calendar, or in the
 * Day Panel of a day whose events it hides: that it does, and a button that shows them all, as the
 * sidebar says it of its lists (backlog item 782).
 *
 * @param language Language code for translations
 * @param hass Home Assistant instance, which says which way the dashboard runs
 * @param showAll Shows every calendar again
 * @param text What the filter hides; every calendar unless it says less
 * @returns Template result for the card's content
 */
export function renderCalendarsHidden(
  language: string,
  hass: Types.Hass | null | undefined,
  showAll: () => void,
  text = Localize.getTranslations(language).calendarsHidden,
): TemplateResult {
  const translations = Localize.getTranslations(language);
  return html`
    <div class="calendars-hidden">
      <p>${TextDirection.inLanguageDirection(text, TextDirection.languageMark(language, hass))}</p>
      <button
        type="button"
        class="toolbar-button calendars-hidden-show"
        @pointerdown=${Toolbar.stopCardGesture}
        @click=${(ev: Event) => {
          ev.stopPropagation();
          showAll();
        }}
      >
        ${translations.showAll}
      </button>
    </div>
  `;
}

/**
 * Render the line naming the calendars a cold load still waits for (backlog item 837), in the
 * place of the notice naming calendars that failed, and built as that notice is: a label, with
 * its own colon and marked for direction on its own, then the names.
 *
 * The same element from the load's first draw to its last, so its animation runs once: hidden and
 * empty, as no part of the layout, until the animation, delayed by the wait a load may take
 * unremarked, starts and the card reveals it (`onStart`). Then quiet, in the secondary color and
 * without an icon, since nothing is wrong yet.
 *
 * @param shown The names and what marks the label, once revealed; null while hidden
 * @param onStart Told when the reveal's animation starts
 * @param left Milliseconds the reveal waits where the line is drawn after its load started, in
 *   place of the stylesheet's whole delay
 * @returns The line
 */
export function renderWaitingNotice(
  shown: { names: string[]; language: string; hass?: Types.Hass | null } | null,
  onStart: (event: AnimationEvent) => void,
  left?: number,
): TemplateResult {
  const label = shown
    ? TextDirection.inLanguageDirection(
        Localize.getTranslations(shown.language).stillLoading,
        TextDirection.languageMark(shown.language, shown.hass),
      )
    : '';

  // Empty while hidden, without even whitespace, so the live region has nothing to read until the
  // names arrive; Prettier would put the binding on a line of its own.
  // prettier-ignore
  return html`<div class=${shown ? 'calendar-waiting shown' : 'calendar-waiting'} style=${left === undefined ? nothing : `animation-delay: ${left}ms`} role="status" @animationstart=${onStart}>${
    shown ? html`<span class="calendar-waiting-text">${label} ${shown.names.join(', ')}</span>` : nothing
  }</div>`;
}

/**
 * What an opened day draws while its events load (backlog item 1058): the card's loading words where
 * its hours go, so no empty day is drawn and no hour moves as the events land.
 *
 * @param language - Language code for translations
 * @param hass - Home Assistant instance, which says which way the dashboard runs
 * @returns The words
 */
export function renderDayLoading(language: string, hass?: Types.Hass | null): TemplateResult {
  const mark = TextDirection.languageMark(language, hass);
  return html`<div class="loading day-loads" role="status">
    ${TextDirection.inLanguageDirection(Localize.getTranslations(language).loading, mark)}
  </div>`;
}

/**
 * Render card content based on state
 *
 * Every message is marked where the card's language runs against the dashboard
 * (`TextDirection.languageMark`): the loading message ends in punctuation in every card
 * language, which a line running the other way moves to its start, and two languages end the
 * error message so.
 *
 * Setup guidance, for a card holding no calendar and no to-do list yet, is no error: a plain
 * paragraph in the primary text color, which announces nothing.
 *
 * @param state Card state (loading, setup, error, or unsupported configuration)
 * @param language Language code for translations
 * @param hass Home Assistant instance, which says which way the dashboard runs
 * @returns Template result for card content
 */
export function renderCardContent(
  state: 'loading' | 'setup' | 'error' | 'futureConfig',
  language: string,
  hass?: Types.Hass | null,
): TemplateResult {
  const translations = Localize.getTranslations(language);
  const mark = TextDirection.languageMark(language, hass);

  if (state === 'loading') {
    return html`
      <div class="calendar-card">
        <div class="loading">${TextDirection.inLanguageDirection(translations.loading, mark)}</div>
      </div>
    `;
  }

  if (state === 'setup') {
    return html`
      <div class="calendar-card">
        <p class="setup">${TextDirection.inLanguageDirection(translations.setup, mark)}</p>
      </div>
    `;
  }

  return html`
    <div class="calendar-card">
      <div class="error">${TextDirection.inLanguageDirection(translations[state], mark)}</div>
    </div>
  `;
}

//-----------------------------------------------------------------------------
// SEPARATOR RENDERING HELPERS
//-----------------------------------------------------------------------------

/**
 * Create consistent separator styles for any type of horizontal separator. Properly calculates margins based on day_spacing to ensure vertical centering.
 *
 * Offsets are derived with {@link ViewConfig.scaleLength} rather than `parseFloat`, so a
 * `day_spacing` expressed in `em` positions the rules in `em` too. The day rule needs no
 * scaling at all: its margin is one `day_spacing` by definition, so the configured value
 * passes straight through.
 *
 * @param lineWidth - Border width for the separator
 * @param lineColor - Border color for the separator
 * @param config - Card configuration for spacing values
 * @param separatorType - Type of separator (day, week, or month)
 * @returns Style object for use with styleMap
 */
function createSeparatorStyle(
  lineWidth: string,
  lineColor: string,
  config: Types.Config,
  separatorType: 'day' | 'week' | 'month' = 'day',
): Record<string, string> {
  if (separatorType === 'day') {
    return {
      borderTopWidth: lineWidth,
      borderTopColor: ColorMix.floorColor(lineColor),
      borderTopStyle: 'solid',
      marginTop: '0px', // No additional margin needed on top (table already has margin)
      marginBottom: config.day_spacing, // Equal spacing below
    };
  }

  let multiplier = Constants.UI.SEPARATOR_SPACING.WEEK; // Default to week multiplier
  if (separatorType === 'month') {
    multiplier = Constants.UI.SEPARATOR_SPACING.MONTH;
  }

  const finalSpacing = ViewConfig.scaleLength(config.day_spacing, multiplier);

  return {
    borderTopWidth: lineWidth,
    borderTopColor: ColorMix.floorColor(lineColor),
    borderTopStyle: 'solid',
    marginTop: finalSpacing,
    marginBottom: finalSpacing,
  };
}

/**
 * Render a horizontal separator line with consistent styling
 *
 * @param lineWidth - Width of the separator line
 * @param lineColor - Color of the separator line
 * @param className - CSS class to apply (week-separator or month-separator)
 * @param config - Card configuration
 * @param isFirstWeek - Whether this is the first week in the view
 * @returns TemplateResult or nothing
 */
function renderHorizontalSeparator(
  lineWidth: string,
  lineColor: string,
  className: string,
  config: Types.Config,
  isFirstWeek: boolean = false,
  separatorType: 'day' | 'week' | 'month' = 'day',
  ink?: string,
): TemplateResult | typeof nothing {
  if (ViewConfig.isZeroLength(lineWidth) || isFirstWeek) {
    return nothing;
  }

  const separatorStyle = createSeparatorStyle(lineWidth, lineColor, config, separatorType);
  if (ink) separatorStyle.color = ink;

  return html`<div class="${className}" style=${styleMap(separatorStyle)}></div>`;
}

/** A month's rule without its name. */
const renderMonthSeparator = (config: Types.Config): TemplateResult | typeof nothing =>
  renderHorizontalSeparator(
    config.month_separator_width,
    config.month_separator_color,
    'month-separator',
    config,
    false,
    'month',
  );

/** What a rule says at its start: the names, in order, and the line after them, if one is drawn. */
interface RuleWords {
  readonly names: ReadonlyArray<TemplateResult>;
  /** Whether a week's dates are among them, which stand closer to its days than to those above. */
  readonly isWeek: boolean;
  readonly line: { readonly width: string; readonly color: string; readonly ink?: string } | null;
}

/** Names at the start of a rule, and the line after them. */
const renderRuleWords = ({ names, line }: RuleWords): TemplateResult =>
  html`${names.map((name, at) => (at > 0 ? html` ${name}` : name))}${
    line ? html`<div class="month-separator-line"></div>` : nothing
  }`;

/** The line's width and color, as its element and the week row's read them. */
const ruleLineStyle = ({ line }: RuleWords): Record<string, string> =>
  line
    ? {
        '--separator-border-width': line.width,
        '--separator-border-color': ColorMix.floorColor(line.color),
        ...(line.ink && { color: line.ink }),
      }
    : {};

/**
 * What a day opens said on a row of its own: the month's name, the week's dates or both, and the line
 * after them where one is drawn. The line starts where the words end, so it is an element rather than
 * the container's own border; the spacing around it is the plain rule's.
 *
 * @param kind - The rule whose spacing it keeps
 * @param words - What it says
 * @param config - Card configuration
 * @param first - Whether it heads the list, where it has no day above it to keep its distance from
 * @param laned - Whether the lanes' names stand above it then, from which it keeps a day's
 * @returns The row
 */
function renderNamedRule(
  kind: 'week' | 'month',
  words: RuleWords,
  config: Types.Config,
  first: boolean,
  laned: boolean,
): TemplateResult {
  const { marginTop, marginBottom } = createSeparatorStyle('', '', config, kind);

  return html`<div
    class="${kind}-separator month-separator-labeled"
    style=${styleMap({
      marginTop: first ? (laned ? config.day_spacing : '0px') : marginTop,
      marginBottom,
      ...ruleLineStyle(words),
    })}
  >
    ${renderRuleWords(words)}
  </div>`;
}

/**
 * What the first day of a month or a week is named with: "Dec 2026", or "Jan 4 – 10", in the card's
 * language and in its direction.
 *
 * Its size reaches it through the card's custom properties, as every font size does; its color is
 * written inline, as the rule's own is.
 *
 * Marked with the card's language, so a screen reader speaks it in that language on a dashboard
 * set to another. It is plain text, read where it stands, between the two days it divides.
 *
 * @param text - The words
 * @param color - Their color
 * @param language - Card language
 * @param hass - Home Assistant instance, whose language decides the dashboard's direction
 * @param isWeek - Whether they are a week's dates, which keep one line
 * @returns The words
 */
function renderRuleName(
  text: string,
  color: string,
  language: string,
  hass?: Types.Hass | null,
  isWeek = false,
): TemplateResult {
  const drawn = TextDirection.inLanguageDirection(text, TextDirection.languageMark(language, hass));
  const style = styleMap({ color: ColorMix.floorColor(color) });
  const name = isWeek ? 'month-separator-label week-dates' : 'month-separator-label';
  return html`<span class=${name} lang=${language} style=${style}>${drawn}</span>`;
}

/**
 * Render a full-width week separator line (when show_week_numbers is null)
 *
 * @param config - Card configuration
 * @param isFirstWeek - Whether this is the first week in the view
 * @returns TemplateResult or nothing
 */
function renderWeekSeparator(
  config: Types.Config,
  isFirstWeek: boolean = false,
): TemplateResult | typeof nothing {
  return renderHorizontalSeparator(
    config.week_separator_width,
    Leaves.weekSeparatorColor(config),
    'week-separator',
    config,
    isFirstWeek,
    'week',
    Leaves.weekSeparatorInk(config),
  );
}

/**
 * Render a week row with a week number pill and a separator line. Uses table structure to align perfectly with day tables.
 *
 * @param weekNumber - Week number to display
 * @param isMonthBoundary - Whether this is also a month boundary
 * @param config - Card configuration
 * @param isFirstWeek - Whether this is the first week in the view
 * @param words - What stands beside the number: the month's name or the week's dates, and the line
 *   after them; undefined for the line alone
 * @returns TemplateResult or nothing
 */
function renderWeekRow(
  weekNumber: number | null,
  isMonthBoundary: boolean,
  config: Types.Config,
  isFirstWeek: boolean = false,
  words?: RuleWords,
): TemplateResult | typeof nothing {
  if (weekNumber === null) {
    return nothing;
  }

  const multiplier = isMonthBoundary
    ? Constants.UI.SEPARATOR_SPACING.MONTH
    : Constants.UI.SEPARATOR_SPACING.WEEK;

  // The row carries half the separator spacing below it, and pulls up by whatever the
  // day table's own margin already contributed, so the rule lands centered on the gap.
  const [above, below] = words?.isWeek ? [0.25, 0.75] : [multiplier / 2 - 1, multiplier / 2];
  const rowStyle = {
    marginTop: isFirstWeek ? '0px' : ViewConfig.scaleLength(config.day_spacing, above),
    marginBottom: ViewConfig.scaleLength(config.day_spacing, below),
  };

  const lineStyle: Record<string, string> = {};

  if (words) {
    Object.assign(lineStyle, ruleLineStyle(words));
    lineStyle['--separator-display'] = words.line ? 'block' : 'none';
  } else if (isFirstWeek) {
    lineStyle['--separator-display'] = 'none';
  } else if (isMonthBoundary && !ViewConfig.isZeroLength(config.month_separator_width)) {
    lineStyle['--separator-border-width'] = config.month_separator_width;
    lineStyle['--separator-border-color'] = ColorMix.floorColor(config.month_separator_color);
    lineStyle['--separator-display'] = 'block';
  } else if (!ViewConfig.isZeroLength(config.week_separator_width)) {
    lineStyle['--separator-border-width'] = config.week_separator_width;
    lineStyle['--separator-border-color'] = ColorMix.floorColor(Leaves.weekSeparatorColor(config));
    const ink = Leaves.weekSeparatorInk(config);
    if (ink) lineStyle.color = ink;
    lineStyle['--separator-display'] = 'block';
  } else {
    lineStyle['--separator-display'] = 'none';
  }

  // A table cell lays out no flex row, so the words and their line get a row of their own, just
  // after the week number.
  const rule = words
    ? html`<div class="month-separator-labeled">${renderRuleWords(words)}</div>`
    : html`<div class="separator-line"></div>`;

  // The whitespace either side of the rule's binding is the whitespace the cell held around its
  // line before the binding existed, which the list DOM snapshots keep; folded onto one line, as
  // Prettier would have it, every week row's markup moves with the label off.
  // prettier-ignore
  return html`
    <table class="week-row-table" style=${styleMap(rowStyle)}>
      <tr>
        <td class="week-number-cell">
          <div class="week-number">${weekNumber}</div>
        </td>
        <td class="separator-cell" style=${styleMap(lineStyle)}>
          ${rule}
        </td>
      </tr>
    </table>
  `;
}

// CONTENT GENERATION FUNCTIONS
//-----------------------------------------------------------------------------

/**
 * Render a date column for the given date with appropriate styling
 *
 * @param date Date to display
 * @param config Card configuration
 * @param language - Language code for translations
 * @param isToday Whether the date is today
 * @param weatherForecasts Fetched forecasts, if any
 * @param hass Home Assistant instance, whose country decides which days are the weekend,
 *   or its language when no country is set
 * @returns Rendered date column
 */
function renderDateColumn(
  date: Date,
  config: Types.Config,
  language: string,
  isToday: boolean,
  weatherForecasts?: Types.WeatherForecasts,
  hass?: Types.Hass | null,
): TemplateResult {
  const weatherContent = Leaves.renderDateWeather(date, config, weatherForecasts);

  return Leaves.renderDateContent(date, config, language, isToday, weatherContent, hass);
}

/**
 * Render a single day with its events
 *
 * @param day - Day data containing events
 * @param config - Card configuration
 * @param language - Language code for translations
 * @param prevDay - Previous day data for determining separators
 * @param boundaryInfo - Information about week and month boundaries
 * @param eventsTappable - Whether each event is a tap target of its own
 * @param dayAdd - How to draw the day's add button, or undefined while a tap on a day adds
 *   nothing
 * @param summary - Agenda's Summary, whose day is one cell of snippets beside the date; undefined
 *   for a List, which has a row per event
 * @param summaryDate - How the Summary writes the day's date
 * @returns TemplateResult for the day
 */
export function renderDay(
  day: Types.EventsByDay,
  config: Types.Config,
  language: string,
  prevDay?: Types.EventsByDay,
  boundaryInfo?: { isNewWeek: boolean; isNewMonth: boolean },
  weatherForecasts?: Types.WeatherForecasts,
  hass?: Types.Hass | null,
  eventsTappable = false,
  dayAdd?: Activation.DayAddButtons,
  summary?: SummaryDays,
  summaryDate?: SummaryDate,
): TemplateResult {
  const { isToday, isTomorrow, isPast } = Leaves.classifyDay(day.timestamp);
  // Column view carries `weekend` on its day container, so list view does too — a card-mod
  // rule targeting weekends should not need to know which view is active. List view also
  // keeps it on `.date-column`, where it drives the built-in date-cell styling.
  const isWeekendDay = FormatUtils.isWeekendDate(new Date(day.timestamp), hass);

  const daySeparator = renderDaySeparator(config, prevDay, boundaryInfo);

  const dayLabelId =
    eventsTappable || dayAdd || summary ? Activation.dayLabelId(day.timestamp) : undefined;
  const eventGap = ViewConfig.hasEventGap(config);
  const repeatedCountdowns = Presentation.repeatedCountdowns(day.events, config, language);
  const leaves = todoLeaves(day.todos);
  const run = day._part;
  const first = run?.from ?? 0;
  const events = run ? day.events.slice(first, run.to) : day.events;
  // An event's row at its place among the day's rows, which a day of events alone numbers as
  // its events; a day holding to-dos too has the leaves place its events among them.
  const eventRow = (index: number, at = index, rows?: number, run?: EventRun) => {
    const row = renderEvent(
      day.events[index],
      day,
      at,
      config,
      language,
      isToday,
      weatherForecasts,
      hass,
      eventsTappable,
      dayLabelId,
      dayAdd,
      repeatedCountdowns.has(index),
      undefined,
      rows,
      run,
    );

    return eventGap && at > 0 ? html`${Leaves.renderEventGapRow()}${row}` : row;
  };
  // The date's cell where a day draws it apart from its first event's row.
  const dateCell = (rows: number) =>
    renderListDateCell(
      day,
      config,
      language,
      isToday,
      rows,
      summary ? undefined : weatherForecasts,
      hass,
      dayAdd,
      dayLabelId,
      summaryDate,
      leaves?.scaleAt(day.todos, { events: day.events }, first),
    );

  return html`
    ${daySeparator}
    <table
      class=${classMap({
        'day-table': true,
        today: isToday,
        tomorrow: isTomorrow,
        'future-day': !isToday,
        'past-day': isPast,
        weekend: isWeekendDay,
        'with-event-gap': eventGap,
        ...(summary && { 'summary-day': true }),
      })}
      aria-label=${run?.date === 'again' ? goesOnName(day, language) : nothing}
      .calendarCardDaySlot=${Activation.daySlot(day.timestamp)}
    >
      ${
        summary
          ? html`<tr>
              ${dateCell(1)}${renderSummaryCell(day, config, language, summary, rowKeys(), hass, eventsTappable)}
            </tr>`
          : leaves
            ? leaves.rows('list', day.todos, {
                events: day.events,
                showLabels: config.show_labels !== false,
                scrolls: Boolean(config.scroll_long_titles),
                scaled: TextScale.scalerFor(config),
                event: eventRow,
                date: dateCell,
                gap: eventGap,
                part: run,
              })
            : repeat(events, rowKeys(), (_event, at) => eventRow(first + at, at, events.length))
      }
    </table>
  `;
}

/**
 * The keys of a list day's rows, by their events, so a row keeps its focus as another comes in above
 * it. Two alike are told apart by which comes first. An empty day's is the same whatever it says, so
 * its date, in the row too, keeps its focus as a calendar fails or recovers.
 *
 * @returns The key of each row, asked in their order
 */
function rowKeys(): (event: Types.CalendarEventData) => string {
  const alike = new Map<string, number>();
  return (event) => {
    const key = `${event._entityId}-${event._isEmptyDay ? '' : event.summary}`;
    const nth = alike.get(key) ?? 0;
    alike.set(key, nth + 1);
    return `${key}-${nth}`;
  };
}

/** What a list day's date cell draws: its date, and what follows the date. */
interface ListDate {
  readonly date: TemplateResult;
  readonly after: unknown;
}

/**
 * A list day's date, as its date cell or a laned day's date column draws it: the day's date,
 * inside its add button while there is one, then its today indicator, and on today, where the day
 * holds it, the overdue entry after that (`TodoLeaves.dated`, backlog item 493).
 *
 * The date is the day's heading, on every card (backlog item 784). The day's events are described
 * by the date's id, which the heading carries, or the button in it, so what follows the date stands
 * outside both.
 *
 * @param day - The day
 * @param config - Card configuration
 * @param language - Language code for translations
 * @param isToday - Whether the day is today
 * @param weatherForecasts - Fetched forecasts, if any
 * @param hass - Home Assistant instance
 * @param dayAdd - How to draw the day's add button, or undefined for none
 * @param dayLabelId - The id the date carries
 * @param summaryDate - What a Summary's date says, or undefined elsewhere
 * @param scale - The scale the row that begins the day is drawn at
 * @returns Its date and what follows the date
 */
function listDate(
  day: Types.EventsByDay,
  config: Types.Config,
  language: string,
  isToday: boolean,
  weatherForecasts?: Types.WeatherForecasts,
  hass?: Types.Hass | null,
  dayAdd?: Activation.DayAddButtons,
  dayLabelId?: string,
  summaryDate?: SummaryDate,
  scale = 1,
): ListDate {
  const level = renderDateLevel(config, day.timestamp, scale);
  const under = (date: TemplateResult) => (level === nothing ? date : html`${level}${date}`);
  if (day._part?.date) {
    const as = day._part.date;
    const on = dateGoingOn(day, as, config, language, isToday, hass, dayAdd, dayLabelId);
    return { ...on, date: under(on.date) };
  }
  const indicator = summaryDate ? nothing : Leaves.renderTodayIndicator(config, isToday);
  // A Summary has it on the day's line instead (`renderSummaryCell`).
  const entry = (summaryDate ? undefined : todoLeaves(day.todos)?.dated(day.todos)) ?? nothing;
  const parts = renderDateColumn(
    new Date(day.timestamp),
    config,
    language,
    isToday,
    weatherForecasts,
    hass,
  );
  const date = renderDayAddButton(
    summaryDate
      ? renderSummaryDate(
          html`${parts}${Leaves.renderTodayIndicator(config, isToday, 'inline')}`,
          summaryDate,
        )
      : parts,
    day.timestamp,
    dayAdd,
    dayLabelId,
  );
  const { name, id, ids } = Leaves.dayTitle(
    new Date(day.timestamp),
    language,
    dayAdd !== undefined,
  );
  // The date alone, so a row is described by it and not by what follows it.
  const heading = html`<div
    class="day-heading"
    role="heading"
    aria-level="2"
    id=${id ?? nothing}
    aria-label=${name}
    aria-labelledby=${ids ?? nothing}
  >
    ${date}
  </div>`;
  // Where a card with lists leaves the today indicator's position unwritten, a box holds it with
  // the heading, so it sits by the date rather than the cell's middle (backlog item 493): the
  // to-do stylesheet measures its place within that box.
  const anchored = config._dayLine?.anchorToday && indicator !== nothing;
  const shown = anchored ? nothing : indicator;
  return {
    date: under(anchored ? html`<div class="day-anchor">${heading}${indicator}</div>` : heading),
    after: entry === nothing ? shown : html`${shown}${entry}`,
  };
}

/** Says in full that a day goes on. */
export const goesOnName = (day: { readonly timestamp: number }, language: string): string =>
  Localize.getTranslations(language).dayContinues.replace(
    '{day}',
    Paging.longDayName(new Date(day.timestamp), language),
  );

/**
 * A list day's date at the top of the column its rows go on in: weekday, number and month again, in
 * the secondary text color where the author set none, and a bent rule from the column's top into
 * the number. Today's number keeps today's ink, without its tile, and the forecast and the overdue
 * entry stand by the date itself alone.
 *
 * Where the day's own date is read before it, it is for the eye, and a press alone: out of the Tab
 * order and out of what is read, where the run's table says the day goes on. Where the page opens inside the day it is the day's date, a heading
 * saying that the day goes on.
 *
 * @param day - The day
 * @param as - Which of the two it is
 * @param config - Card configuration
 * @param language - Language code for translations
 * @param isToday - Whether the day is today
 * @param hass - Home Assistant instance
 * @param dayAdd - How to draw the day's button, or undefined for none
 * @param dayLabelId - The id the date carries
 * @returns Its date and what follows the date
 */
function dateGoingOn(
  day: Types.EventsByDay,
  as: NonNullable<Types.DayRun['date']>,
  config: Types.Config,
  language: string,
  isToday: boolean,
  hass?: Types.Hass | null,
  dayAdd?: Activation.DayAddButtons,
  dayLabelId?: string,
): ListDate {
  const moment = new Date(day.timestamp);
  const tile = isToday && Leaves.isTileIndicator(config);
  const { day: number } = Leaves.ownDateColors(
    config,
    FormatUtils.isWeekendDate(moment, hass),
    isToday,
    tile,
  );
  const plain = {
    ...config,
    today_indicator: false,
    ...(tile && number ? { today_day_color: number } : {}),
  };
  const paled = (['weekday', 'day', 'month'] as const).filter(
    (part) => config[`${part}_color`] === DEFAULT_CONFIG[`${part}_color`],
  );
  // Where the page opens inside the day its heading reads the date, unless a button does.
  const forTheEye = as === 'opens' && !dayAdd ? 'true' : nothing;
  const date = html`<div
    class="date-again"
    aria-hidden=${forTheEye}
    style=${styleMap(
      Object.fromEntries(
        paled.map((part) => [`--calendar-card-color-${part}`, 'var(--secondary-text-color)']),
      ),
    )}
  >
    <span class="again-rule" aria-hidden="true"></span>
    ${Leaves.renderDateContent(moment, plain, language, isToday, nothing, hass)}
  </div>`;
  if (as === 'again') {
    return {
      date: html`<div
        class=${dayAdd ? dayButtonClass(dayAdd) : 'day-again'}
        aria-hidden="true"
        .calendarCardDayAdd=${dayAdd ? day.timestamp : undefined}
      >
        ${date}
      </div>`,
      after: nothing,
    };
  }
  const said = goesOnName(day, language);
  // A button that names its day is the heading, so the date is said once.
  if (dayAdd && !dayAdd.label) {
    const button = { ...dayAdd, name: () => dayAdd.name?.(day.timestamp, said) ?? said };
    return {
      date: html`<div role="heading" aria-level="2">
        ${renderDayAddButton(date, day.timestamp, button, dayLabelId)}
      </div>`,
      after: nothing,
    };
  }
  return {
    date: html`<div
        class="label-name"
        role="heading"
        aria-level="2"
        lang=${language}
        id=${dayAdd ? nothing : (dayLabelId ?? nothing)}
      >
        ${said}
      </div>
      ${renderDayAddButton(date, day.timestamp, dayAdd, dayLabelId)}`,
    after: nothing,
  };
}

/**
 * A list day's date cell, where its first row is a to-do's (spec §4.2): the cell `renderEvent`
 * draws in the first event row, spanning every row of the day, its to-dos' included. The markup
 * is `renderEvent`'s own, whitespace and all, so a day reads the same whichever row comes first;
 * `tests/todo-projection.test.ts` holds the two to the same DOM.
 *
 * @param day - The day
 * @param config - Card configuration
 * @param language - Language code for translations
 * @param isToday - Whether the day is today
 * @param rows - The day's rows, to-dos included
 * @param weatherForecasts - Fetched forecasts, if any
 * @param hass - Home Assistant instance
 * @param dayAdd - How to draw the day's add button, or undefined for none
 * @param dayLabelId - The id the date carries
 * @returns The cell
 */
function renderListDateCell(
  day: Types.EventsByDay,
  config: Types.Config,
  language: string,
  isToday: boolean,
  rows: number,
  weatherForecasts?: Types.WeatherForecasts,
  hass?: Types.Hass | null,
  dayAdd?: Activation.DayAddButtons,
  dayLabelId?: string,
  summaryDate?: SummaryDate,
  scale?: number,
): TemplateResult {
  const dayDate = new Date(day.timestamp);
  const isWeekendDay = FormatUtils.isWeekendDate(dayDate, hass);
  const rowSpan = ViewConfig.hasEventGap(config) ? rows * 2 - 1 : rows;
  const date = listDate(
    day,
    config,
    language,
    isToday,
    weatherForecasts,
    hass,
    dayAdd,
    dayLabelId,
    summaryDate,
    scale,
  );
  // The same text as `renderEvent`'s date cell, which its whitespace is part of.
  // prettier-ignore
  return html`
            <td
              class="date-column ${isWeekendDay ? 'weekend' : ''}"
              rowspan="${rowSpan}"
              style="position: relative;"
            >
              ${date.date}
              ${date.after}
            </td>
          `;
}

/**
 * Whether a list row draws its forecast on a line of its own, under the time: where the card
 * says so (`weather.event.own_line`), and always in a lane, whose title has no room to share its
 * line with the forecast.
 *
 * @param config - Card configuration
 * @param lane - The lane the row is drawn in, if any
 * @returns True for a line of its own
 */
function ownWeatherLine(config: Types.Config, lane?: LaneRender.LaneOfEvent): boolean {
  return lane !== undefined || config.weather?.event?.own_line === true;
}

/**
 * The rule between a list day and the one before it, where neither a week nor a month rule is
 * drawn there instead.
 *
 * @param config - Card configuration
 * @param prevDay - The day before, or undefined for the first
 * @param boundaryInfo - Whether the day opens a week or a month
 * @param lanes - Whether the list draws lanes, which rule its days where the card does not
 *   (`ViewConfig.daySeparatorRule`)
 * @returns The rule, or nothing
 */
export function renderDaySeparator(
  config: Types.Config,
  prevDay?: Types.EventsByDay,
  boundaryInfo?: { isNewWeek: boolean; isNewMonth: boolean },
  lanes = false,
): TemplateResult | typeof nothing {
  const isMonthBoundary = boundaryInfo?.isNewMonth || false;
  const isWeekBoundary = boundaryInfo?.isNewWeek || false;
  const hasMonthSeparator =
    isMonthBoundary && !ViewConfig.isZeroLength(config.month_separator_width);
  const hasWeekSeparator =
    isWeekBoundary &&
    (config.show_week_numbers !== null || !ViewConfig.isZeroLength(config.week_separator_width));

  const rule = ViewConfig.daySeparatorRule(config, lanes);

  if (!prevDay || !rule || hasMonthSeparator || hasWeekSeparator) {
    return nothing;
  }

  const separatorStyle = createSeparatorStyle(rule.width, rule.color, config, 'day');
  return html`<div class="separator" style=${styleMap(separatorStyle)}></div>`;
}

//-----------------------------------------------------------------------------
// LANES
//-----------------------------------------------------------------------------

/** A list drawing lanes (`lanes`): the lanes, in order, and whether they scroll sideways. */
export interface ListLanes {
  readonly heads: ReadonlyArray<LaneRender.LaneHead>;
  /** Whether each lane keeps `min_lane_width` and the lanes scroll under the dates. */
  readonly scrolls: boolean;
}

/**
 * Where `date_vertical_alignment` puts a list day's date in its cell, as a flex column's
 * `justify-content`: a lane matrix is a grid, where `vertical-align` reaches nothing, so the cell
 * stays stretched across its row and its content moves inside it (see `.date-column`).
 *
 * @param config - Card configuration
 * @returns The value
 */
function laneDateJustify(config: Types.Config): string {
  switch (config.date_vertical_alignment) {
    case 'top':
      return 'flex-start';
    case 'bottom':
      return 'flex-end';
    default:
      return 'center';
  }
}

/**
 * One lane's events on one day, as list rows in a table of their own: the lane's part of the day.
 * Each row is drawn as a list row is, without a date, its first and last decided within the lane,
 * and described by the day's date and the lane's name.
 *
 * Empty for a lane with nothing on, which keeps its place in the day, and where a press adds an
 * event in the lane's calendar.
 *
 * @param events - The lane's events on the day
 * @param laneIndex - The lane's place among the lanes drawn
 * @param head - The lane
 * @param day - The day
 * @param config - Card configuration
 * @param language - Language code for translations
 * @param isToday - Whether the day is today
 * @param weatherForecasts - Fetched forecasts, if any
 * @param hass - Home Assistant instance
 * @param eventsTappable - Whether each event is a tap target of its own
 * @param dayLabelId - The id of the day's date, which describes each event
 * @param keys - The lanes drawn, by key
 * @param dayRow - The day's row it stands in, the second under what is drawn across the lanes
 * @returns The lane's cell
 */
function renderListLaneCell(
  events: ReadonlyArray<Types.CalendarEventData>,
  laneIndex: number,
  head: LaneRender.LaneHead,
  day: Types.EventsByDay,
  config: Types.Config,
  language: string,
  isToday: boolean,
  weatherForecasts?: Types.WeatherForecasts,
  hass?: Types.Hass | null,
  eventsTappable = false,
  dayLabelId?: string,
  keys: ReadonlyArray<string> = [],
  dayRow = 1,
): TemplateResult {
  const laneDay: Types.EventsByDay = { ...day, events: [...events] };
  const eventGap = ViewConfig.hasEventGap(config);
  const repeatedCountdowns = Presentation.repeatedCountdowns(laneDay.events, config, language);
  const lane = LaneRender.laneOfEvent(head, laneIndex);
  // The to-dos of the lists drawn in this lane, among its events (spec §5).
  const leaves = todoLeaves(day.todos);
  const todos = leaves?.inLane(day.todos, head.key, keys) ? leaves : undefined;
  const held = events.length > 0 || todos !== undefined;
  const row = (index: number, at = index, rows?: number, run?: EventRun) => {
    const drawn = renderEvent(
      laneDay.events[index],
      laneDay,
      at,
      config,
      language,
      isToday,
      weatherForecasts,
      hass,
      eventsTappable,
      dayLabelId,
      undefined,
      repeatedCountdowns.has(index),
      lane,
      rows,
      run,
    );
    return eventGap && at > 0 ? html`${Leaves.renderEventGapRow()}${drawn}` : drawn;
  };

  // Placed outright, in the day's row and the lane's column, so a notice laid across the lanes
  // over it cannot move it out of its place. Holding events, it is a group named by its lane's
  // header, which tells assistive technology whose they are when the events are no buttons to
  // describe.
  return html`<div
    class=${LaneRender.laneCellClass(head, events)}
    data-lane=${head.key}
    role=${held ? 'group' : nothing}
    aria-labelledby=${held ? lane.id : nothing}
    style=${styleMap({ gridArea: `${dayRow} / ${laneIndex + 2}` })}
    .calendarCardDaySlot=${Activation.daySlot(day.timestamp, head.key)}
  >
    ${
      !held
        ? nothing
        : html`<table class=${eventGap ? 'day-table with-event-gap' : 'day-table'}>
            ${
              todos
                ? todos.rows('list', day.todos, {
                    events,
                    showLabels: config.show_labels !== false,
                    scrolls: Boolean(config.scroll_long_titles),
                    scaled: TextScale.scalerFor(config),
                    event: row,
                    gap: eventGap,
                    lane: head.key,
                    lanes: keys,
                    laneLabel: lane.label,
                  })
                : repeat(laneDay.events, rowKeys(), (_event, index) => row(index))
            }
          </table>`
    }
  </div>`;
}

/**
 * What belongs to no lane on a day, drawn across every lane: its "No events" notice, as the list
 * draws it. On a day with nothing in any lane it lies over the empty lanes and lets a press through
 * to the lane under it; beside lanes holding events it takes a row of its own under them. Events and
 * to-dos of a profile without a lane take a row over the lanes (backlog item 970).
 *
 * @param events - What belongs to no lane
 * @param over - Whether every lane is empty that day
 * @param day - The day
 * @param config - Card configuration
 * @param language - Language code for translations
 * @param isToday - Whether the day is today
 * @param weatherForecasts - Fetched forecasts, if any
 * @param hass - Home Assistant instance
 * @param eventsTappable - Whether each event is a tap target of its own
 * @param dayLabelId - The id of the day's date
 * @param shared - The lanes drawn, by key, where the day holds something without one
 * @returns The cell, or nothing
 */
function renderListLaneAcross(
  events: ReadonlyArray<Types.CalendarEventData>,
  over: boolean,
  day: Types.EventsByDay,
  config: Types.Config,
  language: string,
  isToday: boolean,
  weatherForecasts?: Types.WeatherForecasts,
  hass?: Types.Hass | null,
  eventsTappable = false,
  dayLabelId?: string,
  shared?: ReadonlyArray<string>,
): TemplateResult | typeof nothing {
  if (events.length === 0 && !shared) return nothing;
  const leaves = todoLeaves(day.todos);
  const acrossDay: Types.EventsByDay = { ...day, events: [...events] };
  const row = (index: number, at = index, rows?: number, run?: EventRun) =>
    renderEvent(
      acrossDay.events[index],
      acrossDay,
      at,
      config,
      language,
      isToday,
      weatherForecasts,
      hass,
      eventsTappable,
      dayLabelId,
      undefined,
      false,
      { id: '', name: '' },
      rows,
      run,
    );

  if (shared) {
    const gap = ViewConfig.hasEventGap(config);
    const spaced = (index: number, at = index, rows?: number, run?: EventRun) =>
      gap && at > 0
        ? html`${Leaves.renderEventGapRow()}${row(index, at, rows, run)}`
        : row(index, at, rows, run);
    return html`<div class="lane-cell lane-across lane-shared">
      <table class=${gap ? 'day-table with-event-gap' : 'day-table'}>
        ${
          leaves?.inLane(day.todos, '', shared)
            ? leaves.rows('list', day.todos, {
                events,
                showLabels: config.show_labels !== false,
                scrolls: Boolean(config.scroll_long_titles),
                scaled: TextScale.scalerFor(config),
                event: spaced,
                gap,
                lane: '',
                lanes: shared,
              })
            : events.map((_event, index) => spaced(index))
        }
      </table>
    </div>`;
  }

  return html`<div class=${over ? 'lane-cell lane-across lane-over' : 'lane-cell lane-across'}>
    <table class="day-table">
      ${
        // On a card with lists, keyed as the leaves key them, so a row is kept as the day's to-dos
        // come and go; a card without lists keeps its rows by their place, as it did.
        config.todo_lists?.length
          ? repeat(acrossDay.events, rowKeys(), (_event, index) => row(index))
          : acrossDay.events.map((_event, index) => row(index))
      }
    </table>
  </div>`;
}

/**
 * One day of a list drawing lanes: its date, then a cell for each lane, in a row of the lane
 * matrix (`renderGroupedEvents`), with the rule above it a plain list day has.
 *
 * The row carries the classes a list's day table carries, and is the day a press on its date adds
 * on; each lane's cell is that lane's part of the day.
 *
 * @param day - Day data containing events
 * @param heads - The lanes drawn, in order
 * @param config - Card configuration
 * @param language - Language code for translations
 * @param prevDay - Previous day, for the rule above
 * @param boundaryInfo - Whether the day opens a week or a month
 * @param weatherForecasts - Fetched forecasts, if any
 * @param hass - Home Assistant instance
 * @param eventsTappable - Whether each event is a tap target of its own
 * @param dayAdd - How to draw the day's add button, or undefined for none
 * @returns The day's row
 */
function renderLaneDay(
  day: Types.EventsByDay,
  heads: ReadonlyArray<LaneRender.LaneHead>,
  config: Types.Config,
  language: string,
  prevDay?: Types.EventsByDay,
  boundaryInfo?: { isNewWeek: boolean; isNewMonth: boolean },
  weatherForecasts?: Types.WeatherForecasts,
  hass?: Types.Hass | null,
  eventsTappable = false,
  dayAdd?: Activation.DayAddButtons,
): TemplateResult {
  const { isToday, isTomorrow, isPast } = Leaves.classifyDay(day.timestamp);
  const dayDate = new Date(day.timestamp);
  const isWeekendDay = FormatUtils.isWeekendDate(dayDate, hass);
  const dayLabelId = eventsTappable || dayAdd ? Activation.dayLabelId(day.timestamp) : undefined;
  const { lanes, rest } = LaneRender.eventsByLane(day.events, heads, config);
  const keys = heads.map((head) => head.key);
  const shared = LaneRender.holdsShared(day, rest, keys);
  // The date stands level with the topmost row: of what the lanes share, which is drawn above them,
  // or else of the first lane with anything on the day.
  const own = todoLeaves(day.todos);
  const inLanes = lanes.map((events, at) => ({ events, lane: keys[at] }));
  const across = { events: rest, lane: '' };
  const begins = (shared ? [across, ...inLanes] : [...inLanes, across])
    .map(
      ({ events, lane }) =>
        own?.scaleAt(day.todos, { events, lane, lanes: keys }, 0) ??
        (events.length > 0 ? TextScale.textScaleOf(events[0], config) : undefined),
    )
    .find((scale) => scale !== undefined);
  const date = listDate(
    day,
    config,
    language,
    isToday,
    weatherForecasts,
    hass,
    dayAdd,
    dayLabelId,
    undefined,
    begins,
  );
  const over = lanes.every((events) => events.length === 0);

  // The date's parts keep the lines their bindings always had: joined onto one, as Prettier would
  // have them now each is short, the text between them changes on a card without lists.
  // prettier-ignore
  return html`
    ${renderDaySeparator(config, prevDay, boundaryInfo, true)}
    <div
      class=${classMap({
        'lane-day': true,
        today: isToday,
        tomorrow: isTomorrow,
        'future-day': !isToday,
        'past-day': isPast,
        weekend: isWeekendDay,
      })}
      .calendarCardDaySlot=${Activation.daySlot(day.timestamp)}
    >
      <div
        class=${isWeekendDay ? 'date-column weekend' : 'date-column'}
      >
        ${date.date}
        ${date.after}
      </div>
      ${heads.map((head, index) =>
        renderListLaneCell(
          lanes[index],
          index,
          head,
          day,
          config,
          language,
          isToday,
          weatherForecasts,
          hass,
          eventsTappable,
          dayLabelId,
          keys,
          shared ? 2 : 1,
        ),
      )}
      ${renderListLaneAcross(
        rest,
        over,
        day,
        config,
        language,
        isToday,
        weatherForecasts,
        hass,
        eventsTappable,
        dayLabelId,
        shared ? keys : undefined,
      )}
    </div>
  `;
}

/**
 * A list drawing lanes: a grid of a date column and a column per lane, under a row naming each
 * lane, holding the days and the rules between them as the plain list draws them.
 *
 * Side by side the lanes share the card's width. Where they scroll, each keeps `min_lane_width`,
 * and the card scrolls them sideways while the dates, and the row naming the lanes, stay where
 * they are (`lanes-scroll` on the card).
 *
 * @param body - The days and the rules between them
 * @param lanes - The lanes, and whether they scroll
 * @param config - Card configuration
 * @returns The matrix
 */
/** Whether a length is written so that arithmetic on it stays valid: not blank, no `var()`. */
const safeLength = (value: unknown): boolean =>
  String(value).trim() !== '' && !/var\(/i.test(String(value));

function renderLaneMatrix(
  body: TemplateResult,
  lanes: ListLanes,
  config: Types.Config,
): TemplateResult {
  // Where to-dos stand on the days, the track takes the room the to-do stylesheet sets as it is,
  // whatever length the lane rule is written in. A size or a width that is blank or reads a custom
  // property has no length the room's arithmetic can rely on, and would drop the tracks with it, so
  // the fit's pixels stand there.
  const narrowest = !lanes.scrolls
    ? '0'
    : config._todoDays &&
        safeLength(config.event_font_size) &&
        safeLength(config.lane_separator_width)
      ? `calc(${config.min_lane_width}px + var(--calendar-card-lane-start-room, 0px))`
      : `${config.min_lane_width + ViewConfig.laneStartRoomPx(config, 'list')}px`;

  return html`<div
    class=${lanes.scrolls ? 'lane-matrix lane-matrix-scrolls' : 'lane-matrix'}
    style=${styleMap({
      gridTemplateColumns: `max-content repeat(${lanes.heads.length}, minmax(${narrowest}, 1fr))`,
      '--calendar-card-lane-gap': `${Constants.UI.LANE_GAP}px`,
      '--calendar-card-lane-date-justify': laneDateJustify(config),
      ...LaneRender.laneRuleProperties(config),
    })}
  >
    ${LaneRender.renderLaneRules(lanes.heads.length, config, (index) => ({
      gridColumn: String(index + 2),
    }))}
    <div class="lane-heads">
      <div class="lane-corner"></div>
      ${lanes.heads.map((head, index) => LaneRender.renderLaneHeader(head, index))}
    </div>
    ${body}
  </div>`;
}

/**
 * The first week's number in a list drawing lanes, which stands in the row naming the lanes, over
 * the dates and level with the names (backlog item 554). The plain list gives it a row of its own
 * above the first day, which under the lanes' names left a blank band as tall as the number
 * between them and that day.
 *
 * Drawn where the first day's rule would be, the matrix's first child after the row naming the
 * lanes, and placed in that row by the stylesheet (`.lane-week-number`). It is no part of that
 * row, so where the row stays at the top of a scrolling area, the number scrolls away with the
 * first days rather than stay there for later weeks.
 *
 * @param weekNumber - The first week's number
 * @returns The number
 */
function renderLaneWeekNumber(weekNumber: number): TemplateResult {
  return html`<div class="lane-week-number"><div class="week-number">${weekNumber}</div></div>`;
}

/**
 * Whether a heading names the month a day falls in.
 *
 * @param heading - A day in the month the heading names, or undefined for no heading
 * @param timestamp - The day, in epoch milliseconds
 * @returns True for the same month of the same year
 */
function namesMonthOf(heading: Date | undefined, timestamp: number): boolean {
  if (!heading) return false;
  const day = new Date(timestamp);
  return Zone.year(day) === Zone.year(heading) && Zone.month(day) === Zone.month(heading);
}

/** What stands above a list day, and what the rule between it and the day before reads. */
export interface ListDayLead {
  readonly separator: TemplateResult | typeof nothing;
  /** The day before, or undefined where no rule parts the two. */
  readonly prevDay: Types.EventsByDay | undefined;
  readonly boundaryInfo: { readonly isNewWeek: boolean; readonly isNewMonth: boolean };
  /** Whether what stands above is a rule, which keeps the days' distance itself. */
  readonly rules: boolean;
  /** Which words stand there: the month's name, the week's dates and its number. */
  readonly names: { readonly month: boolean; readonly week: boolean; readonly number: boolean };
}

/**
 * The day before one, as {@link listDayLead} is to compare the two in a Summary and where the days
 * scroll on: by its number alone the same month of another year would be no other.
 *
 * @param before - The day before
 * @param day - The day
 * @returns The day before, in a month of its own where a year begins between them
 */
export function acrossYears(before: Types.EventsByDay, day: Types.EventsByDay): Types.EventsByDay {
  const yearOf = ({ timestamp }: Types.EventsByDay) => Zone.year(new Date(timestamp));
  return yearOf(before) === yearOf(day) ? before : { ...before, monthNumber: NaN };
}

/**
 * The month rule, the week rule or the week's number above a list day.
 *
 * @param days - The days drawn, in order
 * @param index - The day
 * @param config - Card configuration
 * @param language - Language code for translations
 * @param hass - Home Assistant instance
 * @param headingMonth - A day in the month the toolbar's heading names right above the list, or
 *   undefined while no heading is drawn there
 * @param laned - Whether the list draws lanes
 * @param top - Whether the day stands at the top of a column after the first, where nothing is left
 *   to part it from: the week's number and the month's name stay, the rules go
 * @returns What stands there
 */
export function listDayLead(
  days: Types.EventsByDay[],
  index: number,
  config: Types.Config,
  language: string,
  hass?: Types.Hass | null,
  headingMonth?: Date,
  laned = false,
  top = false,
): ListDayLead {
  const day = days[index];
  const prevDay = index > 0 ? days[index - 1] : undefined;
  const weekNumber = day.weekNumber ?? null;
  // By its number alone the same week of another year would be no other, and have no dates.
  const isNewWeek =
    !prevDay ||
    day.weekNumber !== prevDay.weekNumber ||
    (ViewConfig.namesWeeks(config, 'list') &&
      Math.abs(getCalendarDayDiff(new Date(prevDay.timestamp), new Date(day.timestamp))) > 6);
  const isNewMonth = prevDay && day.monthNumber !== prevDay.monthNumber;
  const isFirstWeek = index === 0;
  const boundaryInfo = { isNewWeek, isNewMonth: Boolean(isNewMonth) };

  let separator: TemplateResult | typeof nothing = nothing;
  let rules = false;

  // The first day has no name above it: its month is the current one, or the toolbar's heading or the
  // dates say which. Only where none of that is so, as from a start date in March, it stands there too.
  const names: TemplateResult[] = [];
  const opens = isFirstWeek || top;
  const isQuiet = ViewConfig.hasQuietMonths(config);
  const namesMonth =
    config.month_separator_label === true &&
    (isNewMonth ||
      (isFirstWeek &&
        (headingMonth || !config.show_month) &&
        !namesMonthOf(headingMonth ?? new Date(), day.timestamp)));
  const dates = isNewWeek && ViewConfig.namesWeeks(config, 'list');
  const color =
    config.month_separator_label_color || ViewConfig.MONTH_MARK.month_separator_label_color;
  if (namesMonth) {
    const text = Paging.monthRuleLabel(new Date(day.timestamp), language);
    names.push(renderRuleName(text, color, language, hass));
  }
  if (dates) {
    const text = weekDates(day, prevDay, config, language, hass, namesMonth);
    names.push(renderRuleName(text, color, language, hass, true));
  }
  // Under lanes the first week's number stands in the row naming them, so the first week takes the
  // path it takes where that number is off, and the number is drawn where its rule would be
  // (renderLaneWeekNumber).
  const numbered =
    isNewWeek &&
    weekNumber !== null &&
    config.show_week_numbers !== null &&
    !(isFirstWeek && (!config.show_current_week_number || laned));

  if (names.length > 0) {
    // One line after them all: the month's where one begins and has one, else the week's, else the
    // one between any two days. The card's own beside a month's name gives way to a week's.
    const { month_separator_width: monthWidth, week_separator_width: weekWidth } = config;
    let line: RuleWords['line'] = null;
    const isWeekLine = (dates || (isNewWeek && !opens)) && !ViewConfig.isZeroLength(weekWidth);
    const isMonthLine =
      (namesMonth || isNewMonth) &&
      !ViewConfig.isZeroLength(monthWidth) &&
      !(isQuiet && isWeekLine);
    if (isMonthLine) {
      line = { width: monthWidth, color: config.month_separator_color };
    } else if (isWeekLine) {
      const [color, ink] = [Leaves.weekSeparatorColor(config), Leaves.weekSeparatorInk(config)];
      line = { width: weekWidth, color, ink };
    } else if (!opens) {
      line = ViewConfig.daySeparatorRule(config, laned) ?? null;
    }
    const words = { names, isWeek: dates, line };
    separator = numbered
      ? renderWeekRow(weekNumber, Boolean(isNewMonth), config, opens, words)
      : renderNamedRule(namesMonth ? 'month' : 'week', words, config, opens, laned);
    rules = !opens && !numbered;
  } else if (top) {
    if (numbered) separator = renderWeekRow(weekNumber, false, config, true);
  } else if (
    isNewMonth &&
    !ViewConfig.isZeroLength(config.month_separator_width) &&
    (!isNewWeek || config.show_week_numbers === null)
  ) {
    separator = renderMonthSeparator(config);
    rules = true;
  } else if (numbered) {
    separator = renderWeekRow(weekNumber, Boolean(isNewMonth), config, isFirstWeek);
  } else if (isNewWeek) {
    separator = renderWeekSeparator(config, isFirstWeek);
    rules = separator !== nothing;
  }
  if (
    isFirstWeek &&
    laned &&
    config.show_week_numbers !== null &&
    config.show_current_week_number &&
    weekNumber !== null
  ) {
    separator = html`${renderLaneWeekNumber(weekNumber)}${separator}`;
  }
  // A name's row parts the two by itself.
  return {
    separator,
    prevDay: top || names.length > 0 ? undefined : prevDay,
    boundaryInfo,
    rules,
    names: { month: namesMonth, week: dates, number: numbered },
  };
}

/**
 * Render grouped events with week and month separators. Uses a precedence system for different separator types.
 *
 * @param eventsTappable - Whether each event is a tap target of its own
 * @param dayAdd - How to draw each day's add button, or undefined while a tap on a day adds
 *   nothing
 * @param headingMonth - A day in the month the toolbar's heading names right above the list, or
 *   undefined while no heading is drawn there
 * @param lanes - The lanes the list draws a column for each of (`lanes`), or undefined for the
 *   plain list
 */
export function renderGroupedEvents(
  days: Types.EventsByDay[],
  config: Types.Config,
  language: string,
  weatherForecasts?: Types.WeatherForecasts,
  hass?: Types.Hass | null,
  eventsTappable = false,
  dayAdd?: Activation.DayAddButtons,
  headingMonth?: Date,
  lanes?: ListLanes,
  summary?: SummaryDays,
): TemplateResult {
  const laneHeads = lanes && lanes.heads.length > 0 ? lanes.heads : undefined;
  const dates = summary && summaryDates(days, config, language, headingMonth);
  const body = html`
    ${days.map((day, index) => {
      // A Summary's page may go from one January to the next, which List leaves unsaid.
      const pair = summary && index > 0 ? [acrossYears(days[index - 1], day), day] : undefined;
      const { separator, prevDay, boundaryInfo } = listDayLead(
        pair ?? days,
        pair ? 1 : index,
        config,
        language,
        hass,
        headingMonth,
        laneHeads !== undefined,
      );

      return html`
        ${separator}
        ${
          laneHeads
            ? renderLaneDay(
                day,
                laneHeads,
                config,
                language,
                prevDay,
                boundaryInfo,
                weatherForecasts,
                hass,
                eventsTappable,
                dayAdd,
              )
            : renderDay(
                day,
                config,
                language,
                prevDay,
                boundaryInfo,
                weatherForecasts,
                hass,
                eventsTappable,
                dayAdd,
                summary,
                dates?.[index],
              )
        }
      `;
    })}
  `;

  return lanes && laneHeads ? renderLaneMatrix(body, lanes, config) : body;
}

/**
 * A list event's content, inside the button that makes the event a tap target when it is one.
 *
 * Not the cell itself: in a table exposed as one, ARIA in HTML keeps a `<td>` a cell, and a
 * cell given `role="button"` stops being the row's cell. So the button is an element of its
 * own, drawn only while events are tap targets, which leaves the default markup exactly as it
 * was. The cell carries `event-tappable` meanwhile, which is what lets the button answer for
 * the whole cell; see `.event-button` in `styles.ts`.
 *
 * @param content - The event's rendered content
 * @param tap - The event's tap target, or undefined when it is not one
 * @param dayLabelId - The id of the day's date cell, which describes the button
 * @returns The content, wrapped in the button when the event is a tap target
 */
function renderEventButton(
  content: TemplateResult,
  tap: Activation.EventTapTarget | undefined,
  dayLabelId: string | undefined,
): TemplateResult {
  if (!tap) return content;
  return html`<div
    class="event-button event-interactive"
    role="button"
    tabindex="0"
    aria-describedby=${dayLabelId ?? nothing}
    .calendarCardEventTap=${tap}
  >
    ${content}
  </div>`;
}

/** The class a day's button takes: bounded by itself where the rest of its day adds an event. */
const dayButtonClass = (dayAdd: Activation.DayAddButtons): string =>
  dayAdd.apart ? 'day-opens-apart' : 'day-add-button';

/**
 * A list day's date, inside the button that runs `day_tap_action` on the day while a tap on a
 * day runs something.
 *
 * Not the cell, for the reason `renderEventButton` gives. Where the button adds an event, it is
 * named by Home Assistant's own "Add event" and described by the date; where it runs another
 * action, the date names it. The date carries the day's id while the button is drawn: an id on
 * the cell would describe each of the day's events by the button's name instead of by its date.
 * Drawn only while day taps are on, which leaves the default markup exactly as it was.
 *
 * @param content - The day's rendered date
 * @param timestamp - The day's local midnight
 * @param dayAdd - How to draw the button, or undefined for none
 * @param dayLabelId - The id the date carries
 * @returns The date, wrapped in the button while there is one
 */
function renderDayAddButton(
  content: TemplateResult,
  timestamp: number,
  dayAdd: Activation.DayAddButtons | undefined,
  dayLabelId: string | undefined,
): TemplateResult {
  if (!dayAdd) return content;
  return html`<div
    class=${dayButtonClass(dayAdd)}
    role="button"
    tabindex="0"
    aria-label=${Activation.dayButtonName(dayAdd, timestamp) ?? nothing}
    aria-describedby=${dayAdd.label ? (dayLabelId ?? nothing) : nothing}
    .calendarCardDayAdd=${timestamp}
  >
    <div class="day-add-date" id=${dayLabelId ?? nothing}>${content}</div>
  </div>`;
}

/**
 * Render a single event
 *
 * @param event - Event data to render
 * @param day - Day that contains this event
 * @param index - Event index within the day
 * @param config - Card configuration
 * @param language - Language code for translations
 * @param eventsTappable - Whether the event is a tap target of its own
 * @param dayLabelId - The id the day's date carries while events are tap targets or the day
 *   is a button, by which each event and the button name the day
 * @param dayAdd - How to draw the day's add button, or undefined for none
 * @param countdownRepeated - Whether the countdown repeats the one above it and is left out
 * @param lane - Where the row is drawn in a lane's column (`lanes`), that lane: the row then
 *   draws no date of its own, its button is described by the day's date and the lane's name, and
 *   it leaves out the label the lane's header already shows
 * @param rows - The day's rows, its to-dos' included where it holds any
 * @param run - Where it starts or ends a run of events inside a day holding to-dos
 * @returns TemplateResult for the event
 */
function renderEvent(
  event: Types.CalendarEventData,
  day: Types.EventsByDay,
  index: number,
  config: Types.Config,
  language: string,
  isToday: boolean,
  weatherForecasts?: Types.WeatherForecasts,
  hass?: Types.Hass | null,
  eventsTappable = false,
  dayLabelId?: string,
  dayAdd?: Activation.DayAddButtons,
  countdownRepeated = false,
  lane?: LaneRender.LaneOfEvent,
  rows = day.events.length,
  run?: EventRun,
): TemplateResult {
  const built = Presentation.buildEventPresentation(event, config, language, hass);
  const presented = lane
    ? Presentation.withoutLaneLabel(
        built,
        lane.label,
        event._matchedConfig?.label_type,
        lane.avatarProfile,
        event._matchedConfig?._ownerId,
        event,
      )
    : built;
  const presentation = countdownRepeated ? Presentation.withoutCountdown(presented) : presented;
  const tap = Activation.eventTapTarget(event, presentation.entityAccentColor, eventsTappable);
  const drawsDate = lane === undefined;
  // The header names the lane for an event whose own name does not say it already.
  const describedBy =
    drawsDate || Presentation.ownedBy(presentation, lane.name)
      ? dayLabelId
      : [dayLabelId, lane.id].filter(Boolean).join(' ');

  const dayDate = new Date(day.timestamp);
  const isWeekendDay = FormatUtils.isWeekendDate(dayDate, hass);

  const isFirst = index === 0;
  const isLast = index === rows - 1;
  const isMiddle = !isFirst && !isLast;
  // The day's date cell spans the gap rows between its events as well as the events.
  const rowSpan = ViewConfig.hasEventGap(config) ? rows * 2 - 1 : rows;

  const eventClasses = {
    event: true,
    'event-first': isFirst,
    'event-middle': isMiddle,
    'event-last': isLast,
    'event-run-start': run?.start === true,
    'event-run-end': run?.end === true,
    'past-event': presentation.isPastEvent,
    'event-tappable': tap !== undefined,
    'event-now': presentation.isNow,
    'search-ring': event._searchRing === true,
    [TextScale.TEXT_SCALED_CLASS]: presentation.textScaled,
  };

  const date =
    index === 0 && drawsDate
      ? listDate(
          day,
          config,
          language,
          isToday,
          weatherForecasts,
          hass,
          dayAdd,
          dayLabelId,
          undefined,
          TextScale.textScaleOf(event, config),
        )
      : undefined;

  // Prettier 3.9 would put each multi-line `${…}` below on lines of its own, which breaks
  // the source-shape guard on the `: ''` idiom here ("preserves no-output idioms at
  // extraction seams" in tests/list-dom.test.ts).
  // prettier-ignore
  return html`
    <tr>
      ${index === 0 && drawsDate
        ? html`
            <td
              class="date-column ${isWeekendDay ? 'weekend' : ''}"
              rowspan="${rowSpan}"
              style="position: relative;"
            >
              ${date!.date}
              ${date!.after}
            </td>
          `
        : ''}
      <td
        class=${classMap(eventClasses)}
        .calendarCardEvent=${event._isEmptyDay ? undefined : event}
        .calendarCardDaySlot=${event._isEmptyDay ? undefined : Activation.COVERED}
        style="--calendar-card-event-accent-bar-color: ${presentation.entityAccentColor}; background-color: ${presentation.entityAccentBackgroundColor};${Helpers.styleDeclarations(
          { ...presentation.accentTextProperties, ...presentation.textScaleProperties },
        )}"
      >
        ${Leaves.renderAccentBar()}
        ${renderEventButton(
          Leaves.renderEventContent(event, config, presentation.contentParts, {
            weatherForecasts,
            hass,
            // `weather.event.own_line`: the forecast under the time, as Columns and Grid draw it,
            // which needs Home Assistant for the condition's words. Off, the row is the markup
            // List always drew. A lane is too narrow to share its title's line with a forecast,
            // so there it always has a line of its own.
            ...(ownWeatherLine(config, lane) ? { weatherPlacement: 'row' as const } : {}),
            ...(lane
              ? {
                  progressPlacement: 'row' as const,
                  countdownPlacement: 'text' as const,
                  keepCountdownTogether: true,
                }
              : {}),
            links: Presentation.rowLinksOn(config),
            timePosition: Helpers.resolveTimePosition(config.time_position),
          }),
          tap,
          describedBy,
        )}
      </td>
    </tr>
  `;
}
