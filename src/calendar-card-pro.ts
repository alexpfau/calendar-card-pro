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
  render as litRender,
  nothing,
} from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { keyed } from 'lit/directives/keyed.js';
import { styleMap } from 'lit/directives/style-map.js';

import * as Config from './config/config';
import * as Constants from './config/constants';
import * as DayLine from './config/day-line';
import * as Migrate from './config/migrate';
import * as OverlayConfig from './config/overlay';
import * as Profiles from './config/profiles';
import * as TodoConfig from './config/todo-config';
import * as Types from './config/types';
import * as ViewConfig from './config/view';
import * as Actions from './interaction/actions';
import * as AddEvent from './interaction/add-event';
import * as Back from './interaction/back';
import * as CalendarChanges from './interaction/calendar-changes';
import * as Writes from './interaction/calendar-writes';
import * as DayActions from './interaction/day-actions';
import * as EventActions from './interaction/event-actions';
import * as EventDetails from './interaction/event-details';
import type * as Times from './interaction/event-times';
import * as Feedback from './interaction/feedback';
import * as GridDraft from './interaction/grid-draft';
import * as GridMove from './interaction/grid-move';
import type * as PopoverModel from './interaction/popover-model';
import { RippleRelease } from './interaction/ripple-release';
import * as ScrollEdge from './interaction/scroll-edge';
import { type SearchHost, SearchSession } from './interaction/search-session';
import * as Activation from './rendering/activation';
import { drawAvatar, profileAvatar } from './rendering/avatar';
import { avatarPerson } from './rendering/avatar-shape';
import * as CardSize from './rendering/card-size';
import * as ChipStrip from './rendering/chip-strip';
import { openDateFieldPicker } from './rendering/date-field';
import * as DatePicker from './rendering/date-picker';
import * as DayPanel from './rendering/day-panel';
import type * as Editor from './rendering/editor/index';
import * as EventPopover from './rendering/event-popover';
import * as GridRender from './rendering/grid';
import {
  hasIdentityStyles,
  mayDrawAvatar,
  needsIdentityStyles,
  syncIdentityStyles,
} from './rendering/identity-styles';
import * as LaneRender from './rendering/lanes';
import { isCssWideKeyword, isTileIndicator } from './rendering/leaves';
import * as Legend from './rendering/legend';
import * as Menu from './rendering/menu';
import * as MonthRender from './rendering/month';
import * as Overlay from './rendering/overlay';
import { holdPicture, settlePictures } from './rendering/picture';
import * as PointerFeedback from './rendering/pointer-feedback';
import * as Presentation from './rendering/presentation';
import * as Render from './rendering/render';
import * as SearchPanel from './rendering/search-panel';
import * as Styles from './rendering/styles';
import * as TextScale from './rendering/text-scale';
import { openTimeFieldPicker } from './rendering/time-picker';
import { setTodoLeaves, todoLeaves } from './rendering/todo-seam';
import { adoptTodoSeams, releaseTodoSeams, todoSeamStyles } from './rendering/todo-styles';
import * as Toolbar from './rendering/toolbar';
import type { AvatarData } from './todos/avatar';
import type {
  TodoCalendar,
  TodoGridMove,
  TodoHost,
  TodoPeek,
  TodoPeopleFilter,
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
import * as CalendarNames from './utils/calendar-names';
import { inlineContentWidth } from './utils/content-box';
import { CoreConditions } from './utils/core-conditions';
import { dashboardConfig, noteDashboard, standsOnDashboard } from './utils/dashboard-note';
import * as Dates from './utils/dates';
import { editorModuleUrl } from './utils/editor-url';
import * as EntityColors from './utils/entity-colors';
import * as EventUtils from './utils/events';
import * as FormatUtils from './utils/format';
import * as GridUtils from './utils/grid';
import * as CascadeThreshold from './utils/grid-cascade-threshold';
import * as OverflowStrip from './utils/grid-overflow-strip';
import * as GridTimeFit from './utils/grid-time-fit';
import * as GridTitleFit from './utils/grid-title-fit';
import * as GridWeatherFit from './utils/grid-weather-fit';
import * as HassRelevance from './utils/hass-relevance';
import * as HeadPin from './utils/head-pin';
import * as Helpers from './utils/helpers';
import * as Lanes from './utils/lanes';
import * as LiveCalendars from './utils/live-calendars';
import * as Logger from './utils/logger';
import * as MonthDay from './utils/month-day';
import * as MonthLineFit from './utils/month-line-fit';
import * as MonthListFit from './utils/month-list-fit';
import * as Paging from './utils/paging';
import * as PersonPictures from './utils/person-pictures';
import * as PrivateEvents from './utils/private-events';
import * as RowFit from './utils/row-fit';
import * as Search from './utils/search';
import * as Sections from './utils/sections';
import * as StartDate from './utils/start-date';
import { type SwitchSide, arrive, arriveFrom } from './utils/switch-motion';
import * as TemplateValues from './utils/template-values';
import * as Templates from './utils/templates';
import * as TextDirection from './utils/text-direction';
import * as TitleFit from './utils/title-fit';
import {
  TitleMotionController,
  type TitleScrollMeasurement,
  supportsTitleMotion,
} from './utils/title-motion-controller';
import * as TodoChoice from './utils/todo-choice';
import * as TodosLoader from './utils/todos-loader';
import * as ToolbarFold from './utils/toolbar-fold';
import * as ViewChoice from './utils/view-choice';
import * as Visibility from './utils/visibility';
import * as Weather from './utils/weather';
import * as WeatherI18n from './utils/weather-i18n';
import * as Zone from './utils/zone';
import * as ZoneLoader from './utils/zone-loader';

/** How long after it draws a card notes the dashboard it stands on (`dashboard-note.ts`), in ms. */
const NOTE_DELAY = 2000;

/** Entries of full-size cards whose conditions nothing can judge, reported once on a page. */
const UNJUDGED_AT_FULL_SIZE = new Set<string>();

/** The feature bit of a to-do list that keeps notes, as `todos/writes.ts` › `FEATURE.notes`. */
const TODO_NOTES_FEATURE = 64;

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

/**
 * What Tab reaches in the events area (`holdsFocusable`): an element with a tabindex of its own, as
 * an event, a day's add button and a month's cell have, and a button or a form field. Not a link:
 * Safari's Tab passes over links unless an option of its own is on, even with the Mac's keyboard
 * navigation on, which its Tab needs to reach a button at all.
 */
const FOCUSABLE =
  '[tabindex]:not([tabindex^="-"]), ' +
  ':is(button, input:not([type="hidden"]), select, textarea):not(:disabled):not([tabindex^="-"])';

/**
 * Whether anything drawn in `area` takes focus from Tab (`FOCUSABLE`). One inside an inert subtree,
 * or not drawn, does not count.
 *
 * @param area - The events area
 * @returns True where it holds such an element
 */
function holdsFocusable(area: Element): boolean {
  for (const element of area.querySelectorAll(FOCUSABLE)) {
    if (element.closest('[inert]')) continue;
    const shown =
      typeof element.checkVisibility === 'function'
        ? element.checkVisibility({ checkVisibilityCSS: true })
        : element.getClientRects().length > 0;
    if (shown) return true;
  }
  return false;
}

/** Observe inherited typography, language, and direction changes across shadow boundaries. */
function observeTypographyAncestors(observer: MutationObserver, host: HTMLElement): void {
  for (let ancestor: Element | null = host; ancestor;) {
    observer.observe(ancestor, {
      attributes: true,
      attributeOldValue: true,
      // Compact boxes may not resize when a language change alters normal hyphenation.
      attributeFilter: ['style', 'class', 'dir', 'lang'],
    });
    const root = ancestor.getRootNode();
    ancestor = ancestor.parentElement ?? (root instanceof ShadowRoot ? root.host : null);
  }
}

/** The host's offscreen animation state does not change its typography. */
function isScrollPauseOnlyMutation(record: MutationRecord, host: HTMLElement): boolean {
  if (record.target !== host || record.attributeName !== 'class') return false;
  const typographyClasses = (value: string) =>
    value
      .split(/\s+/)
      .filter((name) => name && name !== 'calendar-card-title-scroll-paused')
      .sort()
      .join(' ');
  return typographyClasses(record.oldValue ?? '') === typographyClasses(host.className);
}

/** Takes a title's scroll state off it: still, it shows its beginning and its ellipsis. */
function clearTitleOverflow(title: HTMLElement): void {
  title.classList.remove('title-overflowing');
  title.style.removeProperty('--calendar-card-title-scroll-distance');
  title.style.removeProperty('--calendar-card-title-scroll-direction');
  title.style.removeProperty('--calendar-card-title-scroll-duration');
}

/**
 * Whether a mutation outside every timed block added or removed an element.
 *
 * Blocks, banners and whole day columns arrive and leave this way whenever a render changes
 * what the grid draws, and nothing else announces it. A once-a-minute repaint can end an event
 * under `show_past_events: false`, expire a banner, repack lanes or drop a sparse day, and the
 * resize observer keyed to existing blocks cannot see a block that did not exist when it was
 * attached. Text and comment nodes are ignored, and so is the cascade-threshold probe, which
 * the reaction to this very signal inserts, and so is the new event the card is adding, which
 * comes and goes with a press and is fitted on its own (`_fitNewBlocks`).
 *
 * @param record - A record from the grid disclosure observer, already known to lie outside
 *   every timed block
 * @returns Whether the grid's element structure changed
 */
function changesGridStructure(record: MutationRecord): boolean {
  if (record.type !== 'childList') return false;
  const target = record.target instanceof Element ? record.target : record.target.parentElement;
  if (target?.closest(`.${GridRender.NEW_EVENT_HOST_CLASS}`)) return false;
  return [...Array.from(record.addedNodes), ...Array.from(record.removedNodes)].some(
    (node) =>
      node instanceof Element &&
      !node.classList.contains(CascadeThreshold.SCALE_PROBE_CLASS) &&
      !node.classList.contains(GridRender.NEW_EVENT_HOST_CLASS),
  );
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

/**
 * Less than this left to scroll after a page down a narrow month's list that scrolls, and the
 * press scrolls to its end instead: about a row, so no sliver is left for the pill to count.
 */
const MONTH_LIST_PAGE_REST = 40;

/** Whether the person asked for less motion, which turns a swipe's nudge and arrival off. */
function prefersReducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
}

/**
 * Whether a media query matches now, for `screen` visibility conditions; false where the
 * browser cannot say, as Home Assistant's own check comes out when it cannot.
 *
 * @param query - The media query
 * @returns True when it matches
 */
function mediaMatches(query: string): boolean {
  try {
    return window.matchMedia?.(query)?.matches ?? false;
  } catch {
    return false;
  }
}

/**
 * How far the days follow a swipe's finger: half its pace at first, easing toward
 * `SWIPE_NUDGE_MAX` and never past it, so the hint stays a hint however far the finger goes.
 *
 * @param deltaX - Horizontal travel from pointer-down, positive to the right
 * @returns The offset to draw the days at, in CSS pixels, with the finger's sign
 */
function resistedSwipeOffset(deltaX: number): number {
  const max = Constants.UI.SWIPE_NUDGE_MAX;
  return Math.sign(deltaX) * max * (1 - Math.exp(-Math.abs(deltaX) / (2 * max)));
}

/**
 * Takes a swipe's offset off an element, and its `style` attribute with it when nothing else
 * is left in it, so the card's markup reads as it did before the swipe.
 *
 * @param element - The content container the swipe moved
 */
function clearInlineTransform(element: HTMLElement): void {
  element.style.removeProperty('transform');
  if (!element.getAttribute('style')) element.removeAttribute('style');
}

/**
 * How far content may exceed its box before the grid calls it clipped.
 *
 * Sub-pixel layout puts `scrollHeight` a pixel over `clientHeight` on content that visibly
 * fits, so both the overflow test and the line-fitting arithmetic forgive that pixel. They
 * share the constant because they have to agree: a row is asked to give back only the
 * overflow this does not already absolve, and charging it the raw difference costs it a
 * whole extra line every time the overflow lands just past a line box.
 */
const GRID_FIT_TOLERANCE_PX = 1;

/** A grid's gutter in pixels, written only where the browser has no subgrids (`_readBandGap`). */
const BAND_GAP_PROPERTY = '--calendar-card-grid-gap-px';

/** The widest a lane fade is, in pixels (A26). */
const LANE_FADE = 48;

/**
 * Whether rendered event content exceeds its available height by more than rounding noise.
 *
 * @param content - The event content whose rendered dimensions to compare
 * @returns Whether a disclosed detail row is clipped
 */
export function gridContentOverflows(
  content: Pick<HTMLElement, 'clientHeight' | 'scrollHeight'>,
): boolean {
  return content.scrollHeight > content.clientHeight + GRID_FIT_TOLERANCE_PX;
}

/**
 * Resolves a computed `line-height` to pixels, including the `normal` keyword.
 *
 * `getComputedStyle` returns a used pixel value for both a length and a unitless ratio, but
 * `normal` stays a keyword — and a keyword parses to `NaN`, which would make every line count
 * derived from it garbage. 1.2 is the ratio browsers use for `normal` at ordinary font stacks;
 * an approximation is acceptable here because a wrong count only costs one line of fitting,
 * and the caller re-measures and withdraws the row if the clamp did not resolve the overflow.
 *
 * @param style - The row text's computed `line-height` and `font-size`
 * @returns The line box height in pixels, or 0 when neither value is usable
 */
export function resolveLineHeightPx(
  style: Pick<CSSStyleDeclaration, 'lineHeight' | 'fontSize'>,
): number {
  if (style.lineHeight.endsWith('px')) {
    const lineHeight = Number.parseFloat(style.lineHeight);
    if (Number.isFinite(lineHeight) && lineHeight > 0) {
      return lineHeight;
    }
  }

  const fontSize = Number.parseFloat(style.fontSize);
  return Number.isFinite(fontSize) && fontSize > 0 ? fontSize * 1.2 : 0;
}

/**
 * How many of a grid detail row's lines still fit once the block's overflow is paid for.
 *
 * Returned counts below 1 mean the row cannot show even its first line, so the caller
 * withdraws it rather than clamping it. The count can never exceed what the row already
 * draws, because `renderedHeightPx` is measured after the user's own `*_max_lines` clamp has
 * applied — so this pass can only ever reduce what is shown, never restore a line the
 * configuration had already taken away.
 *
 * The row is charged for the overflow `gridContentOverflows` does not already forgive, not
 * for the raw difference. The two must agree about what fits, and a pixel is not free here:
 * `Math.ceil` rounds it up to a whole line box, so an address overflowing by one line plus
 * one pixel used to be told two lines had to go. At two rendered lines that came out at
 * zero, the clamp was refused as impossible, and the caller withdrew the address entirely —
 * leaving a line of empty space in the block where one ellipsized line belonged.
 *
 * Erring toward more lines is the safe direction: the caller re-measures after applying a
 * clamp and withdraws the row anyway if the clamp did not resolve the overflow. A count that
 * is too generous is corrected; a count that is too stingy is never revisited.
 *
 * @param overflowPx - How far the block's content exceeds its box
 * @param renderedHeightPx - The row text's current rendered height
 * @param lineHeightPx - One line box, from `resolveLineHeightPx`
 * @returns The number of lines the row may keep, which may be zero or negative
 */
export function fittedGridDetailLines(
  overflowPx: number,
  renderedHeightPx: number,
  lineHeightPx: number,
): number {
  if (lineHeightPx <= 0) {
    return 0;
  }

  const currentLines = Math.max(1, Math.round(renderedHeightPx / lineHeightPx));
  const mustRecoverPx = overflowPx - GRID_FIT_TOLERANCE_PX;
  return currentLines - Math.max(0, Math.ceil(mustRecoverPx / lineHeightPx));
}

/** When what a press in Grid holds starts, as a CSS string on what it is drawn into. */
const CARRIED_TIME = '--calendar-card-grid-carried-time';

/** How large that is drawn, as a share of its own size. */
const CARRIED_SCALE = '--calendar-card-grid-carried-scale';

/**
 * Whether a title beside the time a press says has no room for a letter and its ellipsis. By boxes, as
 * one beside a label stands in its line as text does, which has no width of its own to read.
 *
 * @param title - The title
 * @returns Whether it is cut down to less
 */
function isCrowdedOut(title: HTMLElement): boolean {
  const line = title.parentElement!;
  const own = title.getBoundingClientRect();
  const around = line.getBoundingClientRect();
  const room = Math.min(own.right, around.right) - Math.max(own.left, around.left);
  const isCut = title.scrollWidth > title.clientWidth || own.width > room + 1;
  const letters = 1.5 * parseFloat(getComputedStyle(title).fontSize);
  const scale = line.offsetWidth > 0 ? around.width / line.offsetWidth : 1;
  return isCut && room < letters * scale;
}

/**
 * Draws the time a press says smaller where even alone it is wider than its line.
 *
 * @param line - What it stands on, alone
 * @param sized - What its size is written on
 * @param scale - The size it has, as a share of its own
 */
function fitCarriedTime(line: HTMLElement, sized: HTMLElement, scale: number): void {
  const room = line.clientWidth;
  const taken = line.scrollWidth;
  if (taken <= room) return;
  const { paddingInlineStart, paddingInlineEnd, fontSize } = getComputedStyle(line);
  const start = parseFloat(paddingInlineStart) || 0;
  const free = room - start - (parseFloat(paddingInlineEnd) || 0);
  // Half its size at the least, and large text down to one still read.
  const least = Math.min(0.5, 10 / parseFloat(fontSize)) || 0.5;
  const share = Math.max(least, Math.floor((100 * free) / (taken - start)) / 100);
  sized.style.setProperty(CARRIED_SCALE, String(scale * share));
}

/**
 * The disclosed grid detail rows, most expendable first, and how each one may be shortened.
 *
 * `lineProperty` names the custom property the row's own stylesheet rule already reads for
 * `-webkit-line-clamp`, so setting it inline on the row cascades to the text span and reuses
 * the shipped clamp — including the ellipsis it draws on the last visible line.
 *
 * `overflowProperty` names the property that decides whether that span cuts at its bottom
 * edge, and the pass sets it to `hidden` beside every clamp it writes. Without a configured
 * `*_max_lines` it is `visible`, so the marks some scripts stack above and below a line are
 * drawn whole, and a clamp under a visible overflow shortens the box while its hidden lines
 * still paint below it and still overflow the block. Every location and description with no
 * limit, which is the default, was then withdrawn whole wherever shortening it would have
 * fitted. Hidden is what a configured limit already writes, so a clamped row draws exactly
 * as it would under `location_max_lines` set to that count.
 *
 * Only the two rows whose content is a paragraph carry one. `.time` is `white-space: nowrap`
 * inside a grid block and so is one line by construction: there is no line count left to
 * reduce, which is why it is all-or-nothing here. What that single line does horizontally is
 * a separate problem, settled in the stylesheet by blockifying the span so it can draw an
 * ellipsis; this pass only ever decides whether the row is shown at all.
 * `.event-weather` clamps a chip run whose text stays `display: inline` unless
 * `weather.event.max_lines` is set, so a line count alone would not bind. `.progress-bar-row`
 * has no text at all. Those three remain all-or-nothing.
 */
export const GRID_DETAIL_ROWS: ReadonlyArray<{
  selector: string;
  lineProperty: string | null;
  overflowProperty: string | null;
}> = [
  {
    selector: '.description',
    lineProperty: '--calendar-card-description-max-lines',
    overflowProperty: '--calendar-card-description-overflow',
  },
  {
    selector: '.location',
    lineProperty: '--calendar-card-location-max-lines',
    overflowProperty: '--calendar-card-location-overflow',
  },
  { selector: '.event-weather', lineProperty: null, overflowProperty: null },
  { selector: '.progress-bar-row', lineProperty: null, overflowProperty: null },
  { selector: '.time', lineProperty: null, overflowProperty: null },
];

//-----------------------------------------------------------------------------
// MAIN COMPONENT CLASS
//-----------------------------------------------------------------------------

/**
 * How a press opens the add form (`_addEventAt`): on an event alone, on an event or a to-do from a
 * press on the card or a day, or from a +, whose form opens on what was added last in every layout.
 */
type AddForm = 'event' | 'press' | 'last';

/**
 * How `updateEvents` uses the cache and the network; its docblock has the table.
 */
type LoadMode = 'navigate' | 'page' | 'cache' | 'reprocess' | 'network' | 'reload' | 'live';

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

/** A sidebar width key no card reads, so the width a device choice brings is read again. */
const IMPORTED_WIDTH = '\u0000imported';

/** No calendar hidden: the one empty set, so an unchanged answer keeps its identity. */
const NO_HIDDEN_CALENDARS: ReadonlySet<string> = new Set();

/**
 * Whether a set of hidden calendars holds exactly these, in any order.
 *
 * @param hidden - The calendars hidden
 * @param ids - Entity ids, without repeats
 * @returns True when they are the same calendars
 */
function sameCalendars(hidden: ReadonlySet<string>, ids: ReadonlyArray<string>): boolean {
  return hidden.size === ids.length && ids.every((id) => hidden.has(id));
}

/** No lanes: the layout on screen draws none (`_shownLanes`). */
const NO_LANES: ReadonlyArray<Lanes.Lane> = Object.freeze([]);

/**
 * The lists that make a lane their own, without those the viewer's visibility conditions hide, so
 * a lane of a hidden list's own takes no room and is not drawn (backlog item 671).
 *
 * @param lists - `_laneLists`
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

/** No lists to judge: a card without lists. */
const NO_LIST_ENTRIES: ReadonlyArray<Visibility.ListEntry> = Object.freeze([]);

/** The window a load drawn was asked for (`_loadedWindowShown`), as its load config names it. */
interface LoadedWindow {
  /** The load's `start_date`: the configuration's own, or for a month's load its first day. */
  readonly startDate: string | undefined;
  /** The load's `days_to_show`, counted from `startDate`. */
  readonly days: number;
  /** Whether the load spans a month's weeks, and so names a first day of its own. */
  readonly spansMonth: boolean;
}

/** What the card drew of a complete load (`_commitEvents`), and the query it was loaded for. */
/**
 * The rows `_syncHeadPin` may pin, what holds them and the scrolling events area. `head` is what
 * the card marks: a grid's head, a column view's grid, whose day headers stick, a wide month's
 * weekday names, or the row naming a list's lanes; `band` is the box holding a grid's all-day
 * band.
 */
interface HeadPinParts {
  readonly kind: 'grid' | 'column' | 'month' | 'lanes';
  readonly head: HTMLElement;
  readonly band?: HTMLElement;
  readonly grid: HTMLElement;
  readonly area: HTMLElement;
}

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

/** The days a grid shows, and where they stand (`_gridGround`). */
interface GridGround {
  /** Each day, and the hours it draws. */
  readonly days: string;
  /** The card's left and top in the viewport. */
  readonly card: readonly [number, number];
  /** Each day's left and width, and its top and height, beside the card's own left and top. */
  readonly boxes: ReadonlyArray<readonly number[]>;
  /** What scrolls them. */
  readonly scrolls: ReadonlyMap<Element, GridScroll>;
}

/** How far an element has scrolled, how far it can, and how large it is drawn beside its own pixels. */
interface GridScroll {
  readonly left: number;
  readonly top: number;
  readonly most: { readonly left: number; readonly top: number };
  readonly scale: number;
}

/**
 * Main Calendar Card Pro custom element.
 */
/** What a press moves in Grid, lifted or not yet. */
interface GridDrag {
  /** Its span: an event's, a to-do's due date and time, or a to-do's day where it has no time. */
  readonly times: Times.EventTimes;
  /** Where the pointer grabbed it. */
  readonly grab: GridMove.MovePoint;
  /** Whether the press has lifted it, so it follows the pointer. */
  started: boolean;
  /** Whether the pointer has had it anywhere but where it was. */
  left: boolean;
  /** Whether the event cannot fit on the day under the pointer. */
  blocked: boolean;
  /** The day element under the pointer, for the popover to open beside. */
  under: Element | null;
}

/** An event a press moves (`_moveFrom`). */
interface EventDrag extends GridDrag {
  /** The block pressed, and the event and color it carries. */
  readonly element: Element;
  /**
   * What a browser aims the click it derives from the press at: the event a touch was handed
   * to, where the press is read from under the finger (`_pressPath`), else the block.
   */
  readonly clickOwner: EventTarget;
  readonly target: Activation.EventTapTarget;
  /** The event as stored. */
  readonly entry: EventDetails.DetailEntry;
  readonly key: GridMove.MoveKey;
  readonly todo?: undefined;
}

/** A to-do a press moves (`_moveTodoFrom`). */
interface TodoDrag extends GridDrag {
  readonly todo: TodoGridMove;
  /** The contact pressing it, captured once it is lifted. */
  readonly contact: number;
  readonly target?: undefined;
}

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
   * `panel` in a panel view, and nothing elsewhere. A month fills a slot the grid gives it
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
        const editor = (await import(editorModuleUrl(import.meta.url))) as typeof Editor;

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
   * rows of its own for a month that sets no height (`Sections.cardGridOptions`).
   *
   * @returns Default grid sizing for a sections-view dashboard
   */
  public getGridOptions(): Sections.CardGridOptions {
    return Sections.cardGridOptions(this.config);
  }

  /**
   * Home's query identity (`_instanceIdForPage`), as of now: it follows the configuration and,
   * under `first_day_of_week: system` with a week-relative `start_date` or a reachable month,
   * the profile.
   */
  private get _instanceId(): string {
    return this._instanceIdForPage(null);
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
    /** How the list draws its lanes (`_listLaneMode`), whose `list` draws it without them. */
    laneMode: ViewConfig.ListLaneMode | null;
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
   * Whether the active gesture may end as a swipe that pages: a touch or pen press, away from
   * the screen's edges, on a card that swipes (`_swipeAvailable`). Decided at pointer-down.
   */
  private _pointerSwipeable = false;
  private _edgeSwipe: {
    edges: ReturnType<typeof ScrollEdge.scrollEdges>;
    direction: -1 | 0 | 1;
  } | null = null;
  /**
   * The content container the active swipe nudges, while its days follow the finger, and the
   * offset last written. Written straight onto that element's style, which no render binds.
   */
  private _swipeNudge: { element: HTMLElement; offset: number } | null = null;
  /** The motion last started on the content container: a spring-back or an arrival. */
  private _swipeMotion: Animation | null = null;
  /**
   * The page a swipe asked for, until it is drawn, and the side its days arrive from: `1` from
   * the right, `-1` from the left. Physical rather than logical: the days arrive from where the
   * finger came from, in either reading direction.
   */
  private _swipeArrival: { page: string | null; from: -1 | 1; step?: true; edge?: true } | null =
    null;
  /**
   * The layout and page the card last drew, so another of either starts a crammed area at its
   * first day, and a list's scrolling lanes at their first lane (`_syncDaysScrollStart`), while a
   * redraw of the same keeps the user's own scroll.
   */
  private _daysScrollDrawn: { view: string; page: string } | null = null;
  /**
   * Whether the events area scrolls up and down and holds nothing that takes focus, which gives it
   * a tab stop of its own (`_syncAreaScrollStop`, backlog item 759).
   */
  private _areaScrollsAlone = false;
  /** What `_watchArea` observes: the events area and the elements it draws directly. */
  private _areaWatch: ResizeObserver | null = null;
  private _areaWatched: Element[] = [];
  private _bodyArrival?: { side?: SwitchSide; dockWas?: boolean };
  /**
   * Whether the next update fades in the form a month just took as the sidebar beside it opened or
   * closed (`_syncFormFade`).
   */
  private _formFade = false;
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
   */
  private _derivedClick: { element: EventTarget | null; deadline: number } | null = null;
  /** The event a Space keydown armed. A native button activates on Space's keyup. */
  private _spaceArmedOn: EventTarget | null = null;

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
   * opens the card full size on (`_overlayDayAt`): read at pointer-down only while `tap_action` or
   * `hold_action` is `overlay`.
   */
  private _pointerOverlayDay: number | null = null;
  /** The day's add button the active press began on, if any; see `_derivedClick`. */
  private _pointerDayAdd: EventTarget | null = null;
  /**
   * The narrow month day the active press began on, which a tap on it selects
   * (`_selectMonthDay`); null otherwise.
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
  /**
   * Whether the active press began on a link in an event's row (`open_links`). Such a press is
   * armed only to page, by a touch or pen swipe: it captures nothing, and ends in no tap and no
   * hold, so the browser follows the link wherever the finger stayed put.
   */
  private _pointerOnLink = false;
  /**
   * Where a new event may be drawn from, for the active press: a grid's time area or all-day
   * band, while a tap on a day adds. Such a press has a hold of its own, which draws instead of
   * running `hold_action` (`_startDraft`).
   */
  private _pointerDraftFrom: GridDraft.DraftAnchor | null = null;
  /** Where the grid's days stood as the active press began, if it may draw or move (`_gridGround`). */
  private _groundTaken: GridGround | null = null;
  /** Where the events area was scrolled when the active drag last placed its day (`_gridDaysInView`). */
  private _dragScrollLeft: number | null = null;
  /** The new event the active press is drawing, if any; see `_startDraft`. */
  private _draft: {
    readonly anchor: GridDraft.DraftAnchor;
    /** Whether the pointer has left the slot the draft began in. */
    moved: boolean;
    /** The day element under the pointer, for the popover to open beside. */
    under: Element | null;
  } | null = null;
  /**
   * The event or to-do the active press may move, from pointer-down on a block a drag moves
   * (`_moveFrom`, `_moveTodoFrom`), and once the press lifts it (`_startMove`), where the pointer is
   * taking it.
   */
  private _move: EventDrag | TodoDrag | null = null;
  /**
   * The new event a grid shows as a block of its own: while a press draws it, and then while
   * the popover adds it, following what is typed and chosen there, as Calendar on macOS shows
   * a "New Event" until it is saved or thrown away (`_paintNew`).
   */
  private _newShown: {
    times: Times.EventTimes;
    /** The title typed so far; until there is one, the block says "New event". */
    title: string;
    /** The calendar it would be added to, whose options draw it as they draw its events. */
    calendarId?: string;
    /** The location and description typed so far, which an event's block may show. */
    location?: string;
    description?: string;
    /**
     * What the grid showed when it was first drawn (`_draftContext`). A block on days the card
     * no longer shows, after a page turn, a view switch or anything else that redrew other days,
     * is taken away, and a press drawing it is thrown away rather than added on dates nobody can
     * see.
     */
    context: string;
    /** Whether the form it is added in shows its to-do half, while the block is off the grid. */
    aside?: boolean;
    /** Whether the add popover is open on it, which it outlives the press that drew it for. */
    inPopover: boolean;
    /** Whether the popover saved it, so it stays until the card's events bring the real one. */
    saved: boolean;
    /** Whether the refresh after its save has put the card's events on it (`_newArrived`). */
    arrived: boolean;
    /** A complete response older than this write cannot replace the block. */
    writeGeneration?: number;
    /**
     * For an event a drag moves rather than a new one: which it is, and the event as Home
     * Assistant returned it, which the block is drawn from at its new times.
     */
    moving?: { key: GridMove.MoveKey; source: Types.SourceEvent };
    /** The to-do a drag moves, in place of an event (`_moveTodoFrom`). */
    todo?: TodoGridMove;
    /**
     * The lane it belongs to where the grid draws lanes: the one the press drew it in, or the
     * lane of the event it moves. Its block is drawn in that lane's slice while the lane holds
     * its calendar (`_newLane`).
     */
    lane?: string;
  } | null = null;
  /**
   * What the new event is drawn into, by the element holding each: a day's plane for a timed
   * one, the all-day band for an all-day one (`_paintNew`).
   */
  private _newHosts = new Map<Element, HTMLElement>();
  /** The new event's blocks the grid's fitting observes, to be forgotten once they go. */
  private _newObserved = new Set<HTMLElement>();
  /**
   * Until when the `touchend` of a finger that just opened the popover or the overlay is refused,
   * which keeps the mouse events and click a browser derives from it off that panel
   * (`_swallowTouchEnd`).
   */
  private _swallowTouchEndUntil = 0;
  /** Ends the ripple's press where the event that would end it never reaches `ha-card`. */
  private readonly _rippleRelease = new RippleRelease();
  /**
   * What is lifting, while its pointer-up runs what the press does: `touch`, `pen` or `mouse`;
   * null otherwise.
   */
  private _lifting: string | null = null;
  /** The day the press under way is washing, so it can be unwashed however the press ends. */
  private _washedDay: Element | null = null;
  /**
   * Whether the grid draws the new event as a banner (`_paintNew`), which opens its all-day
   * band, one row, on days that hold no all-day event of their own (`_openBandForNew`).
   */
  private _bandOpenForNew = false;

  /**
   * Whether the card's own action of this kind would run: one is configured, and it is not
   * `add-event` on a card that can add neither an event nor a to-do now (`_addsOnDay`), `reset`
   * on a card with nothing a reset could ever undo (`_canReset`), `expand` where nothing folds: a layout
   * other than List, or no compact limits or heights (`hasCompactModeLimits`), nor `back` while
   * the card is being edited, when leaving the page would take the editor with it, nor `overlay`
   * then, which would open over the editor. Such an action is no action at all: no tab stop,
   * ripple or hold indicator promises what a press then refuses. The overlay's own card never
   * holds `overlay` (`OverlayConfig.overlayConfig`).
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
   * The calendars a new event is not preselected in: those the filter hides and those with no
   * entry left that both the filter and the visibility conditions show.
   */
  private get _addEventHiddenIds(): ReadonlySet<string> {
    const verdicts = this._visibility;
    return Profiles.hiddenEntityIds(this.config.entities, this._activeHiddenCalendars, (entry) =>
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

  /**
   * Whether a tap on a day, where it shows no event, runs something there: `day_tap_action` adds
   * an event or a to-do and the card can add one now (`_addsOnDay`), or it is one of Home
   * Assistant's actions and the card is not being edited. Every other value reads as `none`, which
   * leaves such a tap to `tap_action`, as `event_tap_action` does for events (`dayActionKind`).
   */
  private get _dayTapsActive(): boolean {
    const kind = DayActions.dayActionKind(this.config.day_tap_action);
    if (kind === 'add') return this._addsOnDay;
    return kind === 'forward' && !this._isBeingEdited;
  }

  /** Whether a tap on a day adds there: `day_tap_action` is `add-event`, and the card can add now. */
  private get _dayTapsAdd(): boolean {
    return DayActions.dayActionKind(this.config.day_tap_action) === 'add' && this._addsOnDay;
  }

  /**
   * How this render draws each day as a button that runs `day_tap_action` on it, or undefined
   * while a tap on a day runs nothing. Named as + is where it adds (`_addName`), and by the day
   * itself where it runs another action.
   */
  private get _dayAddButtons(): Activation.DayAddButtons | undefined {
    if (!this._dayTapsActive) return undefined;
    if (!this._dayTapsAdd) return {};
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
    shown?: NonNullable<CalendarCardPro['_newShown']>,
  ): undefined {
    this._markHomeStaleIfAway();
    const hass = this.safeHass;
    EventUtils.expireStoredCalendars((ids) => CalendarChanges.touchesCalendars(changed, ids, hass));
    const writeGeneration = EventUtils.advanceWriteGeneration();
    if (shown) {
      shown.writeGeneration = writeGeneration;
      // Its block now stands for the event, and the to-dos make room for it.
      this.requestUpdate();
    }
    void this.refreshEvents(writeGeneration);
    this._search?.calendarsChanged();
    CalendarChanges.announceCalendarsChanged(this, changed, writeGeneration);
  }

  /**
   * Takes up the calendars another card hid with its legend, when that card has this card's
   * configuration and so shares its remembered choice. Without it the two would disagree on
   * screen, and the next press on either would write its own stale set over the other's.
   *
   * @param ev - The legend's change, naming the configuration and the calendars now hidden
   */
  private readonly _handleLegendChanged = (ev: Event): void => {
    const detail = (ev as CustomEvent<Legend.LegendChange>).detail;
    if (!detail || detail.source === this || !this._wantsLegend) return;
    if (detail.fingerprint !== this._configFingerprint) return;

    this._adoptHiddenCalendars(detail.hidden);
    if (detail.only !== undefined) this._adoptOnly(detail.only);
    this._hiddenMatchesStorage = detail.stored;
    if (detail.listsStored !== undefined) this._listsMatchStorage = detail.listsStored;
  };

  /**
   * Takes up the calendars another tab hid or showed for this card's configuration, the way
   * `_handleLegendChanged` does for a card on the same page. A tab that kept its own stale
   * set would write it back on its next press, over a reset made in the other tab.
   *
   * Only this configuration's hidden set counts: a write that changed another card's choice,
   * or only the switcher's view, leaves this card as it is (`hiddenCalendarsChange`).
   *
   * @param ev - The `storage` event, fired on `window` for another tab's write
   */
  private readonly _handleStorageChanged = (ev: Event): void => {
    const change = ev as StorageEvent;
    if (!this._wantsLegend || this._configFingerprint === null) return;
    const storage = ViewChoice.deviceStorage();
    if (storage === null || change.storageArea !== storage) return;

    // Hidden calendars and hidden lists live under two keys; a write to either keeps the other's.
    const lists = new Set(this._todoSetup.lists);
    const current = [...this._hiddenCalendars];
    let hidden: string[] | undefined;
    if (change.key === TodoChoice.TODO_CHOICE_STORAGE_KEY) {
      if (lists.size === 0) return;
      hidden = [...current.filter((id) => !lists.has(id)), ...this._storedHiddenLists()];
    } else {
      // Only rides the same entry (backlog item 823).
      const only = this._wantsOnly
        ? ViewChoice.onlyChoiceChange(change, this._configFingerprint)
        : undefined;
      if (only !== undefined) this._adoptOnly(only.only ?? null);
      hidden = ViewChoice.hiddenCalendarsChange(
        change,
        this._configFingerprint,
        this._startHiddenCalendars(),
      );
      if (hidden === undefined) return;
      // Another tab cleared storage (`key` null): its lists went with it.
      hidden = [
        ...hidden,
        ...(change.key === null
          ? this._storedHiddenLists()
          : current.filter((id) => lists.has(id))),
      ];
    }
    this._adoptHiddenCalendars(hidden);
    this._hiddenMatchesStorage = true;
  };

  /**
   * Reads the hidden calendars again, for a card that may have missed another tab's write:
   * one reattached, which listened for nothing while detached, and one whose tab comes back,
   * which may have been held where no event reaches it. Never when the set lives in this page
   * only, or when the storage cannot be read: neither says anything about this card.
   */
  private _resyncHiddenCalendars(): void {
    if (!this._wantsLegend || this._configFingerprint === null || !this._hiddenMatchesStorage) {
      return;
    }
    const stored = ViewChoice.readStoredHiddenCalendars(
      this._configFingerprint,
      ViewChoice.deviceStorage(),
      this._startHiddenCalendars(),
    );
    if (stored === undefined) return;
    if (this._wantsOnly) {
      this._adoptOnly(ViewChoice.readOnlyChoice(this._configFingerprint) ?? null);
    }

    const calendars = this._hideableIds();
    // Lists storage did not take stay as this card holds them, as the calendars would.
    const lists = new Set(this._todoSetup.lists);
    const heldLists = this._listsMatchStorage
      ? this._storedHiddenLists()
      : [...this._hiddenCalendars].filter((id) => lists.has(id));
    const next = [...stored, ...heldLists].filter((id) => calendars.has(id));
    const current = this._hiddenCalendars;
    if (next.length === current.size && next.every((id) => current.has(id))) return;
    this._adoptHiddenCalendars(next);
  }

  /**
   * Shows the calendars this card's configuration has hidden elsewhere: on another card on the
   * page, or in another tab. Only calendars the legend lists are kept.
   *
   * @param hidden - Entity ids of the calendars hidden now
   */
  private _adoptHiddenCalendars(hidden: ReadonlyArray<string>): void {
    const shown = this._keptHidden(hidden);
    if (sameCalendars(this._hiddenCalendars, shown)) return;
    this._hiddenCalendars = shown.length > 0 ? new Set(shown) : NO_HIDDEN_CALENDARS;
    this._search?.visibilityChanged();
    this.requestUpdate();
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
    }
  };

  /**
   * Remember that home's cached events may predate a calendar change, when the card is away
   * from home and so refreshes the page on screen instead. Other pages need nothing: the page
   * store drops what was fetched before a write.
   */
  private _markHomeStaleIfAway(): void {
    if (this._pageRequested !== null || this._pageShown !== null) this._homeStale = true;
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
    if (params) this._openPopover(params);
  };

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
    return () => this._openEvents.delete(check);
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
      was.uid && !this._failedEntities.includes(calendarId)
        ? this.events.filter((event) => {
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
      ...this.events.filter((event) => key(event) === shared).map((event) => event._entityId),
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
      failedEntities: this._failedEntities,
    });
  }

  /**
   * Opens the event popover through Home Assistant's dialog manager, which puts it above the
   * whole page, closes it on Back and gives focus back afterwards.
   *
   * @param params - The popover's parameters, without what every popover shares
   */
  private _openPopover(
    params: Omit<PopoverModel.PopoverParams, 'language' | 'cardLanguage' | 'hour24' | 'dark'>,
  ): void {
    const above = this._openingAbove;
    this._openingAbove = undefined;
    const dialogParams = this._dialogParams({
      ...params,
      ...(above && { attach: (close: () => void) => above.opened(close) }),
    });
    this._refuseLiftingTouch();
    this._showDialog(EventPopover.EVENT_POPOVER_TAG, dialogParams);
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
   * Asks Home Assistant to open one of the card's dialogs, as its own `show-dialog` event does:
   * the dialog's element, defined by the time the card runs, and what it opens with.
   *
   * @param tag - The dialog's element name
   * @param params - What its `showDialog` receives
   */
  private _showDialog(tag: string, params: unknown): void {
    const showDialog = new Event('show-dialog', { bubbles: true, composed: true });
    (showDialog as Event & { detail?: unknown }).detail = {
      dialogTag: tag,
      dialogImport: () => customElements.whenDefined(tag),
      dialogParams: params,
    };
    this.dispatchEvent(showDialog);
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
   * @param day - The day the event was held on, which the card's `overlay` opens on
   */
  private _runEventHold(
    target: Activation.EventTapTarget,
    origin?: Feedback.PressOrigin,
    day?: number,
  ): void {
    if (this._eventHoldRuns) {
      this._runEventAction(target, 'hold', origin);
    } else if (this._hasHoldAction) {
      Logger.debug('Executing hold action');
      Actions.handleAction(
        this,
        this.config,
        'hold',
        this._cardActions(null, origin, day),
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
    const targetUnder = this._dayTapsActive
      ? (Activation.findEventTap(own, ev.currentTarget) ?? laneHit())
      : // Where a tap on a day runs nothing, the card's own `add-event` still adds a to-do in a
        // list's own lane.
        this._hasListLanes && this._cardAddsTodoIn(laneHit());
    Logger.debug(
      `A touch reached an event it is not on; ${targetUnder ? 'reading it from under the finger' : 'it lifts nothing'}`,
    );
    return targetUnder ? { path: own, lifts: true, handedTo: hit.element } : { path, lifts: false };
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
  private _monthFit: { signature: string; fullFromPx: number } | null = null;

  /**
   * Fingerprint of the configuration last set, which keys this device's remembered view.
   * See `utils/view-choice.ts`. Always null for the overlay's card, which keys nothing there, so
   * every path that reads or writes the device's choice passes it by.
   */
  private _configFingerprint: string | null = null;

  /** Fingerprint of the configuration last set on the overlay's card (`_adoptOverlayChoice`). */
  private _overlayFingerprint: string | null = null;

  /**
   * The configuration as Home Assistant last handed it to `setConfig`, before defaults are merged
   * in, which the overlay builds its card's from (`_openOverlay`).
   */
  private _rawConfig: Readonly<Record<string, unknown>> = {};
  /** What reading the configuration as profiles did (`config/migrate.ts`). */
  private _migration: Migrate.Migration | undefined;
  private _futureConfig?: Pick<Types.Config, 'language'>;

  /** `todos.js`'s runtime, once a card with lists has loaded it; `null` once it was refused. */
  private _todos?: TodoRuntime | null;
  private _todoInstall?: Promise<void>;
  private _todoLoadTimer?: ReturnType<typeof setTimeout>;
  private _todoLoadTimedOut = false;

  /**
   * Settles once every part the first draw waits for is in or refused, or `FIRST_PAINT_HOLD` has
   * passed: `todos.js` on a card with lists, and the language's file on a card in any language
   * the card does not hold (`scheduleUpdate`). Undefined once it is drawn, and on a card that
   * waits for nothing.
   */
  private _firstPaintHold?: Promise<void>;
  /** Ends `_firstPaintHold` at once, whatever it still waits for. */
  private _releaseFirstPaint?: () => void;
  /** The parts `_firstPaintHold` still waits for. */
  private readonly _firstPaintWaits = new Set<'todos' | 'language' | 'zone'>();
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
        this._configFingerprint === null
          ? {}
          : TodoChoice.readTodoChoice(this._configFingerprint, undefined, members),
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
      openDatePicker: (field, value, pick, didClose, openerRect, keyboard) => {
        const picker = openDateFieldPicker(field, value, {
          ...this._fieldPickerLook(),
          calendar: this._datePickerCalendar(),
          openerRect,
          keyboard,
          pick,
          didClose,
        });
        return picker && (() => picker.remove());
      },
      openTimePicker: (field, value, ask, pick, didClose, openerRect, keyboard) => {
        const picker = openTimeFieldPicker(field, value, {
          ...this._fieldPickerLook(),
          ...ask,
          hour24: FormatUtils.resolveTimeFormat24h(this.config, this.safeHass),
          twoDigitHours: Boolean(this.effectiveConfig.time_two_digit_hours),
          minuteStep: this.config.minute_step,
          openerRect,
          keyboard,
          pick,
          didClose,
        });
        return picker && (() => picker.remove());
      },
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
        return [...this._drawnHidden].filter((id) => lists.has(id));
      },
      peopleFilter: () => this._peopleFilter(),
      // Judged now where the card has not drawn yet: `todos.js` subscribes the lists it is told
      // of as it installs, and that comes before the first update judges them.
      goneLists: () => {
        if (!this.hasUpdated && this.config) this._refreshVisibility();
        return this._visibility.lists;
      },
      roster: () => this._todoRoster(),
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
      openSearchPanel: (day, anchor) => this._openSearchPanel(day, anchor),
      showLists: () => this._showLists(),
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
   * What the to-dos on calendar days read of the body on screen (spec §4.1): the page's days,
   * whether a compact list is collapsed, its order, and the sidebar beside it, which takes the
   * overdue entry to the date's mark while it is open.
   *
   * @returns The calendar
   */
  private _todoCalendar(): TodoCalendar {
    const view = this.effectiveView;
    const config = this.effectiveConfig;
    const range = this._pageRange(this._pageShown);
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
      view === 'list' && !this._listLanes() ? [] : this._shownLanes.map((lane) => lane.key);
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
      latestFirst: this._listsLatestFirst,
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
    this._openPopover({
      mode: 'event',
      todo: session,
      todoAboveDay: root instanceof ShadowRoot && root.host instanceof DayPanel.DayPanel,
      calendarId: '',
      calendars: [],
      canEdit: false,
      canDelete: false,
      anchor: origin,
      updated: () => undefined,
    });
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
  private _sidebarWidthKey?: string;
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

  /** What the to-do surfaces last said in the card's status region (`TodoStructure.status`). */
  private _todoStatus: string | Text = '';

  /** This card as the to-do surfaces reach it. */
  private readonly _todoHost: TodoHost = this._makeTodoHost();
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
   * Whom the card's to-dos can be assigned to (backlog items 817, 821): every profile, once each,
   * in profile order, its id the token, and every list where the card has two or more. The same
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
    const namable = profiles.filter((profile) => !Profiles.isUnnamable(profile, config!));
    const named = namable.map((profile) => {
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
        ...(profile.person !== undefined && { person: profile.person }),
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

  /** Whether storage holds the lists this card hides, as `_hiddenMatchesStorage` its calendars. */
  private _listsMatchStorage = true;

  /**
   * The view this device picked with the toolbar's switcher, or null to follow `view`.
   * Never the configured view itself: choosing that clears the choice.
   */
  private _viewChoice: Types.EffectiveView | null = null;

  /**
   * The calendars this device hid with the legend, by entity id; only ever calendars the legend
   * lists (`legendCalendarIds`). Replaced rather than changed in place, so the memo keyed on it
   * (`_shownEvents`) notices every change.
   */
  private _hiddenCalendars: ReadonlySet<string> = NO_HIDDEN_CALENDARS;

  /**
   * Whether `localStorage` holds `_hiddenCalendars` as this card last read or wrote it. False
   * once a write was refused, when the set lives in this page only: catching up with the
   * storage then would show calendars someone hid here (`_resyncHiddenCalendars`).
   */
  private _hiddenMatchesStorage = false;

  /**
   * Where a refresh someone asked for stands (`_requestRefresh`): `idle` when none is under
   * way, and then the button and the corner spinner follow `isLoading` alone.
   */
  private _refreshPhase: Toolbar.RefreshPhase = 'idle';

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
   * Set for a moment after a press on home brought the card back, while home shows a filled
   * house (`_pressHome`); the timer that clears it.
   */
  private _homeConfirming = false;

  private _homeConfirmTimer: ReturnType<typeof setTimeout> | undefined;

  /**
   * A refresh someone asked for whose load another replaced before it answered, waiting for
   * that load to end before it shows how it went (`_requestRefresh`).
   */
  private _refreshAwaitsLoad: { ticket: number; startedAt: number } | null = null;

  /** The setup as a viewer who sees no list meets it (`_viewerSetup`), and the one it was made from. */
  private _unreachableSetup?: { from: TodoConfig.TodoSetup; setup: TodoConfig.TodoSetup };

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

  /** The lists that make a lane their own (`_laneLists`), and what they were read from. */
  private _laneListsCache?: {
    config: Types.Config;
    source: unknown;
    lists: NonNullable<Types.Config['todo_lists']>;
  };

  /** The configuration widths are fitted against (`_fitConfig`), and what it was made from. */
  private _fitConfigCache: {
    config: Types.Config;
    visibility: Visibility.EntryVerdicts;
    fitted: Types.Config;
  } | null = null;

  /** The legend's hidden set with the lists taken off empty (`_laneHiddenIds`), and its parts. */
  private _laneHiddenCache: {
    hidden: ReadonlySet<string>;
    veiled: ReadonlySet<string>;
    ids: ReadonlySet<string>;
  } | null = null;

  /** The lanes the layout on screen draws (`_shownLanes`), and what they were found from. */
  private _shownLanesCache: {
    config: Types.Config;
    view: Types.EffectiveView;
    visibility: Visibility.EntryVerdicts;
    hidden: ReadonlySet<string>;
    lanes: ReadonlyArray<Lanes.Lane>;
  } | null = null;

  /**
   * How the list drew its lanes last (`_listLaneMode`), which its next fit holds against, as a
   * day-column view's holds against its columns on screen.
   */
  private _listLaneModeDrawn: ViewConfig.ListLaneMode | null = null;

  /** How the list draws its lanes (`_listLaneMode`), and what that was decided from. */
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
   * given in `em` or `calc()` (`_measureListDateColumn`).
   */
  private _listDateColumn: { config: Types.Config; px: number } | null = null;

  /** The date column `_measureListDateColumn` watches for a change of size, and its observer. */
  private _dateColumnWatched: HTMLElement | null = null;
  private _dateColumnObserver: ResizeObserver | null = null;

  /** The events area whose sideways scroll the card watches while a list's lanes scroll. */
  private _laneScrollArea: HTMLElement | null = null;

  /** `events` without the hidden calendars' and hidden entries', and what it was filtered from. */
  private _shownEventsCache: {
    events: Types.CalendarEventData[];
    hidden: ReadonlySet<string>;
    visibility: Visibility.EntryVerdicts;
    shown: Types.CalendarEventData[];
  } | null = null;

  /**
   * What the entries' visibility conditions decide now (`_refreshVisibility`): the entries they
   * hide, and the calendars all of whose entries they hide, which the card treats as though they
   * were not on it. Judged again before every update, and replaced only when the answer changes,
   * so the memos keyed on it keep their hits.
   */
  private _visibility: Visibility.EntryVerdicts = Visibility.NO_VERDICTS;

  /** Whether the update under way judged the conditions differently from the one before. */
  private _visibilityChanged = false;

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
   * Set once the legend's chips did not all fit in the heading row: what they were drawn with,
   * and the card width from which they fit again. See `_syncLegendFit`.
   */
  private _legendFold: { signature: string; unfoldAtPx: number } | null = null;

  /**
   * Set while the legend's chips scroll in a strip rather than fit or fold: what they were drawn
   * with, as `_legendFold` keeps it. See `_syncLegendFit`.
   */
  private _legendStrip: string | null = null;

  /** The strip's listeners, handed to the legend while its chips scroll (`chip-strip.ts`). */
  private readonly _chipStrip = new ChipStrip.ChipStrip();

  /**
   * What the filter's Only shows on this device (backlog item 823): a chip's key, the key of Not
   * assigned (`ViewChoice.ONLY_UNASSIGNED`), or null for everyone the chips show. A selection of its
   * own beside `_hiddenCalendars`, which it never changes, so leaving it brings the chips back as
   * they were. Read and written beside them (`ViewChoice.readOnlyChoice`), reset with them, and
   * taken up from another card or tab as they are. Read through `_onlyActive`, which drops one the
   * card no longer offers.
   */
  private _only: string | null = null;

  /** What Only last said in its picker's status region, after a press there. */
  private _onlyStatus = '';

  /** The hidden set Only makes for a key (`_onlyHidden`), and what it was made from. */
  private _onlyHiddenMemo?: {
    readonly key: string;
    readonly from: unknown;
    readonly setup: unknown;
    readonly frame: unknown;
    readonly hidden: ReadonlySet<string>;
  };

  /** The hidden set the card draws from (`_drawnHidden`), and the set it was made from. */
  private _drawnHiddenMemo?: {
    readonly hidden: ReadonlySet<string>;
    readonly only: string | null;
    readonly drawn: ReadonlySet<string>;
  };

  /** The people filter `_peopleFilter` last handed over, and its key. */
  private _peopleFilterMemo?: { readonly key: string; readonly filter: TodoPeopleFilter };

  /**
   * The people whose split the viewer opened or closed in the filter's menu, by calendar id; one
   * not here is open while partly shown (`renderLegendButton`). Kept while the card lives.
   */
  private _legendOpened: ReadonlyMap<string, boolean> = new Map();

  /**
   * The card width the legend's fold is judged at. Kept apart from `_toolbarWidthPx` and
   * moved only by the legend's own pass, a frame after a resize, so a render the resize
   * observer causes never folds or unfolds the legend: that changes the card's height, and a
   * height changed while the browser delivers resize observations is reported as an error.
   */
  private _legendWidthPx: number | null = null;

  /**
   * The card width at which the legend last unfolded, until a measurement at that width
   * confirms the chips fit. A fold that follows before then folds from wider than this, so a
   * lane that itself narrows the card cannot fold and unfold for good: drawing it can make the
   * page tall enough for a scrollbar, which narrows the card under the chips it just drew.
   */
  private _legendUnfoldedAtPx: number | null = null;

  private _legendFitRaf: number | null = null;

  /**
   * What of the legend held focus as the coming render began: a chip, by its calendar's id, or
   * the filter's button (`_handFocusFromChips`).
   */
  private _chipFocusBefore: { chip: string } | 'button' | null = null;

  /**
   * The chip whose focus the filter's button took when the chips folded, kept while the button
   * holds focus, so unfolding hands focus back to that chip.
   */
  private _chipFoldedFrom: string | null = null;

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
   * The view switcher's form that held focus as the coming render began, a segment or the
   * collapsed switcher's button, which the other form takes over where that render swaps them
   * (`_handFocusAcrossSwitcher`).
   */
  private _switcherFocusBefore: 'segment' | 'pill' | null = null;

  /**
   * Whether the card's tap held focus as the coming render began, on the card itself or on the
   * control standing in for it (`_tapControl`), which `_keepTapFocus` hands to whichever of the
   * two that render draws.
   */
  private _tapFocusBefore: 'card' | 'control' | null = null;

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
  private _searchRingGridDay: { column: number; day: Date } | null = null;

  /**
   * Whether the render just made holds the event a pick rings in a narrow month's list the card
   * has not fitted yet, which may list it or leave it behind "+N more": the ring waits for the fit
   * (`_syncSearchRing`).
   */
  private _searchRingPending = false;

  /**
   * The day a narrow month's Day List was last drawn for and the rows it drew, undefined before the
   * card had fitted it: what a to-do search's reveal waits on (`_openSearchPanel`).
   */
  private _monthListShownDrawn: { day: string; shown: number | undefined } | null = null;

  /**
   * Whether no search panel is open or closing, and Home Assistant has had its moment to put
   * focus back on the magnifier: only then may a ringed event take focus, which that would move
   * back otherwise.
   */
  private _searchPanelGone = true;

  /** The to-do a search picked, revealed once the panel has gone (`_searchGone`). */
  private _searchTodoPick: Search.SearchRow | null = null;

  /**
   * How `handleAction` runs the actions only the card knows, for one press.
   *
   * @param context - Where the press landed, which `add-event` starts the new event on; none
   *   for a press with no day under it, such as the keyboard on the card
   * @param origin - Where the press was, for the cue while the dialog loads
   * @param overlayDay - The day the press landed on, which `overlay` opens the card full size on
   *   (`_overlayDayAt`); none where it landed on no day, which opens on the date in view
   * @param form - The form `add-event` opens: a press on the card's, or a toolbar button's own
   * @returns The callbacks
   */
  private _cardActions(
    context?: Activation.DayHit | null,
    origin?: Feedback.PressOrigin,
    overlayDay?: number | null,
    form: AddForm = 'press',
  ): Actions.CardActionCallbacks {
    return {
      expand: () => this.toggleExpanded(),
      refresh: () => this._requestRefresh(),
      addEvent: () => {
        if (!this._addTodoInLane(context ?? undefined, origin)) {
          this._addEventAt(context ?? undefined, origin, undefined, form);
        }
      },
      reset: () => this._resetFromAction(),
      overlay: () => this._openOverlay(origin, overlayDay ?? undefined),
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
   * First day of the page the date navigation asked for, as `YYYY-MM-DD`, or null for home:
   * the window the card is configured to open with.
   *
   * A day every layout reads alike: List, Columns and Grid start on it, and Month draws the weeks
   * of the month holding it, so a layout switch that keeps it keeps the load as well.
   *
   * Never stored anywhere: a reload, any change to the configuration and the start of editing
   * all bring the card home. A fixed day rather than a distance from home, so a page stays on
   * its dates at midnight while home moves on.
   */
  private _pageRequested: string | null = null;

  /**
   * First day of the page whose events `events` holds, or null for home.
   *
   * Lags `_pageRequested` while a page loads: the days on screen stay those of the page the
   * events belong to, dimmed, rather than drawing one window's events under another's dates.
   */
  private _pageShown: string | null = null;

  /**
   * The day, `YYYY-MM-DD`, that anchors a page opened by a layout switch or on the weekly
   * paging path. Width changes may recut the page around it (`_refitPage`). The heading's
   * selection can travel between layouts without changing the existing resize anchor.
   */
  private _carriedDay: string | null = null;

  /**
   * The window the events in `events` were loaded for, or null before any load has put events
   * there.
   *
   * Lags the configuration while a wider load is out, as `_pageShown` lags a page: raising
   * `days_to_show` past the days loaded keeps the days on screen those the events cover, rather
   * than adding days that read as empty before anything has been asked about them. A complete
   * load moves it, failures included, since the card names a calendar that failed. A partial one
   * (`_schedulePartialCommit`) moves it only for a window starting elsewhere, such as the next
   * month: it has not heard from every calendar yet, but measured against the window before, a
   * page would draw only the days the two share.
   */
  private _loadedWindowShown: LoadedWindow | null = null;

  /** The configuration each page is loaded with, for one configuration, day and first weekday. */
  private _loadConfigs: {
    config: Types.Config;
    key: string;
    pages: Map<string, Types.Config>;
  } | null = null;

  /** The configuration a page is drawn and fetched with, per page, for one configuration. */
  private _pageConfigs: { config: Types.Config; pages: Map<string, Types.Config> } | null = null;

  /**
   * Set when a calendar changed while the card was away from home: home's cached events may
   * predate the change, and nothing refreshes them meanwhile, so the way home fetches.
   */
  private _homeStale = false;

  /** First day of the configured window, for the local day and options it was resolved for. */
  private _homeWindowCache: { key: string; start: Date } | null = null;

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
   * Enables temporary layout switching only in the paired editor preview.
   *
   * @param enabled - Whether the paired editor allows switching
   */
  setLayoutPreviewSwitching(enabled: boolean): void {
    if ((enabled && !(this.preview && this.editMode)) || this._previewSwitching === enabled) return;
    this._previewSwitching = enabled;
    if (!enabled) this._setPreviewChoice(undefined);
    this.requestUpdate();
  }

  private get _previewCanSwitch(): boolean {
    return this.preview && this.editMode && this._previewSwitching;
  }

  private get _previewLayout(): Types.EffectiveView {
    const choice = this._previewChoice;
    return choice && choice !== 'todos' ? choice : this.config.view;
  }

  private _setPreviewChoice(choice: Types.SwitcherEntry | undefined): void {
    if (choice === this._previewChoice) return;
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

  /**
   * Minutes a later event must start below an earlier one for the grid's cascade to draw
   * it on top, for the scale this card is drawn at, by the `text_scale` of the event drawn
   * over. The floor until a render has been measured; see `_syncCascadeThreshold`.
   */
  private _cascadeThresholds: CascadeThreshold.CascadeThresholds = new Map([
    [1, CascadeThreshold.CASCADE_THRESHOLD_FLOOR_MIN],
  ]);

  /**
   * Share of a day column the grid's `+N` strip prefers, as a percentage. `Infinity` until a
   * strip on screen has been measured, which leaves it as wide as its bounds allow; see
   * `_syncOverflowStrip`.
   */
  private _overflowStripPct = Infinity;

  /**
   * Lines that fit under a month day's date, as last measured off a rendered row; the default
   * until a first measurement. See `_syncMonthCapacity`.
   */
  private _monthCapacity = MonthRender.MONTH_LINE_CAPACITY_DEFAULT;

  /**
   * Lines a month event set at each `text_scale` takes, as last measured off the month's probes;
   * none until a first measurement, which `MonthRender.monthLinesOf` estimates. See
   * `_syncMonthCapacity`.
   */
  private _monthScaleLines: MonthRender.MonthScaleLines = new Map();

  /**
   * Whether a month draws its narrow form, decided from the card's width with a band either
   * side of `min_day_width` (`_syncMonthForm`); the wide form until the card has been measured.
   */
  private _monthNarrow = false;

  /** The card's width the month's form was last decided at, or null before it was measured. */
  private _monthWidthPx: number | null = null;

  /**
   * The day Month lists after a narrow-day press, search or ordinary layout switch. Only an
   * explicit heading selection can also mark Wide Month.
   */
  private _monthSelection: MonthDay.MonthSelection | null = null;
  /** The heading pick while its page holds it; it may mark Month or travel to the next layout. */
  private _headingSelection: MonthDay.MonthSelection | null = null;
  private _datePicker?: { close: () => void; current: () => boolean };

  /**
   * How many of the selected day's events a narrow month's list draws, as last fitted to its room
   * (`_syncMonthListFit`), and the day they were fitted for. The list draws them on that day alone;
   * on any other it draws "+N more" alone until the card has fitted it.
   */
  private _monthListFit: { readonly day: string; readonly shown: number } | null = null;

  /**
   * The day a narrow month's list was drawn for in the render just made, `YYYY-MM-DD`, and how
   * many events it holds; null where no list is drawn. What `_syncMonthListFit` fits.
   */
  private _monthListDrawn: { readonly day: string; readonly count: number } | null = null;

  /**
   * Watches what a narrow month's list is fitted from, the staged rows and the rows' box, for a
   * change of size, as a font loading, a width that changes the rows or a card that changes height
   * makes, and fits the list again from its callback (`_watchMonthList`).
   */
  private _monthListWatch: ResizeObserver | null = null;

  /** What it watches, as last drawn. */
  private _monthListWatched: ReadonlyArray<Element> = [];

  /**
   * Whether a narrow month's list that grows under a cap listens for the viewport's resize
   * (`_watchMonthList`), which moves a cap in a viewport unit without resizing anything else.
   */
  private _monthListViewportWatched = false;

  /** Fits a growing narrow month's list again when the viewport resizes. */
  private readonly _onMonthListViewport = (): void => this._syncMonthListFit();

  /**
   * The heights of a narrow month's "+N more" and "No events" last read, in the card's own
   * pixels, for the least the list may be (`MonthListFit.measureMonthListMin`).
   */
  private readonly _monthListParts: { more: number | null; empty: number | null } = {
    more: null,
    empty: null,
  };

  /**
   * How many of the selected day's events a narrow month's list that scrolls has below what it
   * shows, as last counted (`_countMonthListBelow`), and the day they were counted for: what its
   * "+N more" pill says. Null until a list that scrolls has been counted.
   */
  private _monthListBelow: { readonly day: string; readonly count: number } | null = null;

  /** The day a narrow month's list that scrolls was last drawn for, which it scrolls back to the top on leaving. */
  private _monthListScrolledDay: string | null = null;

  /**
   * The row or "+N more" of a narrow month's list that had focus as the update began, which a
   * new fit can take away (`_keepMonthListFocus`), and the day the list was drawn for then.
   */
  private _monthListFocus: { readonly part: HTMLElement; readonly day: string | null } | null =
    null;

  /**
   * Watches a wide month's three probes, which change size when a font loads or a theme changes
   * one, so the floors and the line capacity follow (`_watchMonthProbes`).
   */
  private _monthProbeWatch: ResizeObserver | null = null;

  /** The probes it watches, as last drawn. */
  private _monthProbes: ReadonlyArray<HTMLElement> = [];

  /** Whether the day panel open was opened from a narrow month, whose form it goes with. */
  private _dayPanelNarrow = false;

  /** The open day panel, while one is (`_openDayPanel`). */
  private _dayPanel: DayPanel.DayPanelHandle | null = null;

  /**
   * The day, `YYYY-MM-DD`, whose cell is a month's one tab stop once the keyboard, a tap, a pick
   * or a view switch (`_openOnDate`) has put it there, while it is among the rows drawn; see
   * `_monthTabStop`.
   */
  private _monthFocusDay: string | null = null;

  /**
   * Whether focus goes to the month's tab stop once the page holding it is drawn: a key moved it,
   * maybe onto another page (`_moveMonthFocus`). Any other page asked for ends it.
   */
  private _monthFocusPending = false;

  /**
   * Whether the month's form changed while a part of it held focus, so the render drawing the new
   * form gives focus to the cell of the day that part belonged to (`_keepMonthFormFocus`).
   */
  private _monthFormFocus = false;

  private _gridScaleRaf: number | null = null;

  private _resizeObserver: ResizeObserver | null = null;
  /** Watches the rows pinned over a scrolling events area, and the area (`_syncHeadPin`). */
  private _headPinObserver: ResizeObserver | null = null;
  private _headPinWatched: HeadPinParts | null = null;
  /** The day headers a column view's pin also watches, while a day draws an overdue entry. */
  private _headPinHeaders = new Set<Element>();
  private _gridDisclosureObserver: ResizeObserver | null = null;
  private _gridDisclosureRaf: number | null = null;
  private _gridDisclosureReleaseRaf: number | null = null;
  private _gridDisclosureTargets = new Map<Element, HTMLElement>();
  private _gridDisclosureDirty = new Set<HTMLElement>();
  private _gridDisclosureMutations: MutationObserver | null = null;
  private _gridDisclosureAssetsCleanup: (() => void) | null = null;
  /**
   * Last size delivered for each disclosure target.
   *
   * Apply temporarily changes layout while suppression is armed. An unchanged notification
   * is therefore self-generated and safe to ignore, but a real resize during those two
   * frames must still schedule another fit pass or the old withdrawal becomes permanent.
   */
  private _gridDisclosureObservedSizes = new WeakMap<Element, { width: number; height: number }>();
  /**
   * When true, unchanged ResizeObserver callbacks for grid disclosure are ignored.
   *
   * `_applyGridDisclosureSafety` always restores then may re-hide detail rows, which
   * reflows observed title/block nodes and would otherwise re-schedule apply from its
   * own layout. A notification carrying a genuinely new target size still gets through,
   * because ResizeObserver will not repeat it after suppression clears. Generation bumps
   * invalidate pending double-rAF clears after stop or a newer apply.
   */
  private _gridDisclosureSuppressRo = false;
  private _gridDisclosureSuppressGeneration = 0;
  /**
   * Cancels `document.fonts` work armed while grid disclosure is active.
   *
   * Drops the `loadingdone` listener and marks the `fonts.ready` callback inactive so a
   * late promise resolve cannot schedule disclosure after stop.
   */
  private _gridDisclosureFontsCleanup: (() => void) | null = null;

  /**
   * Repaint timer for the grid's now line, and the local day it last painted.
   *
   * Only ever running in grid view. The line is the only thing on the card that goes
   * stale purely with the passage of time — everything else changes when `hass` does.
   */
  private _nowLineTimerId: number | null = null;

  private _nowLineDayKey: string | null = null;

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
   * One-shot timer for the next time the card draws something different with nothing else
   * changing, and the instant it is set for; see `_nextClockRepaint`.
   *
   * Every unrelated `hass` update used to repaint the card, and that is what kept a countdown,
   * a progress bar and the marks of today moving. The card skips those renders now
   * (`shouldUpdate`), so this repaints in their place.
   */
  private _clockTimerId: number | null = null;

  private _clockTimerAt: number | null = null;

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
   * retires an all-day one, held in list and column view and in a grid without its now line,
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
  private _titleScrollRaf: number | null = null;
  private _titleScrollFontsCleanup: (() => void) | null = null;
  private _titleMotion: TitleMotionController | null = null;

  /**
   * Observers and pending work for fitting the time to titles that wrap beside it; see
   * `_syncTitleFits`.
   */
  private _titleFitObserver: ResizeObserver | null = null;
  private _titleFitMutations: MutationObserver | null = null;
  private _titleFitRaf: number | null = null;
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
    return EventUtils.groupEventsByDay(
      this._shownEvents,
      this.effectiveConfig,
      this.isExpanded,
      this.effectiveLanguage,
      this.effectiveView,
      this.hass,
    );
  }

  /**
   * The calendars the legend hides now: none while the card is being edited, which shows
   * the card as configured, or while it has no legend. Under Only (backlog item 823), everything
   * but what Only shows (`_onlyHidden`); the chips' own choices stay in `_hiddenCalendars`.
   */
  private get _activeHiddenCalendars(): ReadonlySet<string> {
    if (!this._wantsLegend || this._isBeingEdited) return NO_HIDDEN_CALENDARS;
    const only = this._onlyActive;
    return only === null ? this._hiddenCalendars : this._onlyHidden(only);
  }

  /**
   * The chips' own choices now, as `_activeHiddenCalendars` reads them without Only: what the
   * full-size card starts from, beside Only itself.
   */
  private get _activeChipChoices(): ReadonlySet<string> {
    return this._wantsLegend && !this._isBeingEdited ? this._hiddenCalendars : NO_HIDDEN_CALENDARS;
  }

  /**
   * What the card draws its lanes and to-dos from: `_activeHiddenCalendars`, less every list while
   * Only reads assignments (`_onlyReadsLists`): its rule decides each to-do (`todos/only.ts`, DESIGN
   * A4), a list that keeps no notes included, whose to-dos are nobody's and so its own profile's.
   * The same set where Only reads none, and the same object while neither moved.
   */
  private get _drawnHidden(): ReadonlySet<string> {
    const hidden = this._activeHiddenCalendars;
    const only = this._onlyActive;
    if (only === null || !this._onlyReadsLists(only)) return hidden;
    const memo = this._drawnHiddenMemo;
    if (memo?.hidden === hidden && memo.only === only) return memo.drawn;
    const drawn = new Set([...hidden].filter((id) => !this._todoSetup.lists.includes(id)));
    this._drawnHiddenMemo = { hidden, only, drawn };
    return drawn;
  }

  /**
   * Whether the card offers Only (backlog items 823, 821): on a card with a legend, to-do lists and
   * two or more profiles, where it shows what chips cannot (Assigned To, Not assigned). A card of
   * calendars alone keeps its strip and menu as they were, and so does a card of plain lists, which
   * draws no filter to choose Only in (`_plainListsCard`).
   */
  private get _wantsOnly(): boolean {
    return (
      this._wantsLegend &&
      this._todoSetup.lists.length > 0 &&
      (this.config._profiles?.profiles.length ?? 0) > 1 &&
      !this._plainListsCard
    );
  }

  /**
   * Whether the card is lists alone, each profile one list and no one else: what an older card of
   * lists upgrades to. It draws no filter, as such a card drew none: the sidebar's own blocks
   * already show them. A profile that groups lists, links a person, or holds none (someone to-dos
   * are assigned to) needs one.
   */
  private get _plainListsCard(): boolean {
    return (
      this._todoSetup.kind === 'todo-only' &&
      (this.config._profiles?.profiles.every(
        (profile) => profile.lists.length === 1 && profile.person === undefined,
      ) ??
        false)
    );
  }

  /**
   * What Only shows now: its choice where the card offers Only and the choice is still one it
   * offers; null for everyone, and always while the card is edited.
   */
  private get _onlyActive(): string | null {
    const only = this._only;
    if (only === null || this._isBeingEdited || !this._wantsOnly) return null;
    if (only === ViewChoice.ONLY_UNASSIGNED) return this._offersUnassigned ? only : null;
    // Only a chip the filter draws for this viewer: one its conditions took away shows everyone.
    if (this._legendCalendarIds().includes(only)) return only;
    // A profile whose lists are all it holds has a chip of theirs, keyed as the profile.
    const identity = Profiles.profileOfKey(only, this.config);
    const gone = this._goneIds;
    const lists = Object.entries(this.config._profiles?.lists ?? {});
    return identity !== undefined &&
      identity.show_in_legend !== false &&
      lists.some(([list, look]) => look.owner === identity.id && !gone.has(list))
      ? only
      : null;
  }

  /**
   * Whether Only's picker offers Not assigned, the to-dos nobody took: on a card that assigns to-dos
   * to its profiles, which has two or more and a list that takes assignees.
   */
  private get _offersUnassigned(): boolean {
    const config = this.config;
    if (Helpers.isConfigBlock(config.todos) && config.todos.assignees === false) return false;
    const lists = this._todoSetup.lists;
    return lists.length > 0 && lists.some((id) => this._todoRoster().takesAssignees(id));
  }

  /**
   * Whether Only reads to-dos assigned to someone, or nobody, from the lists that take assignees:
   * Only a person, and Not assigned, on a card that assigns.
   *
   * @param only - What Only shows
   * @returns True where it does
   */
  private _onlyReadsLists(only: string): boolean {
    if (!this._offersUnassigned) return false;
    if (only === ViewChoice.ONLY_UNASSIGNED) return true;
    return Profiles.profileOfKey(only, this.config) !== undefined;
  }

  /**
   * What a chip shows and hides: its key, and the lists under its profile, as the legend draws
   * them.
   *
   * @param key - A chip's key
   * @returns The ids it holds
   */
  private _chipMembers(key: string): Set<string> {
    const members = new Set([key]);
    const projection = this.config._profiles;
    if (Profiles.isProfileUnit(key)) {
      const id = key.slice(Profiles.PROFILE_PREFIX.length);
      for (const list of this._todoSetup.lists) {
        if (projection?.lists[list]?.owner === id) members.add(list);
      }
    }
    return members;
  }

  /**
   * What the filter hides under Only (backlog item 823): every calendar, list and person but those
   * its chip holds, whether or not the filter lists them, so a calendar left out of it hides too.
   * Not assigned holds none. The same set while the key and the configuration stay.
   *
   * @param only - What Only shows
   * @returns The ids hidden
   */
  private _onlyHidden(only: string): ReadonlySet<string> {
    const memo = this._onlyHiddenMemo;
    const frame = this.overlayFrame?.todos?.lists;
    if (
      memo?.key === only &&
      memo.from === this.config &&
      memo.setup === this._todoSetup &&
      memo.frame === frame
    ) {
      return memo.hidden;
    }
    const members =
      only === ViewChoice.ONLY_UNASSIGNED ? new Set<string>() : this._chipMembers(only);
    const every = [
      ...Profiles.filterUnits(this.config.entities).map((unit) => unit.key),
      ...this._todoSetup.lists,
      // A profile whose lists are all it holds: its chip is theirs.
      ...Object.values(this.config._profiles?.lists ?? {}).map((look) =>
        Profiles.profileKey(look.owner),
      ),
      ...this._sourcelessPeople(),
    ];
    const hidden = new Set(every.filter((id) => !members.has(id)));
    this._onlyHiddenMemo = {
      key: only,
      from: this.config,
      setup: this._todoSetup,
      frame,
      hidden,
    };
    return hidden;
  }

  /**
   * The chips of the profiles that hold no calendar or list (concept §9): one each, on a card whose
   * lists take assignees, so a café's staff can be shown and hidden as everyone else is. Never one
   * left out with `show_in_legend: false`, or on a card that turns assigning off.
   *
   * @returns Their keys, in order
   */
  private _sourcelessPeople(): string[] {
    const projection = this.config._profiles;
    if (!projection) return [];
    const todos = this.config.todos;
    if (Helpers.isConfigBlock(todos) && todos.assignees === false) return [];
    const lists = this._todoSetup.lists;
    if (lists.length === 0 || !lists.some((id) => this._todoRoster().takesAssignees(id))) return [];
    return projection.profiles
      .filter(
        (profile) =>
          profile.calendars.length === 0 &&
          profile.lists.length === 0 &&
          profile.show_in_legend !== false,
      )
      .map((profile) => Profiles.profileKey(profile.id));
  }

  /**
   * Whose to-dos the filter shows (backlog item 823), for `todos.js`: the people whose chips are
   * off, by token, a person used by two identities off only while both are; and under Only, the
   * lists it shows whole and whose to-dos it shows from the rest. Undefined on a card without
   * people, while the filter hides none of them and Only is off, and while the card is edited. The
   * same object while it stays the same, so the model's filtered rows keep their memo.
   *
   * @returns The filter, or undefined
   */
  private _peopleFilter(): TodoPeopleFilter | undefined {
    if (!this._wantsLegend || this._isBeingEdited) return undefined;
    const projection = this.config._profiles;
    if (!projection) return undefined;
    const only = this._onlyActive;
    let filter: TodoPeopleFilter | undefined;
    if (only !== null) {
      const members = this._chipMembers(only);
      const whole = new Set(
        only === ViewChoice.ONLY_UNASSIGNED
          ? []
          : this._todoSetup.lists.filter((id) => members.has(id)),
      );
      const profile = Profiles.profileOfKey(only, this.config);
      // Every profile's Only names its lists and its token, whether or not the card assigns, so
      // one predicate reads both (`todos/only.ts`).
      filter = {
        off: NO_HIDDEN_CALENDARS,
        only: {
          whole,
          ...(profile !== undefined && { assignedTo: profile.id }),
          ...(only === ViewChoice.ONLY_UNASSIGNED && { unassigned: true }),
        },
      };
    } else {
      const hidden = this._hiddenCalendars;
      const listed = new Set(this._filterIds);
      const off: string[] = [];
      for (const profile of projection.profiles) {
        // Off while everything their chip holds is off: their calendars and lists, or a chip of
        // lists alone, its lists. A chip the filter does not list is never off.
        const members = [...this._chipMembers(Profiles.profileKey(profile.id))].filter((id) =>
          listed.has(id),
        );
        if (members.length > 0 && members.every((id) => hidden.has(id))) off.push(profile.id);
      }
      if (off.length > 0) filter = { off: new Set(off) };
    }
    if (filter === undefined) {
      this._peopleFilterMemo = undefined;
      return undefined;
    }
    const chosen = filter.only;
    const key = JSON.stringify([
      [...filter.off],
      chosen && [[...chosen.whole], chosen.assignedTo ?? '', chosen.unassigned === true],
    ]);
    if (this._peopleFilterMemo?.key === key) return this._peopleFilterMemo.filter;
    this._peopleFilterMemo = { key, filter };
    return filter;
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
    const hidden = this._activeHiddenCalendars;
    const visibility = this._visibility;
    if (hidden.size === 0 && visibility.hidden.size === 0) return this.events;

    const cache = this._shownEventsCache;
    if (
      cache &&
      cache.events === this.events &&
      cache.hidden === hidden &&
      cache.visibility === visibility
    ) {
      return cache.shown;
    }

    const shown = this.events.filter((event) => this._eventShown(event, hidden));
    this._shownEventsCache = { events: this.events, hidden, visibility, shown };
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
    hidden: ReadonlySet<string> = this._activeHiddenCalendars,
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
    this._visibilityChanged = !Visibility.sameVerdicts(next, this._visibility);
    if (this._visibilityChanged) {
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
   * Individual filter keys that are not hidden by visibility conditions.
   *
   * @param ids - Profile, calendar, list or source keys
   * @param split - Individual sources for each split profile
   * @returns The visible keys
   */
  private _visibleFilterKeys(
    ids: Iterable<string>,
    split: ReadonlyMap<string, readonly string[]>,
  ): string[] {
    const gone = this._goneIds;
    return [...ids].flatMap((id) => (split.get(id) ?? [id]).filter((key) => !gone.has(key)));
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
   * (`_laneLists`), so the fit counts the lanes `_shownLanes` draws. The card's own configuration
   * wherever no layout asks for lanes, or no condition hides an entry and the card has no list, so
   * the fit of such a card reads exactly what it always did.
   */
  private get _fitConfig(): Types.Config {
    const config = this.config;
    const visibility = this._visibility;
    if (!ViewConfig.asksForLanes(config)) return config;
    const lists = this._laneLists(config);
    if (visibility === Visibility.NO_VERDICTS && lists === config.todo_lists) return config;

    const cache = this._fitConfigCache;
    if (cache && cache.config === config && cache.visibility === visibility) return cache.fitted;

    const fitted = {
      ...config,
      entities:
        visibility.hidden.size === 0
          ? config.entities
          : config.entities.filter((entry) => !Visibility.configEntryHidden(entry, visibility)),
      todo_lists: shownLaneLists(lists, visibility.lists),
    };
    this._fitConfigCache = { config, visibility, fitted };
    return fitted;
  }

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
  private _laneLists(config: Types.Config): Types.Config['todo_lists'] {
    const source =
      this._todoSetup.kind === 'none'
        ? undefined
        : (this.overlayFrame?.todos?.lists ?? config.todo_lists);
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
   * The lanes the layout on screen draws, in order (`lanes`): those of the entries shown to this
   * viewer, less those whose every calendar the calendar filter hides. None where the layout
   * draws none.
   */
  private get _shownLanes(): ReadonlyArray<Lanes.Lane> {
    const config = this.effectiveConfig;
    const view = this.effectiveView;
    if (!Lanes.lanesOn(config, view)) return NO_LANES;

    const visibility = this._visibility;
    const hidden = this._laneHiddenIds;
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

    const entities =
      visibility.hidden.size === 0
        ? config.entities
        : config.entities.filter((entry) => !Visibility.configEntryHidden(entry, visibility));
    const lanes = Lanes.shownLanes(
      Lanes.laneUniverse(
        {
          ...config,
          entities,
          todo_lists: shownLaneLists(this._laneLists(config), visibility.lists),
        },
        view,
      ),
      hidden,
      this._identityLaneLists(visibility.lists),
    );
    this._shownLanesCache = { config, view, visibility, hidden, lanes };
    return lanes;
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
    const projection = this.config._profiles;
    if (projection === undefined || this._todoSetup.kind === 'none') return undefined;
    // Read as `normalizeTodoLists` reads it: the first entry naming a list decides.
    const lanes = new Map<string, string[]>();
    const seen = new Set<string>();
    for (const item of [this.config.todo_lists ?? []].flat()) {
      const entry = typeof item === 'string' ? { entity: item } : item;
      const id = entry?.entity;
      if (typeof id !== 'string' || seen.has(id)) continue;
      seen.add(id);
      const key = typeof entry.lane === 'string' ? entry.lane : undefined;
      if (key === undefined || entry.show_in_calendar === false || gone.has(id)) continue;
      if (projection.lists[id] === undefined || !this._todoSetup.lists.includes(id)) continue;
      lanes.set(key, [...(lanes.get(key) ?? []), id]);
    }
    return lanes;
  }

  /**
   * What the lanes drawn leave out: the calendars and lists the legend hides, and the lists
   * `hide_when_empty` takes off while they hold no open to-do (#1365), so a lane of an empty
   * list's own takes no room. The legend's own set where no list is taken off, which a card
   * without lists always is, and the same set while neither moved.
   */
  private get _laneHiddenIds(): ReadonlySet<string> {
    const hidden = this._drawnHidden;
    const veiled = this._todos?.veiledLists?.(this._todoHost, this.effectiveView);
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
  private _laneHeads(lanes: ReadonlyArray<Lanes.Lane>): LaneRender.LaneHead[] {
    const listed = lanes.some((lane) => lane.lists);
    const lists = listed
      ? new Map((this._todos?.chrome?.(this._todoHost).lists ?? []).map((list) => [list.id, list]))
      : undefined;
    // A list `hide_when_empty` takes off (#1365) names and colors no lane it shares with another.
    const veiled = listed
      ? this._todos?.veiledLists?.(this._todoHost, this.effectiveView)
      : undefined;
    const heads = veiled?.size
      ? lanes.map((lane) =>
          lane.lists ? { ...lane, lists: lane.lists.filter((id) => !veiled.has(id)) } : lane,
        )
      : lanes;
    return LaneRender.laneHeads(
      heads,
      this.effectiveConfig,
      this.safeHass,
      lists,
      this.effectiveLanguage,
    );
  }

  /**
   * Which of the lanes drawn holds the new event, or the event a press moves: the lane the press
   * was in while it holds the event's calendar, else the first lane that does.
   *
   * @param shown - The new event
   * @returns The lane, its place and how many there are, or undefined where none holds it
   */
  private _newLane(
    shown: NonNullable<CalendarCardPro['_newShown']>,
  ): { key: string; index: number; count: number } | undefined {
    const lanes = this._shownLanes;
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
  private _laneCalendars(lane: string | undefined): ReadonlyArray<string> {
    if (lane === undefined) return [];
    const shown = this._shownLanes.find((candidate) => candidate.key === lane);
    if (!shown) return [];
    // A calendar visible elsewhere can still be hidden in the pressed lane.
    const hidden = this._activeHiddenCalendars;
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
  private get _listLaneMode(): ViewConfig.ListLaneMode | null {
    if (this.effectiveView !== 'list') return null;
    const config = this._fitConfig;
    const width = this._measuredWidthPx;
    const drawn = this._listLaneModeDrawn;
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
  private get _listLanesScroll(): boolean {
    return this._listLaneMode === 'scroll' && this._shownLanes.length > 0;
  }

  /**
   * The lanes the list on screen draws a column for each of, and whether they scroll, or
   * undefined for the plain list.
   */
  private _listLanes(): Render.ListLanes | undefined {
    const mode = this._listLaneMode;
    if (mode !== 'matrix' && mode !== 'scroll') return undefined;
    const lanes = this._shownLanes;
    if (lanes.length === 0) return undefined;
    return {
      heads: this._laneHeads(lanes),
      scrolls: mode === 'scroll',
    };
  }

  /**
   * Follows the events area's sideways scroll while a list's lanes scroll, and marks it
   * `data-lanes-beyond` while more lanes lie past its inline end and `data-lanes-before` while some
   * lie scrolled under the dates, which the stylesheet fades those edges for (A26). Reconciled
   * after every update, as the area or the mode may have changed.
   */
  private _syncLaneScroll(): void {
    const area = this._listLanesScroll
      ? this.renderRoot.querySelector<HTMLElement>('.content-container')
      : null;
    if (area !== this._laneScrollArea) {
      this._laneScrollArea?.removeEventListener('scroll', this._markLanesBeyond);
      this._laneScrollArea?.removeAttribute('data-lanes-beyond');
      this._laneScrollArea?.removeAttribute('data-lanes-before');
      this._laneScrollArea = area;
      area?.addEventListener('scroll', this._markLanesBeyond, { passive: true });
    }
    this._markLanesBeyond();
    this._pinLaneNotice();
  }

  /**
   * Writes on a scrolling list's lane matrix where its dates end and how wide the events area
   * is, for the notice a day with nothing in any lane keeps beside its date while the lanes
   * scroll under it (the stylesheet's `.lane-matrix-scrolls > .lane-day > .lane-over`), and on
   * the area where the dates end within it, for the fade past them (A26). Read
   * after every update and resize, and as the date column changes size; written only when moved.
   */
  private _pinLaneNotice(): void {
    const area = this._laneScrollArea;
    const matrix = area?.querySelector<HTMLElement>('.lane-matrix-scrolls');
    const corner = matrix?.querySelector<HTMLElement>(':scope > .lane-heads > .lane-corner');
    if (!area || !matrix || !corner) return;
    const end = `${corner.getBoundingClientRect().width}px`;
    const room = `${area.clientWidth}px`;
    if (matrix.style.getPropertyValue('--calendar-card-lane-date-end') !== end) {
      matrix.style.setProperty('--calendar-card-lane-date-end', end);
    }
    // Where the dates end, measured from the area's inline start, for the fade its mask draws
    // past them while lanes lie scrolled under them (A26).
    const box = area.getBoundingClientRect();
    const dates = corner.getBoundingClientRect();
    const rtl = getComputedStyle(area).direction === 'rtl';
    const from = Math.max(0, rtl ? box.right - dates.left : dates.right - box.left);
    const start = `${from}px`;
    if (area.style.getPropertyValue('--calendar-card-lane-fade-start') !== start) {
      area.style.setProperty('--calendar-card-lane-fade-start', start);
    }
    // Each fade is 48px, or a third of what the dates leave where that is less, so both keep their
    // ramp on a narrow card, and the notice keeps clear of the same width.
    const fade = `${Math.max(0, Math.min(LANE_FADE, (area.clientWidth - from) / 3))}px`;
    if (area.style.getPropertyValue('--calendar-card-lane-fade') !== fade) {
      area.style.setProperty('--calendar-card-lane-fade', fade);
    }
    if (matrix.style.getPropertyValue('--calendar-card-lane-room') !== room) {
      matrix.style.setProperty('--calendar-card-lane-room', room);
    }
  }

  /**
   * Marks whether more lanes lie past the events area's inline end, and whether some lie scrolled
   * under the dates at its start (`_syncLaneScroll`).
   */
  private readonly _markLanesBeyond = (): void => {
    const area = this._laneScrollArea;
    if (!area) return;
    // Right to left, scrollLeft runs from 0 down, so its size is how far the area has scrolled.
    const scrolled = Math.abs(area.scrollLeft);
    const beyond = scrolled + area.clientWidth < area.scrollWidth - 1;
    area.toggleAttribute('data-lanes-beyond', beyond);
    area.toggleAttribute('data-lanes-before', scrolled > 1);
  };

  /**
   * Measures the list's date column, padding aside, and redraws when that moves the lanes' fit.
   * Every day's date column is as wide as the largest date, beside lanes or in the plain list
   * alike, so one measurement holds in every mode, and the plain list a narrow card falls back to
   * measures it too. The column is watched as well, so a size the configuration does not change,
   * such as an inherited font, refits the lanes. Nothing laid out, as in a test DOM, measures
   * nothing and leaves the estimate.
   */
  private _measureListDateColumn(): void {
    // Not once the card has left the page: an update queued before it left still runs, and
    // would watch a column `disconnectedCallback` has already stopped watching.
    const date =
      !this.isConnected || this._listLaneMode === null
        ? null
        : this.renderRoot.querySelector<HTMLElement>('.content-container .date-column');
    if (date !== this._dateColumnWatched) {
      this._dateColumnObserver?.disconnect();
      this._dateColumnObserver = null;
      this._dateColumnWatched = date;
      if (date && typeof ResizeObserver !== 'undefined') {
        this._dateColumnObserver = new ResizeObserver(() => this._readListDateColumn());
        this._dateColumnObserver.observe(date);
      }
    }
    this._readListDateColumn();
  }

  /** Reads the watched date column's width (`_measureListDateColumn`). */
  private _readListDateColumn(): void {
    const date = this._dateColumnWatched;
    if (!date?.isConnected) return;
    this._pinLaneNotice();
    const px = Number.parseFloat(getComputedStyle(date).width);
    if (!(px > 0)) return;
    const config = this._fitConfig;
    const last = this._listDateColumn;
    if (last && last.config === config && Math.abs(last.px - px) < 0.5) return;
    const before = this._listLaneMode;
    this._listDateColumn = { config, px };
    if (this._listLaneMode !== before) this.requestUpdate();
  }

  /**
   * The calendars that could not be loaded and that the card shows: the failures a viewer is
   * told about, and the only ones that keep the card from hiding, or from drawing its empty days
   * where nothing it shows answered (`_drawsDaysBesideFailures`).
   * Fetching, the cache and the next attempt read every failure (`_failedEntities`).
   */
  private get _shownFailures(): string[] {
    const hidden = this._visibility.calendars;
    if (hidden.size === 0) return this._failedEntities;
    return this._failedEntities.filter((id) => !hidden.has(id));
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
    if (this._drawsShownEvent(grouped)) return true;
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
      const onScreen = this._daysOnScreen(days, this._pageShown);
      return Render.drawsEvent(view, onScreen, config) || Render.drawsMore(view, onScreen, config);
    };
    if (draws(grouped())) return true;
    if (this._drawsNarrowMonth) {
      const lists = MonthDay.monthDayLists(
        this._shownEvents,
        config,
        this._monthRowsStart(this._pageShown),
        this._monthPageDays,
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
    const hidden = this._visibility.calendars;
    const filterHides = this._addEventHiddenIds;
    const failed = new Set(this._failedEntities);
    return EventUtils.calendarEntityIds(this.config.entities).some(
      (entityId) => !failed.has(entityId) && !hidden.has(entityId) && !filterHides.has(entityId),
    );
  }

  /**
   * Whether the legend hides a calendar the card would otherwise show. A calendar the legend
   * hid stays remembered as hidden while its conditions hide it, and counts again once they
   * show it.
   */
  private get _legendHidesAShownCalendar(): boolean {
    const hidden = this._activeHiddenCalendars;
    if (hidden.size === 0) return false;
    return (
      this._goneIds.size === 0 || this._visibleFilterKeys(hidden, this._splitSources).length > 0
    );
  }

  /**
   * Whether the legend shows other calendars than the configuration starts with: one hidden that
   * starts shown, or one shown that starts hidden (`hidden_by_default`), which is what a reset
   * undoes. A calendar its visibility conditions hide counts neither way, as in
   * `_legendHidesAShownCalendar`.
   */
  private get _legendDiffersFromStart(): boolean {
    const hidden = this._activeHiddenCalendars;
    const start = new Set(
      this._isBeingEdited ? [] : [...this._startHiddenCalendars(), ...this._startHiddenLists()],
    );
    if (sameCalendars(hidden, [...start])) return false;
    return this._visibleFilterKeys(new Set([...hidden, ...start]), this._splitSources).some(
      (key) => Profiles.keyHidden(hidden, key) !== Profiles.keyHidden(start, key),
    );
  }

  /**
   * The calendars the legend starts with hidden, on a device that has chosen nothing for this
   * configuration: those that set `hidden_by_default` (`startHiddenCalendarIds`). None where the
   * card has no legend, which could never show them again.
   *
   * @returns Entity ids
   */
  private _startHiddenCalendars(): string[] {
    if (!this._wantsLegend) return [];
    const start = Legend.startHiddenCalendarIds(this.config.entities);
    // A person who holds nothing starts hidden as their `hidden_by_default` says (backlog item 823).
    const people = this._sourcelessPeople().filter(
      (key) => Profiles.profileOfKey(key, this.config)?.hidden_by_default === true,
    );
    return people.length === 0 ? start : [...people, ...start];
  }

  /**
   * The calendars and lists the legend lists now: those the configuration lists in it, without
   * those the visibility conditions hide.
   *
   * @returns Entity ids
   */
  private _legendCalendarIds(): string[] {
    const ids = this._filterIds;
    const gone = this._goneIds;
    if (gone.size === 0) return ids;
    // A person who holds nothing has a chip while a list this viewer sees takes assignees.
    const lists = this._todoSetup.lists;
    const assigned =
      lists.length > 0 &&
      lists.some((id) => !gone.has(id) && this._todoRoster().takesAssignees(id));
    const people = assigned ? undefined : new Set(this._sourcelessPeople());
    return ids.filter((id) => !gone.has(id) && !people?.has(id));
  }

  /**
   * Every id the filter can hide: the legend's calendars, then the card's to-do lists where the
   * filter offers them (`TodoConfig.filterableIds`). Every reader of the hidden set reads it, or a
   * hidden list would come back.
   */
  private get _filterIds(): string[] {
    const ids = TodoConfig.filterableIds(
      Legend.legendCalendarIds(this.config.entities),
      this._todoSetup,
    );
    if (this.config._profiles === undefined) return ids;
    // An identity left out of the filter leaves its lists out with its calendars. The people who
    // hold nothing lead, in the order written (backlog item 823).
    const out = new Set(Profiles.listsByFlag(this.config, 'left_out'));
    const people = this._sourcelessPeople();
    const kept = out.size === 0 ? ids : ids.filter((id) => !out.has(id));
    return people.length === 0 ? kept : [...people, ...kept];
  }

  /**
   * The calendars of each profile the filter lists that holds two or more, by the profile's unit:
   * those its menu hides one at a time (A23, `Profiles.sourceKey`).
   */
  private get _splitSources(): Map<string, string[]> {
    const listed = new Set(this._filterIds);
    const split = Profiles.splitUnits(Profiles.filterUnits(this.config.entities));
    for (const unit of [...split.keys()]) if (!listed.has(unit)) split.delete(unit);
    return split;
  }

  /**
   * Every key the filter's hidden set may hold: `_filterIds`, and the calendars of a profile that
   * holds two or more (`_splitSources`).
   *
   * @returns The keys
   */
  private _hideableIds(): Set<string> {
    const ids = new Set(this._filterIds);
    for (const sources of this._splitSources.values()) for (const key of sources) ids.add(key);
    return ids;
  }

  /**
   * A hidden set as the card holds it: only keys the filter can hide, a profile whose every
   * calendar is hidden by its unit's key (`Profiles.collapseSources`). A calendar hidden on its own
   * where its profile holds it alone here, as the full-size card may hold one of its opener's
   * several, is its profile hidden.
   *
   * @param hidden - Keys, as stored, announced or handed over
   * @returns The set's keys
   */
  private _keptHidden(hidden: Iterable<string>): string[] {
    const ids = this._hideableIds();
    const alone = new Map(
      Profiles.filterUnits(this.config.entities)
        .filter((unit) => unit.profile !== undefined && unit.entityIds.length === 1)
        .map((unit) => [Profiles.sourceKey(unit.key, unit.entityIds[0]), unit.key]),
    );
    return [
      ...Profiles.collapseSources(
        [...hidden].map((id) => alone.get(id) ?? id).filter((id) => ids.has(id)),
        this._splitSources,
      ),
    ];
  }

  /**
   * What this device chose for this card's to-dos; nothing on a card without lists, which reads
   * nothing.
   *
   * @param fingerprint - The configuration's fingerprint
   * @returns The choice
   */
  private _todoChoice(fingerprint: string | null): TodoChoice.TodoChoice {
    return this._todoSetup.kind === 'none' || fingerprint === null
      ? {}
      : TodoChoice.readTodoChoice(fingerprint);
  }

  /** The lists this device hides with the filter, which the to-do choice keeps. */
  private _storedHiddenLists(): string[] {
    return this._todoChoice(this._configFingerprint).hiddenLists ?? this._startHiddenLists();
  }

  /**
   * The lists the filter starts with hidden, on a device that has chosen nothing for this
   * configuration's lists: those under an identity that sets `hidden_by_default`. None on a card
   * without identities, or without a legend.
   *
   * @returns Entity ids
   */
  private _startHiddenLists(): string[] {
    if (!this._wantsLegend || this.config._profiles === undefined) return [];
    const lists = new Set(this._todoSetup.lists);
    return Profiles.listsByFlag(this.config, 'hidden_by_default').filter((id) => lists.has(id));
  }

  /**
   * Records a viewer's to-do choice on this device; never while the card is edited or in the
   * overlay, which remembers nothing.
   *
   * @param patch - The members to change
   * @returns Whether storage took it
   */
  private _storeTodoChoice(patch: TodoChoice.TodoChoice): boolean {
    return (
      this._configFingerprint !== null &&
      !this._isBeingEdited &&
      TodoChoice.writeTodoChoice(this._configFingerprint, patch)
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
    // The outer height is held across the swap (spec §7.9): measured before it, in a host whose
    // height is intrinsic; released on the way back, the cold start's height with it.
    if (shown && !was) this._holdTodoHeight();
    if (!shown) {
      this._todoHold = null;
      this._todoCold = false;
    }
    if (shown !== was) this._queueBodyArrival(side);
    this._todosShown = shown;
    this._storeTodoChoice({ surface: shown ? 'todos' : 'calendar', ...also });
    this._reconcileDock();
    // Back on the calendar, the card fits its current width once (spec §8.5): the layout's
    // measurements and fits waited while To-dos showed.
    if (was && !shown && this._cardWidthPx !== null) this._handleWidthMeasured(this._cardWidthPx);
    // The chips' unfold is judged on the calendar's heading row alone (`_syncLegendFit`).
    if (was && !shown) this._scheduleLegendFit();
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
   * The minimal switcher: the layout underneath and To-dos, the To-dos view's way in on a mixed
   * card whose toolbar draws no switcher of its own, in its title row without a toolbar and in
   * the switcher's slot with one. Its layout segment returns to the calendar and changes no
   * layout, so it has no menu and never collapses.
   *
   * @returns The switcher, or undefined for none
   */
  private _minimalSwitcher(): Toolbar.ViewSwitcher | undefined {
    const setup = this._viewerSetup;
    if (setup.kind !== 'mixed' || !setup.reachable) {
      return undefined;
    }
    const translations = Localize.getTranslations(this.effectiveLanguage);
    const layout = this._isBeingEdited ? this.config.view : this.requestedView;
    const label = translations[Toolbar.VIEW_LABEL_KEYS[layout]];
    return {
      views: [
        { view: layout, label },
        { view: 'todos', label: translations.viewTodos },
      ],
      selected: this._showsTodos ? 'todos' : layout,
      layout,
      name: translations.layout,
      currentName: translations.layoutCurrent.replace('{view}', () => label),
      inert: this._isBeingEdited,
      fixed: true,
      onSelect: (view, side) => {
        const todos = view === 'todos';
        if (!this._isBeingEdited && todos !== this._showsTodos) {
          this._showTodos(todos, undefined, side);
        }
      },
    };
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
    const switcher = this._minimalSwitcher();
    const close = this._closeButton();
    if (!switcher && !close) return undefined;
    return { switcher, close };
  }

  /**
   * The title row of a card with lists drawn without a toolbar (`_titleRowParts`).
   *
   * @returns The row's builder, or undefined where the title stands alone
   */
  private _titleRow(): ((title: TemplateResult) => TemplateResult) | undefined {
    const parts = this._titleRowParts();
    if (!parts) return undefined;
    return (title) => Toolbar.renderTitleRow(title, parts.switcher, parts.close);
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
    const name = this._haString('panel.todo') ?? 'To-do lists';
    // Its dot while the sidebar is closed and a shown list holds an overdue to-do (spec §9.1).
    const chrome = this._sidebarShown ? undefined : this._todos?.chrome?.(this._todoHost);
    return {
      pressed: this._sidebarShown,
      name: chrome?.overdue ? `${name}, ${chrome.overdueText}` : name,
      overdue: chrome?.overdue,
      controls: 'todo-sidebar',
      inert: this._isBeingEdited,
      onActivate: () => this._toggleLeft(),
    };
  }

  /**
   * `◧`'s press, in either body: opens or closes the left column, the sidebar beside the calendar
   * and the rail beside the To-dos view alike, and remembers it on this device (spec §6.3, §9.1).
   */
  private _toggleLeft(): void {
    if (this._isBeingEdited) return;
    // Measured before it changes, so it slides from where it is (backlog item 459).
    this._todos?.slideLeft?.(this._todoHost);
    this._sidebarShown = this._storedSidebar = !this._sidebarShown;
    this._storeTodoChoice({ sidebarOpen: this._sidebarShown });
    this._reconcileLeft();
    this.requestUpdate();
  }

  /**
   * Decides the dock again after the viewer opened or closed the left column, by `◧` or the
   * overdue entry, and has a month whose form that changed fade its new form in as the column
   * slides (`_syncFormFade`, backlog item 607).
   */
  private _reconcileLeft(): void {
    const narrow = this._monthNarrow;
    this._reconcileDock();
    if (this._monthNarrow !== narrow && this.effectiveView === 'month') this._formFade = true;
  }

  /**
   * Whether the action row keeps `◧`'s room where the calendar body draws no `◧` but the To-dos
   * view's may: on a card whose To-dos view is reachable, from 720 px, its toolbar keeping the
   * button. Read from the width alone, so a change of height never moves the plan (spec §7.10).
   */
  private get _reservesTodosSlot(): boolean {
    const setup = this._viewerSetup;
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
    const setup = this._viewerSetup;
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

  /** The layout the dock must keep, not the fallback it might be drawing. */
  private get _sidebarLayout(): Types.EffectiveView {
    return this._isBeingEdited ? this._previewLayout : this.requestedView;
  }

  private _sidebarWidthLimit(
    cardPx: number,
    view: Types.EffectiveView | 'todos',
    dockMargin = 0,
  ): number {
    return TodoConfig.sidebarWidthLimit(
      cardPx,
      view,
      view === 'column' || view === 'grid'
        ? (calendarPx) => {
            const px = calendarPx - dockMargin;
            const fit = ViewConfig.resolveColumnFit(view, this._fitConfig, px, null);
            return (
              fit.view === view &&
              !ViewConfig.columnFitCrams(view, this._fitConfig, px, { view, columns: 0 })
            );
          }
        : undefined,
    );
  }

  /** No local preference enters this calculation, including while a drag is in flight. */
  private _configuredSidebarWidth(
    cardPx: number,
    view: Types.EffectiveView | 'todos',
  ): number | undefined {
    const width = this._todoSetup.sidebarWidth;
    // Clamping exactly to the fit boundary would leave no entry margin for a fresh dock.
    return width === undefined
      ? undefined
      : Math.min(width, this._sidebarWidthLimit(cardPx, view, TodoConfig.DOCK_HYSTERESIS));
  }

  private _sidebarWidthAt(cardPx: number, view: Types.EffectiveView | 'todos') {
    const configured = this._configuredSidebarWidth(cardPx, view);
    const max = this._sidebarWidthLimit(cardPx, view);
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
      if (phase === 'keyboard' && this._sidebarWidthKey !== undefined) {
        this._sidebarWidthTimer = setTimeout(() => this._flushSidebarWidth(), 400);
      } else {
        this._saveSidebarWidth();
      }
    }
    this._reconcileDock();
    this.requestUpdate();
  }

  private _saveSidebarWidth(): void {
    if (this._sidebarWidthKey !== undefined) {
      if (!TodoChoice.writeSidebarWidth(this._sidebarWidthKey, this._storedSidebarWidth)) {
        Logger.debug('Could not save the sidebar width; keeping it on this card until reload');
      }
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
   * §6.3), from the fit of the layout the card asks for, never of a fallback it draws; on a mixed
   * card whose sidebar is on. The first decision for a configuration takes the policy's line
   * itself; later ones its hysteresis.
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
    const baseline = this._configuredSidebarWidth(widthPx, view);
    this._docked =
      docks &&
      TodoConfig.dockFits(
        widthPx,
        (calendarPx) => this._layoutKeeps(view, calendarPx),
        this._docked,
        baseline,
      );
    const toolbar = Config.resolveToolbar(this.config);
    // The overlay's card takes its opener's state whatever its own toolbar draws (spec §8.6).
    const choice =
      this.overlayFrame?.todos || (toolbar.show && toolbar.todos && !this._isBeingEdited);
    // A card of lists alone has no sidebar, and `todos.sidebar` is not offered for it: its rail
    // starts open, as Automatic opens one.
    this._sidebarShown = TodoConfig.sidebarOpens(
      setup.kind === 'todo-only' ? { ...setup, sidebar: 'auto' } : setup,
      view,
      widthPx,
      choice ? this._storedSidebar : undefined,
      this._sidebarDecided ? this._sidebarShown : true,
      (calendarPx) => this._layoutRoomy(view, calendarPx),
      baseline,
    );
    this._sidebarDecided = true;
    return before !== `${this._docked}${this._sidebarShown}`;
  }

  /**
   * Whether a layout keeps its form at a calendar column this wide (spec §6.2): a list's room, and
   * for Columns and Grid their own form, fitted at the calendar column's width as the card fits
   * its own width. They may draw fewer days there, as a narrower card does, but docking never sends
   * either into its fallback: not to List, and not into days that scroll sideways under
   * `min_days_fallback: cramp`. Asked of the layout the card asks for, never of a fallback it
   * is drawing: a Columns card drawn as a list beside the sidebar would otherwise read as a list
   * that fits there, and keep the sidebar that made it one. A month keeps it at any width from the
   * dock's, in the form the calendar column gives it: narrow beside the sidebar where a wide one
   * would not fit there, wide again once `◧` closes it (backlog item 607).
   *
   * @param view - The layout asked for (`requestedView`), or the configured one while the card is
   *   being edited
   * @param calendarPx - The calendar column's width
   * @returns Whether it keeps its form
   */
  private _layoutKeeps(view: Types.EffectiveView, calendarPx: number): boolean {
    if (view === 'list') return calendarPx >= 400;
    if (view === 'month') return true;
    // What `_handleWidthMeasured` fits (`_fitAt`); while the card is being edited and draws its
    // configured layout in place of a pick, that layout fitted afresh (`_shownColumnCount`).
    const fit = (px: number): ViewConfig.ColumnFit =>
      view === this.requestedView
        ? this._fitAt(px)
        : ViewConfig.resolveColumnFit(view, this._fitConfig, px, null);
    // Keeping its form, a layout keeps a day at least (`resolveMinDaysToShow`). Crammed is asked
    // as `_swipeAvailable` asks it of the layout once drawn there.
    const docked = fit(calendarPx);
    return (
      docked.view === view && !ViewConfig.columnFitCrams(view, this._fitConfig, calendarPx, docked)
    );
  }

  /**
   * Whether Columns or Grid keeps {@link TodoConfig.AUTO_DOCK_MIN_DAYS} days at a calendar column
   * this wide, or every day where it shows fewer: where the sidebar's `auto` opens it beside
   * them (`TodoConfig.sidebarOpens`). A layout that falls back or crams there keeps none.
   *
   * Fitted afresh, as a card first opened at that width fits, never with the margin the layout on
   * screen keeps: undocked, that layout holds more days than it would beside the sidebar, and its
   * margin let a second measurement at the same width open the sidebar the first kept closed.
   * `sidebarOpens` holds the line with the dock's own hysteresis instead.
   *
   * @param view - The layout asked for, or the configured one while the card is being edited
   * @param calendarPx - The calendar column's width
   * @returns Whether it keeps that many days
   */
  private _layoutRoomy(view: Types.EffectiveView, calendarPx: number): boolean {
    if (view !== 'column' && view !== 'grid') return true;
    const fit = ViewConfig.resolveColumnFit(view, this._fitConfig, calendarPx, null);
    const least = Math.min(
      TodoConfig.AUTO_DOCK_MIN_DAYS,
      ViewConfig.layoutDays(this._fitConfig, view),
    );
    // Crammed is asked afresh too: under `cramp` a fresh fit reports its floor, and asking with
    // that as the layout on screen would grant it the band a cramp already drawn keeps.
    return (
      fit.view === view &&
      fit.columns >= least &&
      !ViewConfig.columnFitCrams(view, this._fitConfig, calendarPx, { view, columns: 0 })
    );
  }

  /**
   * The layout the card draws at a width, from where it is now: what `_handleWidthMeasured`
   * fits, and the dock's fit check asks of the calendar column's width.
   *
   * @param widthPx - The width the layout would have
   * @returns The layout and its day columns
   */
  private _fitAt(widthPx: number): ViewConfig.ColumnFit {
    return this._measuredWidthPx === null && this._viewChoice !== null
      ? ViewConfig.resolveColumnFitIfPicked(this.requestedView, this._fitConfig, widthPx)
      : ViewConfig.resolveColumnFitOnMeasurement(
          this.requestedView,
          this._fitConfig,
          this._measuredWidthPx,
          widthPx,
          { view: this._effectiveView, columns: this._columnCount },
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
    const width =
      this._todoSetup.sidebarWidth === undefined &&
      this._storedSidebarWidth === undefined &&
      this._sidebarWidthDraft === undefined
        ? undefined
        : this._sidebarWidthAt(cardPx, this._sidebarLayout).value;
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
    this._sidebarWidthKey = this._storedSidebarWidth = this._sidebarWidthDraft = undefined;
    this._todosShown = false;
    this._storedSidebar = undefined;
    this._heldSidebarMode = this._heldSidebarList = undefined;
    this._sidebarDecided = false;
    this._listsMatchStorage = true;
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

  /** Whether the card is in its place on a dashboard that is being edited, not in a preview. */
  private get _editedInPlace(): boolean {
    if (!this._isBeingEdited || !this.isConnected) return false;
    return (this._onDashboard ??= standsOnDashboard(this));
  }

  /** What {@link _editedInPlace} found around the card, for as long as it stays there. */
  private _onDashboard?: boolean;

  /**
   * The view that will actually render. While the card is being edited that is `view`, which the
   * editor's preview draws at any width; on the dashboard it falls back as it does otherwise.
   */
  get effectiveView(): Types.EffectiveView {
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
   */
  private get _shownColumnCount(): number {
    if (this._previewCanSwitch && this._previewFit) return this._previewFit.columns;
    if (!this._isBeingEdited || this.requestedView === this.config.view) {
      return this._columnCount;
    }

    return ViewConfig.resolveColumnFit(
      this.config.view,
      this._fitConfig,
      this._measuredWidthPx,
      null,
    ).columns;
  }

  /**
   * The configuration the card's event rows are drawn with, which the title fits and the title
   * scroll read: the view's own, and in month view its day list's (`MonthDay.monthRowsConfig`),
   * whose times are beside their titles whatever `time_position` says, and each part of a row on
   * one line under a narrow month's weeks.
   */
  private get _rowsConfig(): Types.Config {
    return this.effectiveView === 'month'
      ? MonthDay.monthRowsConfig(this.effectiveConfig, this._drawsNarrowMonth)
      : this.effectiveConfig;
  }

  /**
   * The configuration as it applies to the view currently on screen.
   */
  get effectiveConfig(): Types.Config {
    const view = this.effectiveView;
    const page = this._pageShown;
    const config = this._configForPage(page);
    const loaded = this._loadedWindowShown;
    const now = new Date();
    // A month's rows follow the day and the first weekday, and so does a clamp against a load
    // that spans a month; nothing else here does.
    const dayKey = view === 'month' || loaded?.spansMonth ? this._dayKey(now) : '';
    // A list too narrow for its lanes under `lanes_fallback: list` draws as one without them.
    const laneMode = this._listLaneMode;
    const cache = this._effectiveConfigCache;

    if (
      cache &&
      cache.config === config &&
      cache.view === view &&
      cache.loaded === loaded &&
      cache.dayKey === dayKey &&
      cache.laneMode === laneMode
    ) {
      return cache.resolved;
    }

    let resolved = this._drawnConfig(page, view, now);
    const configuredDays = resolved.days_to_show;
    // Days past those the events were loaded for are drawn once a load covering them lands.
    const room = loaded === null ? null : this._loadedRoom(loaded, page, view, now);
    if (room !== null && configuredDays > room) {
      resolved = { ...resolved, days_to_show: room };
    }

    this._effectiveConfigCache = {
      config,
      view,
      loaded,
      dayKey,
      laneMode,
      resolved,
      configuredDays,
    };

    return resolved;
  }

  /**
   * The configuration a view draws a page with: the page's own, resolved for the view. For month
   * it is its weeks, from the page's first row (`_monthRowsStart`), so grouping holds exactly
   * the grid's days. A List or Columns page of a card drawing the day line takes what the line
   * brings where the author wrote nothing (`DayLine.withDayLine`).
   *
   * @param page - First day of the page, or null for home
   * @param view - The view drawing it
   * @param now - The current moment
   * @returns The configuration the view draws with, before any wait for a wider load
   */
  private _drawnConfig(
    page: string | null,
    view: Types.EffectiveView,
    now: Date = new Date(),
  ): Types.Config {
    const config = this._configForPage(page);
    const effective = ViewConfig.resolveEffectiveConfig(config, view);
    const resolved = DayLine.drawsDayLine(this._rawConfig, view, this._todoSetup)
      ? DayLine.withDayLine(effective, this._rawConfig, view)
      : effective;
    // A list too narrow for its lanes under `lanes_fallback: list` is drawn, grouped and
    // deduplicated as one without them. Grouping resolves the `list:` block again, so the lanes
    // go off there too, or a `list: { lanes: true }` would bring them back for deduplication.
    if (view === 'list' && resolved.lanes && this._listLaneMode === 'list') {
      return { ...resolved, lanes: false, list: { ...resolved.list, lanes: false } };
    }
    if (view !== 'month') return resolved;
    return {
      ...resolved,
      start_date: Paging.pageKey(this._monthRowsStart(page, now)),
      days_to_show: this._monthPageDays,
      // Month draws none of the weather written before v6.
      weather: ViewConfig.drawnViewWeather(config, 'month'),
    };
  }

  /**
   * The first day of a month page's rows: at home the weeks of Month's home month
   * (`_monthHomeDay`), on a page the weeks of the month holding the page's day. Month's own moves
   * key a month by its 1st; a layout switch keys it by the day it carried (`_openOnDate`). Under
   * `month → start: week` the week holding that day instead (`ViewConfig.monthPageRowsStart`),
   * which a page's key already is.
   *
   * @param page - First day of the page, or null for home
   * @param now - The current moment
   * @returns The first row's first day, at local midnight
   */
  private _monthRowsStart(page: string | null, now: Date = new Date()): Date {
    return ViewConfig.monthPageRowsStart(
      page === null ? this._monthHomeDay(now) : Paging.pageStart(page),
      this.config,
      this._firstDayOfWeek,
    );
  }

  /**
   * The days a month page draws: six weeks, or `month → weeks` under `month → start: week`
   * (`ViewConfig.monthPageDays`).
   */
  private get _monthPageDays(): number {
    return ViewConfig.monthPageDays(this.config);
  }

  /** Whether the month's first row is the week holding its start date (`month → start: week`). */
  private get _monthStartsAtWeek(): boolean {
    return ViewConfig.monthStartsAtWeek(this.config);
  }

  /**
   * The day Month's home is the month of (`ViewConfig.monthHomeDay`): the resolved `start_date`,
   * or today where it is unset, Tomorrow or Start of Week. Only Month reads it; every other view's
   * home starts on `_homeWindowStart`.
   *
   * @param now - The current moment
   * @returns The day, at local midnight
   */
  private _monthHomeDay(now: Date): Date {
    return ViewConfig.monthHomeDay(
      this._homeWindowStart(now),
      ViewConfig.monthOpensToday(this.config.start_date),
      now,
    );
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
   * How many of a view's days, from its first, the events loaded cover.
   *
   * A load that does not span a month starts where every view does, at `start_date`, so its
   * length is the answer, as it always was. A month's load starts on a first day of its own,
   * before the view's first day wherever the month's weeks begin earlier, so the days between
   * the two are taken off.
   *
   * @param loaded - The window the events were loaded for
   * @param page - First day of the page drawn, or null for home
   * @param view - The view drawing it
   * @param now - The current moment
   * @returns Days from the view's first day that the load covers, at least one
   */
  private _loadedRoom(
    loaded: LoadedWindow,
    page: string | null,
    view: Types.EffectiveView,
    now: Date,
  ): number {
    if (!loaded.spansMonth || loaded.startDate === undefined) return loaded.days;
    const viewStart =
      view === 'month'
        ? this._monthRowsStart(page, now)
        : page === null
          ? this._homeWindowStart(now)
          : Paging.pageStart(page);
    const offset = FormatUtils.getCalendarDayDiff(Paging.pageStart(loaded.startDate), viewStart);
    return Math.max(1, loaded.days - offset);
  }

  /**
   * The configuration a page is fetched and drawn with: home's is the card's own; any other's
   * starts on that page's first day and shows past events.
   *
   * Past events because `show_past_events: false` hides whatever has ended, which on a page in
   * the past is everything; looking back is the reason to page there. It is set in every view
   * block that sets it too, since a block's value outranks the shared one. Memoized per
   * configuration, so the caches downstream that compare configurations by identity keep
   * hitting while a page stays on screen.
   *
   * @param page - First day of the page, or null for home
   * @returns The configuration for that page
   */
  private _configForPage(page: string | null): Types.Config {
    if (page === null) return this.config;

    if (this._pageConfigs?.config !== this.config) {
      this._pageConfigs = { config: this.config, pages: new Map() };
    }
    const cached = this._pageConfigs.pages.get(page);
    if (cached) return cached;

    const derived: Types.Config = { ...this.config, start_date: page, show_past_events: true };
    for (const view of ViewConfig.VIEWS) {
      const blockKey = ViewConfig.VIEW_BLOCKS[view]?.blockKey as keyof Types.Config | undefined;
      const block = blockKey ? this.config[blockKey] : undefined;
      if (blockKey && Helpers.isConfigBlock(block) && 'show_past_events' in block) {
        (derived as unknown as Record<string, unknown>)[blockKey] = {
          ...block,
          show_past_events: true,
        };
      }
    }

    this._pageConfigs.pages.set(page, derived);
    return derived;
  }

  /**
   * The query identity a page's events are fetched and cached under: home's is the card's
   * own; a page's is that of a card configured to open on its first day, so two cards on one
   * page share its request and its entry. Keyed by the window loaded (`_loadConfigForPage`),
   * which spans every view the card can show, so switching views never changes it, as that
   * window names itself (`ViewConfig.loadIdentity`): home's, where month is reachable, by its
   * window as configured, so it does not move with the months.
   *
   * The first weekday is resolved here, from the profile as it is now, and counts only where it
   * moves the window (`Helpers.firstDayKeyPart`). So `system` and the weekday it resolves to
   * share a query, and home's identity moves when a profile change moves its week. A page's load
   * that spans a month names its first day as a date, which already says where its weeks begin;
   * home's names the weekday. Resolved on every call rather than kept from `setConfig`, which
   * usually runs before Home Assistant hands over `hass`.
   *
   * @param page - First day of the page, or null for home
   * @returns The instance id
   */
  private _instanceIdForPage(page: string | null): string {
    const identity = ViewConfig.loadIdentity(this._loadConfigForPage(page));
    return Helpers.generateDeterministicId(
      this.config.entities,
      identity.days,
      identity.startDate,
      this._firstDayOfWeek,
      identity.variant,
    );
  }

  /**
   * The configuration a page's events are loaded with (`ViewConfig.loadConfig`): the page's own,
   * with `days_to_show` as long as the longest view the card can show, so every view draws from
   * one load, and where month is reachable, widened to the month's weeks.
   *
   * Memoized per configuration, day and first weekday, which are all a month's weeks depend on,
   * so the caches downstream that compare configurations by identity keep hitting, and resolving
   * a relative `start_date`, which logs, happens once a day.
   *
   * @param page - First day of the page, or null for home
   * @returns The configuration to fetch and read the cache with
   */
  private _loadConfigForPage(page: string | null): Types.Config {
    const now = new Date();
    const key = this._dayKey(now);
    if (this._loadConfigs?.config !== this.config || this._loadConfigs.key !== key) {
      this._loadConfigs = { config: this.config, key, pages: new Map() };
    }
    const cached = this._loadConfigs.pages.get(page ?? '');
    if (cached) return cached;

    const load = ViewConfig.loadConfig(
      this._configForPage(page),
      this._firstDayOfWeek,
      page === null,
      now,
    );
    this._loadConfigs.pages.set(page ?? '', load);
    return load;
  }

  /**
   * How many days the view on screen spans: its own `days_to_show`. Paging, the date picker and
   * the range follow it at once; only the days drawn wait for a wider load (`_loadedDaysShown`),
   * so pages stay lined up with home whenever the arrows are pressed.
   */
  private get _viewDays(): number {
    void this.effectiveConfig;
    return this._effectiveConfigCache!.configuredDays;
  }

  /** Whether the configuration asks for the date navigation. */
  private get _wantsNavigation(): boolean {
    const toolbar = Config.resolveToolbar(this.config);
    return toolbar.show && toolbar.navigation;
  }

  /** Whether the card can reserve horizontal pans for date paging through `touch-action`. */
  private get _swipeAvailable(): boolean {
    return this._canSwipeDates && !this._scrollsSideways;
  }

  /** Swiping needs date arrows and a visible calendar outside the editor. */
  private get _canSwipeDates(): boolean {
    return this._wantsNavigation && !this._isBeingEdited && !this._showsTodos;
  }

  /** Whether a fresh touch at a native horizontal scroll edge can page instead. */
  private get _edgeSwipeAvailable(): boolean {
    return this._canSwipeDates && this._scrollsSideways;
  }

  private get _scrollsSideways(): boolean {
    return this._listLanesScroll || this._daysScroll;
  }

  /**
   * Whether Columns or Grid on screen holds its `min_days_to_show` floor below `min_day_width`
   * under `min_days_fallback: cramp` (`columnFitCrams`): its days then keep that width and scroll
   * sideways (backlog item 663), in the events area (`days-scroll` on the card), so the rows it
   * pins stay pinned. Asked of the fit drawn, which in the editor's preview is the preview's own
   * rather than the dashboard's.
   */
  private get _daysScroll(): boolean {
    const view = this.effectiveView;
    return (
      (view === 'grid' || view === 'column') &&
      ViewConfig.columnFitCrams(view, this._fitConfig, this._measuredWidthPx, {
        view,
        columns: this._shownColumnCount,
      })
    );
  }

  /**
   * The width each day keeps while they scroll sideways (`_daysScroll`), `0` while they fit. Read
   * from the configuration the card is fitted with, as the fit is, so a lane a visibility
   * condition hides widens no day.
   */
  private get _daysScrollPx(): number {
    const view = this.effectiveView;
    return this._daysScroll && (view === 'grid' || view === 'column')
      ? ViewConfig.resolveMinDayWidth(this._fitConfig, view)
      : 0;
  }

  /** Day columns this render draws while the layout drops some, `0` when it draws them all. */
  private get _shedColumns(): number {
    return this.effectiveView === 'list' ? 0 : this._shownColumnCount;
  }

  /**
   * First day of the window the card is configured to open with, at local midnight.
   *
   * Memoized per local day and per the options that decide it, because resolving a relative
   * `start_date` logs, and this is read on every render while the date navigation is on.
   *
   * @param now - The current moment
   * @returns The configured window's first day
   */
  private _homeWindowStart(now: Date): Date {
    const firstDayOfWeek = this._firstDayOfWeek;
    const key = [
      FormatUtils.getLocalDateKey(now),
      this.config.start_date ?? '',
      this.config.days_to_show,
      firstDayOfWeek,
      // The same date is another moment in another zone.
      Zone.key(),
    ].join('|');
    if (this._homeWindowCache?.key !== key) {
      const { start } = EventUtils.getTimeWindow(
        this.config.days_to_show,
        this.config.start_date,
        firstDayOfWeek,
      );
      this._homeWindowCache = { key, start };
    }
    return this._homeWindowCache.start;
  }

  /**
   * The page the card opens with, as drawn now: the configured window, or the slice of it the
   * card draws while the layout drops columns. For month, the weeks of Month's home month:
   * the start date's, or today's (`_monthHomeDay`), or under `month → start: week` the weeks from
   * that day's.
   *
   * @param now - The current moment
   * @returns Home
   */
  private _homeRange(now: Date = new Date()): Paging.PageRange {
    if (this.effectiveView === 'month') {
      return { start: this._monthRowsStart(null, now), days: this._monthPageDays };
    }
    if (this._pagesByWeek)
      return Paging.homeWeekPage(this._weekWindow(now), this._weekColumns, now);
    return Paging.homeRange(this._homeWindowStart(now), this._viewDays, this._shedColumns, now);
  }

  /**
   * Whether the layout on screen pages through weeks (`Paging.pagesByWeek`): a week-relative
   * `start_date` and fewer than seven days, so its pages stay inside each week's window. Never
   * Month, which pages by its own months or weeks.
   */
  private get _pagesByWeek(): boolean {
    // The start date first: it reads nothing of Home Assistant, so a card without a week-relative
    // start reads what it always did. Without the date navigation nothing pages, and home stays
    // the slice the days drawn show (`Paging.homeRange`).
    const startDate = this.config.start_date;
    if (typeof startDate !== 'string' || !StartDate.isWeekRelative(startDate)) return false;
    return (
      this._wantsNavigation &&
      this.effectiveView !== 'month' &&
      Paging.pagesByWeek(startDate, this._viewDays, this._firstDayOfWeek)
    );
  }

  /**
   * The configured window of a layout that pages through weeks: its first day, and the days the
   * layout on screen shows.
   *
   * @param now - The current moment
   * @returns The window
   */
  private _weekWindow(now: Date = new Date()): Paging.PageRange {
    return { start: this._homeWindowStart(now), days: this._viewDays };
  }

  /** Days a page of the weekly windows draws: every day, or the columns drawn while some drop. */
  private get _weekColumns(): number {
    return Paging.pageSpan(this._viewDays, this._shedColumns);
  }

  /**
   * Whether the view on screen lists its days latest first. The toolbar then names a page by
   * its top day, the most recent, rather than its first; paging itself stays in time order.
   */
  private get _listsLatestFirst(): boolean {
    return ViewConfig.listsLatestFirst(this.effectiveConfig, this.effectiveView);
  }

  /**
   * The days a page covers as drawn now: as many as the view on screen shows, from the page's
   * first day. Month draws the weeks of the month holding that day, or under
   * `month → start: week` the weeks from that day's.
   *
   * @param page - First day of the page, or null for home
   * @param now - The current moment
   * @returns The page's days
   */
  private _pageRange(page: string | null, now: Date = new Date()): Paging.PageRange {
    if (page === null) return this._homeRange(now);
    if (this.effectiveView === 'month') {
      return { start: this._monthRowsStart(page, now), days: this._monthPageDays };
    }
    const start = Paging.pageStart(page);
    return {
      start,
      days: this._pagesByWeek
        ? Paging.weekPageDays(start, this._weekWindow(now), this._weekColumns, this._firstDayOfWeek)
        : Paging.pageSpan(this._viewDays, this._shedColumns),
    };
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
   * the month of (`_monthHomeDay`: the start date, or today for Tomorrow and Start of Week) to the
   * end of its weeks, so an event in the weeks before that day does not count.
   *
   * @returns The configuration to count Month's events with
   */
  private _monthCountConfig(): Types.Config {
    const now = new Date();
    const start = this._monthHomeDay(now);
    const end = Dates.addDays(this._monthRowsStart(null, now), this._monthPageDays);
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
    part: 'todos' | 'language' | 'zone',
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
  private _endFirstPaintWait(
    part: 'todos' | 'language' | 'zone',
    release = this._releaseFirstPaint,
  ): void {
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
    this._endMove();
    if (this._draft) this._endDraft();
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
    if (this._pageRequested !== null) {
      this._openOnDate(Paging.pageStart(this._carriedDay ?? this._pageRequested));
      // Loaded again whether or not the page's key moved: a request for the old zone's window
      // still in flight must not be drawn, and every load supersedes the one before.
      this.updateEvents('page');
    } else if (!this._appearLoadPending) {
      this.updateEvents('cache');
    }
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
    if (this.hasUpdated || !this.isConnected) return super.scheduleUpdate();
    this._askLanguage();
    this._askZone();
    const hold = this._firstPaintHold;
    if (!hold) {
      this._beforeFirstPaint();
      return super.scheduleUpdate();
    }
    // Asked again once the hold ends: a `hass` set meanwhile can name a language still to load,
    // which holds the draw for what is left of the same timeout.
    return hold.then(() => {
      if (this._firstPaintHold === hold) this._firstPaintHold = undefined;
      return this.scheduleUpdate();
    });
  }

  /**
   * Readies a card with lists for its first draw: its to-dos read from the store, the cache with
   * them, whatever `hass` it has by now; and its width taken at once rather than after
   * `WIDTH_SETTLE_DELAY`, so the dock, and with it `◧` and the sidebar, is decided in the frame
   * that first draws the card (spec §6.2). A width that moves later is handled as it always was.
   */
  private _beforeFirstPaint(): void {
    if (this._futureConfig || this._todoSetup.kind === 'none' || !this.isConnected) return;
    if (this.hass) this._todos?.sync?.(this._todoHost);
    if (this._cardWidthPx !== null) return;
    const width = Number.parseFloat(getComputedStyle(this).width);
    if (!(width > 0)) return;
    if (this._widthSettleTimerId !== null) {
      clearTimeout(this._widthSettleTimerId);
      this._widthSettleTimerId = null;
    }
    this._syncToolbarLabels(width);
    this._handleWidthMeasured(width);
  }

  connectedCallback() {
    super.connectedCallback();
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
    this._carryPendingChoice();
    // The overlay's card says so on itself, for the stylesheet: its foot keeps clear of the
    // device's home indicator, and a narrow month's list scrolls under it (`IN_OVERLAY_ATTRIBUTE`).
    this.toggleAttribute(Overlay.IN_OVERLAY_ATTRIBUTE, this.overlayFrame !== undefined);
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
    window.addEventListener(Legend.LEGEND_CHANGED_EVENT, this._handleLegendChanged);
    window.addEventListener('storage', this._handleStorageChanged);
    // On the shadow root: a move between two of its elements never reaches the host.
    this.renderRoot.addEventListener('focusout', this._forgetFoldedChip as EventListener);
    this._resyncHiddenCalendars();

    // Judged again on return, its listeners and timer taken up again by that update: a condition
    // may have turned while the card was away, and nothing listened while it was.
    if (this.config?.entities?.some((entry) => typeof entry !== 'string' && entry.visibility)) {
      this.requestUpdate();
    }

    this._syncEntityColors();

    this._syncTemplateValues();

    this._startWidthObserver();

    // Disconnect tears title-scrolling observers down, and reconnect does not
    // necessarily schedule a Lit update. Reacquire from the existing shadow DOM
    // immediately; the first connection still gets its normal post-render sync.
    this._syncTitleScroll();
    this._syncTitleFits();
    this._syncGridDisclosureSafety();
    this._syncHeadPin();
    this._syncDockRadius();
    // Put back before it was noted, and with nothing to draw.
    if (this.hasUpdated) this._syncNote();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this._onDashboard = undefined;
    // A card removed before it drew waits for nothing: the update it holds runs now, drawing
    // nothing off the page (`shouldUpdate`), its timer ends, and Lit is free to schedule the next
    // (`scheduleUpdate` holds no card off the page).
    // Put back before it drew, as a dashboard moving its cards does, it waits again for pending
    // files in `connectedCallback`, for what is left of the one timeout: the deadline stays.
    this._releaseFirstPaint?.();
    if (!this._futureConfig) this._stopCard();
  }

  private _stopCard(): void {
    this._forgetNote();
    this._stopZoneWatch?.();
    this._stopZoneWatch = undefined;
    // WebKit fires no blur on a card taken off the page while it holds focus, so the tab stop its
    // focus gave it is given up here (`focusCardItself`).
    Render.releaseCardItself(this.renderRoot.querySelector<HTMLElement>('ha-card'));
    this._stopAreaWatch();
    if (this._previewChoice !== undefined) this._setPreviewChoice(undefined);
    this.renderRoot.removeEventListener('focusout', this._forgetFoldedChip as EventListener);
    this._listenToUrl(false);

    this._stopWidthObserver();
    this._sidebarResize?.cancel();
    this._flushSidebarWidth();
    for (const surface of this._todoSurfaces.values()) surface.dispose();
    this._todoSurfaces.clear();
    // The card goes: the check-offs it made are sent now, once, and its lists let go (spec §13.1).
    this._todos?.release?.(this._todoHost);
    this._stopGridDisclosureObserver();
    this._stopHeadPinObserver();
    this._laneScrollArea?.removeEventListener('scroll', this._markLanesBeyond);
    this._laneScrollArea = null;
    this._dateColumnObserver?.disconnect();
    this._dateColumnObserver = null;
    this._dateColumnWatched = null;
    this._stopTitleScrollObserver();
    this._stopTitleFits();
    this._stopMonthList();
    this._stopMonthProbes();
    Menu.closeMenus(this.renderRoot);
    this._search?.close();
    this._datePicker?.close();
    this._dayPanel?.close();
    this._settleSearchRing();
    this._toolbarFontsCleanup?.();
    this._toolbarFontsCleanup = null;
    this._settleResetConfirmation();
    this._settleHomeConfirmation();
    if (this._legendFitRaf !== null) {
      cancelAnimationFrame(this._legendFitRaf);
      this._legendFitRaf = null;
    }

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
    this._swipeArrival = null;
    this._swipeMotion?.cancel();
    this._swipeMotion = null;
    this._bodyArrival = undefined;

    this._stopNowLineTimer();
    this._stopMidnightTimer();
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
    window.removeEventListener(Legend.LEGEND_CHANGED_EVENT, this._handleLegendChanged);
    window.removeEventListener('storage', this._handleStorageChanged);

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

    this._resizeObserver = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect?.width;

      if (typeof width === 'number' && width > 0) {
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
        if (this._syncMonthForm(layoutPx) && this.effectiveView === 'month') {
          this.requestUpdate();
        }
        this._scheduleLegendFit();
        this._scheduleWidthMeasurement(width);
      }

      // A Month line's tags and avatar give way to its title as the card narrows.
      this._fitMonthLineLabels();
      // A resize can change the time body's height, or a day column's width, without any
      // width threshold moving, so the grid's scale is re-read on every resize rather than
      // only after a re-render.
      this._scheduleGridScaleSync();
      // And whether more of a list's scrolling lanes lie past the events area's edge.
      this._markLanesBeyond();
      this._pinLaneNotice();
      // And whether the events area still scrolls up and down.
      this._syncAreaScrollStop();

      // A narrow month's list growing under a cap watches no box of its own room, so a cap that
      // moves is heard here, where it clamps the card or lets it grow again (`_watchMonthList`).
      if (this._monthListGrows) this._syncMonthListFit();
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
    const views = this._switcherViews;
    const thresholds = [
      ToolbarFold.switcherLabelWidth(views.length > 0 ? views : ViewConfig.VIEWS),
      this._toolbarLabelMinWidthPx,
      this._monthFit?.fullFromPx,
    ].filter((threshold): threshold is number => typeof threshold === 'number');
    // The month is drawn in the heading row, the calendar column's beside a docked sidebar.
    const band = (width: number | null): string =>
      width === null
        ? ''
        : thresholds
            .map((threshold) =>
              (threshold === this._monthFit?.fullFromPx ? this._calendarBodyWidth(width) : width) >=
              threshold
                ? 1
                : 0,
            )
            .join('');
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
    this._toolbarWidthPx = widthPx;
    if ((crossed || replanned || outgrew) && Config.resolveToolbar(this.config).show) {
      this.requestUpdate();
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
      this._handleWidthMeasured(widthPx);
    }, Constants.TIMING.WIDTH_SETTLE_DELAY);
  }

  //-----------------------------------------------------------------------------
  // NOW LINE
  //-----------------------------------------------------------------------------

  /**
   * Whether the card is currently drawing a now line that needs repainting.
   *
   * Both halves matter. Outside grid view there is no line, and with `show_now_line`
   * off there is none either — starting a timer for either case would make every list
   * card pay a repaint a minute for something it cannot display.
   */
  private get _wantsNowLine(): boolean {
    return (
      this.effectiveView === 'grid' &&
      ViewConfig.resolveTimeGridOption(this.config, 'show_now_line')
    );
  }

  /**
   * Starts or stops the now-line repaint to match what the card is currently rendering.
   *
   * Called from `updated()` rather than `connectedCallback`, because the view can change
   * after connection — a width fallback or an edit to `view` both flip it — and a timer
   * acquired once at connection would either never start or never stop.
   *
   * 🚨 The `isConnected` guard matches `_syncEntityColors`: Lit can still run `updated()`
   * after `disconnectedCallback` stopped the interval, and re-arming here would leave a
   * detached card ticking `requestUpdate` / `updateEvents` with nothing to tear it down
   * again until the element is reattached.
   */
  private _syncNowLineTimer(): void {
    if (!this.isConnected || !this._wantsNowLine || document.visibilityState === 'hidden') {
      this._stopNowLineTimer();
      return;
    }

    if (this._nowLineTimerId !== null) {
      return;
    }

    // Repaint as each minute begins. The pill on the axis reads the time, so a repaint at some
    // point in the minute would show the last minute for up to a minute more, where a line a
    // pixel short of its place showed nothing anyone could read. Armed again from the clock each
    // time rather than repeated, so a tab the browser throttled catches up at once rather than
    // drifting, and skips the minutes it slept through.
    const minute = Constants.TIMING.NOW_LINE_INTERVAL;
    this._nowLineTimerId = window.setTimeout(
      () => {
        this._nowLineTimerId = null;
        this._tickNowLine();
        this._syncNowLineTimer();
      },
      minute - (Date.now() % minute),
    );

    // Keep the key across stops so a hidden or disconnected card can detect that midnight
    // passed before the timer was reacquired. The midnight timer runs in a hidden tab, and
    // records the day it loaded for (`_claimRollover`); otherwise this loads through the
    // cache, as the tick does (`_tickNowLine`).
    const dayKey = FormatUtils.getLocalDateKey(new Date());
    if (this._nowLineDayKey !== null && dayKey !== this._nowLineDayKey) {
      this._nowLineDayKey = dayKey;
      Logger.debug('Local day rolled over while the now-line timer was stopped, refreshing events');
      this.updateEvents('cache');
      return;
    }

    this._nowLineDayKey = dayKey;
  }

  private _stopNowLineTimer(): void {
    if (this._nowLineTimerId !== null) {
      clearTimeout(this._nowLineTimerId);
      this._nowLineTimerId = null;
    }
  }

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

    return shedding || this._windowFollowsToday;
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
   * it, and record that day (`_nowLineDayKey`). The timer records it the same way, so of the
   * timer and the line only the first to see the new day loads, and the other only repaints. The
   * cache cannot promise that on its own: a window with no events is kept for seconds only, and a
   * browser may keep nothing.
   *
   * @returns False where the line has already loaded the new day
   */
  private _claimRollover(): boolean {
    if (!this._wantsNowLine) return true;
    const dayKey = FormatUtils.getLocalDateKey(new Date());
    if (this._nowLineDayKey === dayKey) return false;
    this._nowLineDayKey = dayKey;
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
   * show_past_events off.
   */
  private get _wantsNowBoundary(): boolean {
    return (
      this.effectiveView === 'list' ||
      this.effectiveView === 'column' ||
      this.effectiveView === 'month' ||
      (this.effectiveView === 'grid' && !this._wantsNowLine)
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
    const events = this._shownEvents;
    const config = this.effectiveConfig;

    // An armed timer computed from these same events is still right until it fires: no
    // boundary lies between the moment it was computed and the one it waits for, and a
    // later moment cannot add one. So the renders in between skip the scan.
    const next =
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
      this.requestUpdate();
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
   * Repaints the now line, and the whole card when the local day has rolled over.
   *
   * The rollover check is why this is not simply `requestUpdate()`. At midnight every
   * day header is wrong, "today" has moved to a different column and the events on
   * screen are a day out of date — a repaint would move the line to the top of a column
   * that is no longer today. Loading again is the only thing that fixes that. A grid whose window
   * moves at midnight, by shedding columns or by following today, has a midnight timer of its own,
   * which may have loaded the new day already and recorded it, so the line sees no rollover then
   * (`_claimRollover`). The load goes through the cache, as the timer's does, so it
   * fetches only where nothing fresh is stored for the new window: another card on the same
   * calendars may have fetched it a moment before.
   */
  private _tickNowLine(): void {
    const dayKey = FormatUtils.getLocalDateKey(new Date());

    if (this._nowLineDayKey !== null && dayKey !== this._nowLineDayKey) {
      this._nowLineDayKey = dayKey;
      Logger.debug('Local day rolled over, refreshing events');
      this.updateEvents('cache');
      return;
    }

    this._nowLineDayKey = dayKey;
    this._repaintInPlace();
  }

  /**
   * Draws the card again for something that moves no block: the clock, or a to-do's status. Not a
   * bare request, so Grid refits nothing for it (`_gridDisclosureChanged`).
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
   * progress bar, is on screen. Otherwise the next local midnight, which moves the mark of today, "Today"
   * and "Tomorrow", a countdown or count-up that names days, the day counter, and the dimming of
   * a past all-day event or empty day, on every card. Sooner where the forecast turns stale
   * before then (`_weatherStale`). Null where the now line's own tick repaints every minute
   * anyway.
   *
   * @param now - Epoch milliseconds
   * @returns Epoch milliseconds, or null
   */
  private _nextClockRepaint(now: number): number | null {
    if (this._wantsNowLine) return null;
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
    const today = new Date(now);
    // One second past, so the render reads the new day even if the timer fires a little early.
    // Built from local fields, so a DST night is as long as it really is.
    const midnight = Zone.at(
      Zone.year(today),
      Zone.month(today),
      Zone.date(today) + 1,
      0,
      0,
      1,
    ).getTime();

    return this._drawsMovingClockText(now, midnight)
      ? Math.min(now + Constants.TIMING.CLOCK_TICK_INTERVAL, midnight)
      : midnight;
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
   */
  private _syncClockTimer(): void {
    const next =
      this.isConnected && document.visibilityState !== 'hidden'
        ? this._nextClockRepaint(Date.now())
        : null;

    if (next === null) {
      this._stopClockTimer();
      return;
    }

    this._stopClockTimer();
    this._clockTimerAt = next;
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

    this._coreConditions.sync(this.hass, Visibility.entriesCoreConditions(entities));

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
   * is not a bare request: it refits no block (`_gridDisclosureChanged`).
   */
  private _tickClock(): void {
    Logger.debug(`Clock repaint due ${new Date(this._clockTimerAt ?? Date.now()).toISOString()}`);
    this._clockTimerId = null;
    this._clockTimerAt = null;
    this._repaintInPlace();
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
    if (args[0] === undefined) {
      this._bareUpdatePending = true;
      if (!this._repaintingInPlace) {
        this._bareUpdateRequests = (this._bareUpdateRequests ?? 0) + 1;
      }
    }
    super.requestUpdate(...args);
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
    const bare = this._bareUpdatePending;
    this._bareUpdatePending = false;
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

    const watched = HassRelevance.watchedEntityIds(this.config, this.hass);
    // An overlay's lists are its opener's, as the opener read them: a linked list's label can name
    // a person or a calendar the overlay's own `entities` do not (backlog item 481).
    const lists = this.overlayFrame?.todos?.lists;
    return HassRelevance.hassChangeIsVisible(
      changedProps.get('hass') as Types.Hass | undefined,
      this.hass,
      lists === undefined
        ? watched
        : new Set([...watched, ...HassRelevance.configEntityIds(lists)]),
    );
  }

  private _stopWidthObserver(): void {
    this._resizeObserver?.disconnect();
    this._resizeObserver = null;

    if (this._widthSettleTimerId !== null) {
      clearTimeout(this._widthSettleTimerId);
      this._widthSettleTimerId = null;
    }

    if (this._gridScaleRaf !== null) {
      cancelAnimationFrame(this._gridScaleRaf);
      this._gridScaleRaf = null;
    }
  }

  //-----------------------------------------------------------------------------
  // PINNED ROWS
  //-----------------------------------------------------------------------------

  /**
   * The rows of the current layout that may stay at the top of the events area while it scrolls:
   * a grid's head and the box holding its all-day band, a column view's grid of day headers, or a
   * wide month's weekday names. A narrow month and a list pin nothing. Crammed days pin as any do:
   * they scroll sideways in the area too (`days-scroll`, backlog item 663).
   *
   * @returns The parts, or `null` where nothing pins
   */
  private _headPinParts(): HeadPinParts | null {
    if (!this.isConnected) return null;
    const root = this.renderRoot;
    let parts: Omit<HeadPinParts, 'area'> | null = null;
    switch (this.effectiveView) {
      case 'grid': {
        const head = root.querySelector<HTMLElement>('.grid-head');
        const band = head?.parentElement?.querySelector<HTMLElement>(':scope > .grid-allday-row');
        if (head && band) {
          parts = { kind: 'grid', head, band, grid: head.parentElement! };
        }
        break;
      }
      case 'column': {
        const grid = root.querySelector<HTMLElement>('.column-grid');
        if (grid) parts = { kind: 'column', head: grid, grid };
        break;
      }
      case 'month': {
        const head = root.querySelector<HTMLElement>(
          '.month-container:not(.month-narrow) > .month-weekdays',
        );
        if (head) parts = { kind: 'month', head, grid: head.parentElement! };
        break;
      }
      case 'list': {
        const head = root.querySelector<HTMLElement>('.lane-matrix > .lane-heads');
        if (head) parts = { kind: 'lanes', head, grid: head.parentElement! };
        break;
      }
    }
    const area = parts?.grid.closest<HTMLElement>('.content-container');
    return parts && area ? { ...parts, area } : null;
  }

  /**
   * Keeps the rows above what scrolls pinned to the top of the events area while the area
   * scrolls and they leave it room (`HeadPin.headPin`), and lets them scroll with the rest
   * otherwise, by `data-pinned`, which the stylesheet makes sticky: on a grid's head, and on the
   * box holding its all-day band while the band stays with it (the head is then marked `alone`
   * where it stays without the band), on a column view's grid, whose day headers then stick (with
   * lanes, its whole band, the week numbers and the corner included), and on a wide month's
   * weekday names.
   *
   * While anything is pinned its height is written on the area as
   * `--calendar-card-pinned-head-height`, which the stylesheet gives what scrolls under it as a
   * scroll margin, so an event or a day that takes focus, or that a search rings, is scrolled into
   * view below the pinned rows rather than under them. A column view drawing lanes also writes
   * its week numbers' row height there (`--calendar-card-pinned-week-row-height`), which sets its
   * day headers under the week numbers. The area carries no style binding of its own, so nothing
   * else writes either property.
   *
   * Read by a resize observer on the rows, what holds them and the area rather than once per
   * render: a header grows with weather and fonts that arrive after it is drawn, the grid with
   * its hours, and the area with the card. Bound again only when one of them is replaced, which
   * the observer then reads at once. Pinning moves nothing in the layout, so a reading cannot
   * change the sizes it was taken from.
   */
  private _syncHeadPin(): void {
    const parts = typeof ResizeObserver === 'undefined' ? null : this._headPinParts();
    if (!parts) {
      this._stopHeadPinObserver();
      return;
    }
    const watched = this._headPinWatched;
    if (
      watched?.kind === parts.kind &&
      watched.head === parts.head &&
      watched.band === parts.band &&
      watched.grid === parts.grid &&
      watched.area === parts.area
    ) {
      this._watchEntryHeaders(parts);
      // A new gutter can leave every size the observer watches as it was.
      this._writeBandGap(parts, this._readBandGap(parts));
      return;
    }

    this._stopHeadPinObserver();
    this._headPinWatched = parts;
    this._headPinObserver = new ResizeObserver(() => {
      const current = this._headPinWatched;
      if (!current) return;
      // Read before anything is written, so neither write lays the card out again for a read.
      const gap = this._readBandGap(current);
      this._applyHeadPin(current);
      this._writeBandGap(current, gap);
    });
    for (const target of new Set([parts.head, parts.band, parts.grid, parts.area])) {
      if (target) this._headPinObserver.observe(target);
    }
    this._watchEntryHeaders(parts);
    this._writeBandGap(parts, this._readBandGap(parts));
  }

  /**
   * Watches a column view's day headers while a day draws an overdue entry. The entry takes a
   * second line under its date, or goes back up to it, by the padding its header keeps, which
   * changes the header's border box and no content box a resize observer reports by default, and
   * which the grid's own size need not follow where another day is taller. A card without an
   * entry watches none, so it observes what it always did.
   *
   * @param parts - The rows and the area
   */
  private _watchEntryHeaders(parts: HeadPinParts): void {
    const observer = this._headPinObserver;
    if (!observer) return;
    const wanted =
      parts.kind === 'column' && parts.grid.querySelector(':scope > .day-column > .todo-entry-date')
        ? new Set(parts.grid.querySelectorAll(':scope > .day-column > .column-day-header'))
        : new Set<Element>();
    for (const header of this._headPinHeaders) {
      if (wanted.has(header)) continue;
      observer.unobserve(header);
      this._headPinHeaders.delete(header);
    }
    for (const header of wanted) {
      if (this._headPinHeaders.has(header)) continue;
      observer.observe(header, { box: 'border-box' });
      this._headPinHeaders.add(header);
    }
  }

  /**
   * Reads the pinned rows and the area once and marks what stays (`_syncHeadPin`).
   *
   * @param parts - The rows and the area
   */
  private _applyHeadPin(parts: HeadPinParts): void {
    const { area } = parts;
    const height = (element: Element) => element.getBoundingClientRect().height;
    let headPx: number;
    let bandPx = 0;
    let weekRowPx: number | null = null;
    if (parts.kind === 'grid') {
      headPx = height(parts.head);
      // The band's box spans the head's rows too. Without banners it holds only the rule under
      // the headers, which stays with them.
      const boxPx = height(parts.band!);
      if (parts.band!.querySelector(':scope > .grid-allday-band')) bandPx = boxPx - headPx;
      else headPx = boxPx;
    } else if (parts.kind === 'column') {
      // With lanes the whole band stays, the week numbers' row and the corner included, as List's
      // row naming the lanes does, and the headers stay under the week numbers, by that row's
      // height: the grid's first track, which no sticky offset moves.
      const laneBand = parts.grid.querySelector(':scope > .lane-band');
      if (laneBand) {
        headPx = height(laneBand);
        weekRowPx = parseFloat(getComputedStyle(parts.grid).gridTemplateRows) || 0;
      } else {
        const headers = parts.grid.querySelectorAll(':scope > .day-column > .column-day-header');
        headPx = Math.max(0, ...Array.from(headers, height));
      }
    } else {
      headPx = height(parts.head);
    }

    const pin = HeadPin.headPin(headPx, bandPx, area.clientHeight, area.scrollHeight);
    if (parts.kind === 'grid') {
      if (pin === 'none') parts.head.removeAttribute('data-pinned');
      else parts.head.setAttribute('data-pinned', pin === 'head' ? 'alone' : '');
      parts.band!.toggleAttribute('data-pinned', pin === 'all');
    } else {
      parts.head.toggleAttribute('data-pinned', pin !== 'none');
    }

    if (pin === 'none') area.style.removeProperty(HeadPin.PINNED_HEAD_HEIGHT_PROPERTY);
    else {
      const pinnedPx = pin === 'all' ? headPx + bandPx : headPx;
      area.style.setProperty(HeadPin.PINNED_HEAD_HEIGHT_PROPERTY, `${pinnedPx}px`);
    }
    if (pin === 'none' || weekRowPx === null) {
      area.style.removeProperty(HeadPin.PINNED_WEEK_ROW_HEIGHT_PROPERTY);
    } else {
      area.style.setProperty(HeadPin.PINNED_WEEK_ROW_HEIGHT_PROPERTY, `${weekRowPx}px`);
    }
  }

  /**
   * The gutter a grid's all-day band lays its days out with, in pixels, where the browser has no
   * subgrids. There the band is a grid of its own, laid out with the grid's gutter and started one
   * gutter before the first day (the `@supports not (grid-template-columns: subgrid)` block in
   * rendering/styles.ts). The gutter as written cannot be trusted there: a percentage, also one
   * reached through a variable, resolves against the band's own width rather than the grid's, and
   * a negative `calc()` clamps the gap to 0 while turning the offset into a positive margin. So it
   * is always read from the layout, between the first two days' headers, at least 0, and the band
   * takes that one value for both. A single day needs no gutter at all: the band's empty first
   * track and its offset cancel whatever it is. The headers are read in viewport pixels, which a
   * scaled ancestor shrinks, so the reading is divided by the grid's scale.
   *
   * @param parts - The rows and the area
   * @returns The gutter, or `null` where nothing can be read: with subgrids, without a band, or
   *   with the grid collapsed to no width, where the band takes the gutter as written
   */
  private _readBandGap(parts: HeadPinParts): string | null {
    if (parts.kind !== 'grid' || Lanes.supportsSubgrid()) return null;
    const { grid } = parts;
    if (!grid.querySelector(':scope > .grid-allday-row > .grid-allday-band')) return null;
    const headers = grid.querySelectorAll(':scope > .grid-head > .grid-day-header');
    if (headers.length < 2) return '0px';
    const drawn = grid.getBoundingClientRect().width;
    const laid = grid.offsetWidth;
    // Collapsed, as under scaleX(0) or display: none, the headers' distance says nothing, and a
    // reveal by a transform alone sends no resize: the next update or resize measures again.
    if (!(drawn > 0 && laid > 0)) return null;
    const a = headers[0].getBoundingClientRect();
    const b = headers[1].getBoundingClientRect();
    return `${Math.max(0, b.left - a.right, a.left - b.right) / (drawn / laid)}px`;
  }

  /**
   * Writes the band's gutter (`_readBandGap`) as `--calendar-card-grid-gap-px` on the grid, or
   * takes it away, only where it changed.
   *
   * @param parts - The rows and the area
   * @param gap - The gutter, or `null` for none
   */
  private _writeBandGap(parts: HeadPinParts, gap: string | null): void {
    const { style } = parts.grid;
    if (style.getPropertyValue(BAND_GAP_PROPERTY) === (gap ?? '')) return;
    if (gap === null) style.removeProperty(BAND_GAP_PROPERTY);
    else style.setProperty(BAND_GAP_PROPERTY, gap);
  }

  private _stopHeadPinObserver(): void {
    this._headPinObserver?.disconnect();
    this._headPinObserver = null;
    this._headPinHeaders.clear();
    this._headPinWatched?.area.style.removeProperty(HeadPin.PINNED_HEAD_HEIGHT_PROPERTY);
    this._headPinWatched?.area.style.removeProperty(HeadPin.PINNED_WEEK_ROW_HEIGHT_PROPERTY);
    this._headPinWatched = null;
  }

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

    this._gridScaleRaf = requestAnimationFrame(() => {
      this._gridScaleRaf = null;
      this._syncCascadeThreshold();
      this._syncOverflowStrip();
      this._syncMonthCapacity();
    });
  }

  /**
   * Re-reads the scale the grid is drawn at and re-renders once if it moved the cascade's
   * threshold.
   *
   * Stable by construction: the inputs are the time body's height, the event font size and
   * a block's vertical chrome, and none of them depends on how events are laid out, so the
   * render this triggers measures the same scale and stops. Raising takes effect at once;
   * lowering waits out a little hysteresis, so a resize across a step boundary cannot flip
   * the layout back and forth. See `grid-cascade-threshold.ts`.
   */
  private _syncCascadeThreshold(): void {
    if (
      !this.isConnected ||
      this.effectiveView !== 'grid' ||
      ViewConfig.resolveTimeGridOption(this.effectiveConfig, 'overlap_layout') !== 'cascade'
    ) {
      return;
    }

    const band = GridUtils.resolveBand(
      ViewConfig.resolveTimeGridOption(this.effectiveConfig, 'start_time'),
      ViewConfig.resolveTimeGridOption(this.effectiveConfig, 'end_time'),
    );
    const previous = this._cascadeThresholds;
    const next = CascadeThreshold.cascadeThresholdsMin(
      CascadeThreshold.measureCascadeThreshold(this.renderRoot),
      band.endMin - band.startMin,
      TextScale.textScalesIn(this.effectiveConfig),
      previous,
    );
    // Against what the last render laid out with, which for a scale it had not seen yet was
    // the threshold at 1.
    const moved = [...next].filter(
      ([scale, min]) => min !== CascadeThreshold.thresholdForScale(previous, scale),
    );

    this._cascadeThresholds = next;

    if (moved.length > 0) {
      Logger.debug(
        `Cascade threshold ${moved
          .map(([scale, min]) => {
            const from = CascadeThreshold.thresholdForScale(previous, scale);
            return `${scale === 1 ? '' : `at ${scale}x `}${from} -> ${min}`;
          })
          .join(', ')} minutes`,
      );
      this.requestUpdate();
    }
  }

  /**
   * Re-reads the width the grid's `+N` strip needs and re-renders once if it moved.
   *
   * Both overlap layouts draw the strip, so unlike the threshold this is not gated on the
   * cascade. Stable for the same reason: a day column's width and the label's font do not
   * depend on how wide the strip is drawn, so the render this triggers measures the same
   * and stops. Nothing is measured, or redrawn, while no strip is on screen. See
   * `grid-overflow-strip.ts`.
   */
  private _syncOverflowStrip(): void {
    if (!this.isConnected || this.effectiveView !== 'grid') {
      return;
    }

    const next = OverflowStrip.overflowStripPct(
      OverflowStrip.measureOverflowStrip(this.renderRoot),
      this._overflowStripPct,
    );

    if (next !== this._overflowStripPct) {
      Logger.debug(`Overflow strip ${this._overflowStripPct} -> ${next}% of a day column`);
      this._overflowStripPct = next;
      this.requestUpdate();
    }
  }

  /**
   * Writes a wide month's floors, re-reads how many lines fit under a month day's date and how
   * many an event set at each `text_scale` takes, and re-renders once if either moved.
   *
   * Stable by construction. The card's height is a slot's or a declared one, known before
   * anything is drawn; the floors are read from fonts alone (`MonthRender.measureMonthFloors`)
   * and written only when they change, onto the month's style where no render binds them; and a
   * row's height follows from those, never from the capacity, so nothing the render this
   * triggers draws can change what it reads. Nothing is read while the month is not on screen
   * or not laid out, which keeps the last floors and capacity rather than collapsing them.
   */
  private _syncMonthCapacity(): void {
    if (!this.isConnected || this.effectiveView !== 'month') return;

    this._writeMonthFloors();
    const scaleLines = MonthRender.measureMonthScaleLines(this.renderRoot);
    const scalesMoved =
      scaleLines !== null &&
      (scaleLines.size !== this._monthScaleLines.size ||
        [...scaleLines].some(([scale, lines]) => this._monthScaleLines.get(scale) !== lines));
    if (scalesMoved) {
      Logger.debug(`Month lines by text scale: ${JSON.stringify([...scaleLines])}`);
      this._monthScaleLines = scaleLines;
    }
    const next = MonthRender.measureMonthCapacity(this.renderRoot);
    const capacityMoved = next !== null && next !== this._monthCapacity;
    if (capacityMoved) {
      Logger.debug(`Month line capacity ${this._monthCapacity} -> ${next}`);
      this._monthCapacity = next;
    }
    if (scalesMoved || capacityMoved) this.requestUpdate();
  }

  /**
   * Writes a wide month's floors on it (`MonthRender.MONTH_FLOOR_PROPERTIES`), straight onto its
   * style and only where they changed, as `_writeMonthListMin` writes the day list's least, so it
   * costs no render. A month not laid out writes nothing and keeps what it had, or the
   * stylesheet's estimate before the first.
   */
  private _writeMonthFloors(): void {
    const month = this.renderRoot.querySelector<HTMLElement>('.month-container:not(.month-narrow)');
    const floors = month ? MonthRender.measureMonthFloors(month) : null;
    if (!month || !floors) return;
    for (const key of ['week', 'month'] as const) {
      const value = `${floors[key]}px`;
      const property = MonthRender.MONTH_FLOOR_PROPERTIES[key];
      if (month.style.getPropertyValue(property) !== value) {
        month.style.setProperty(property, value);
      }
    }
  }

  /**
   * Watches a wide month's three probes for a change of size, as a font loading or a theme makes,
   * and syncs the floors and the capacity from its callback. Re-aimed whenever the probes drawn
   * are other elements, as after a switch between the forms; no month, no watch.
   */
  private _watchMonthProbes(): void {
    const probes =
      this.isConnected && this.effectiveView === 'month'
        ? [
            ...this.renderRoot.querySelectorAll<HTMLElement>(
              `.month-container > .${MonthRender.MONTH_PROBE_CLASS}`,
            ),
          ]
        : [];
    if (
      probes.length === this._monthProbes.length &&
      probes.every((probe, index) => probe === this._monthProbes[index])
    ) {
      return;
    }
    this._stopMonthProbes();
    this._monthProbes = probes;
    if (probes.length === 0 || typeof ResizeObserver === 'undefined') return;
    this._monthProbeWatch = new ResizeObserver(() => this._syncMonthCapacity());
    for (const probe of probes) this._monthProbeWatch.observe(probe);
  }

  /** Stops watching a wide month's probes. */
  private _stopMonthProbes(): void {
    this._monthProbeWatch?.disconnect();
    this._monthProbeWatch = null;
    this._monthProbes = [];
  }

  /**
   * Fits a narrow month's list to its room: measures the day's rows, staged beside the list, and
   * the room (`MonthListFit.measureMonthList`), decides how many fit (`MonthListFit.fitMonthList`),
   * and re-renders once if that is another number or another day than the list draws. Called
   * after every update, and from a resize observer on what the fit is read from
   * (`_watchMonthList`), so a font that loads, a width that changes the rows or a card that changes
   * height fits it again before the frame is painted.
   *
   * Stable by construction. The rows are staged whatever the list draws, and the room is the rows'
   * box, which the list's flexible height sets whatever is in it; a list that grows under a cap
   * takes the cap less everything else, which the rows it draws do not change either. So the
   * render this triggers reads the same and fits the same. Nothing is read while the list is not
   * on screen or not laid out: the list keeps its last fit, and a day it has not fitted draws
   * "+N more" alone until it is shown.
   */
  private _syncMonthListFit(): void {
    const drawn = this.isConnected ? this._monthListDrawn : null;
    // A list that scrolls lists every row, so there is nothing to fit: only what it has below what
    // it shows, for its pill, which changes with its size as well as with its scroll.
    if (this._monthListScrolls) {
      this._watchMonthList();
      if (!drawn) return;
      this._writeMonthListMin();
      this._syncMonthListScroll(drawn.day);
      return;
    }
    this._watchMonthList();
    if (!drawn) return;
    this._writeMonthListMin();
    if (drawn.count === 0) return;
    const geometry = MonthListFit.measureMonthList(this.renderRoot, this._monthListGrows);
    if (!geometry) return;
    const shown = MonthListFit.fitMonthList(geometry);
    // A pick held in the list this render drew waits for this fit, the first made after it, and
    // the next render rings its row or routes it behind "+N more" (`_syncSearchRing`).
    const ring = this._searchRing;
    const settlesRing = ring !== null && this._searchRingPending && !ring.listFitted;
    if (ring && settlesRing) ring.listFitted = true;
    const fit = this._monthListFit;
    if (fit?.day === drawn.day && fit.shown === shown) {
      if (settlesRing) this.requestUpdate();
      return;
    }
    Logger.debug(`Month list ${drawn.day}: ${shown} of ${drawn.count} events fit`);
    this._monthListFit = { day: drawn.day, shown };
    this.requestUpdate();
  }

  /**
   * Whether a narrow month's list lists every event of its day and scrolls them in its room, under
   * weeks that stay where they are, rather than listing the ones that fit and "+N more": in the
   * overlay alone. There the card is all the screen shows, so the room under its weeks is all the
   * list can have, and nothing outside the card scrolls for a scroll inside it to fight. On a
   * dashboard the page scrolls, and a list that scrolled inside it would take the page's scroll
   * wherever a finger landed on it.
   */
  private get _monthListScrolls(): boolean {
    return this._drawsNarrowMonth && this.overlayFrame !== undefined;
  }

  /**
   * Brings a narrow month's list that scrolls to its top when it is drawn for another day, and
   * counts what it has below what it shows.
   *
   * @param day - The day the list is drawn for, `YYYY-MM-DD`
   */
  private _syncMonthListScroll(day: string): void {
    const box = this._monthListScroller;
    if (!box) return;
    if (this._monthListScrolledDay !== day) {
      this._monthListScrolledDay = day;
      box.scrollTop = 0;
    }
    this._countMonthListBelow(box, day);
  }

  /** A narrow month's list that scrolls, where one is drawn. */
  private get _monthListScroller(): HTMLElement | null {
    return this.renderRoot.querySelector<HTMLElement>(
      `.month-day-list > .month-day-list-rows.${MonthRender.MONTH_LIST_SCROLLS_CLASS}`,
    );
  }

  /**
   * Counts the events of a narrow month's list that scrolls that end below where its rows come to
   * rest, the top of the room it keeps at its foot (its bottom padding), and draws its pill again
   * where the count changed. A row cut there counts, as "+N more" on a dashboard counts every row
   * it does not show whole, unless by a pixel or less, which rounding leaves. Read in the page's
   * pixels, with the padding scaled to match, so a list read while the overlay grows counts as it
   * will once it has.
   *
   * @param box - The list's rows' box
   * @param day - The day it is drawn for
   */
  private _countMonthListBelow(box: HTMLElement, day: string): void {
    const rect = box.getBoundingClientRect();
    if (!(rect.height > 0)) return;
    const laid = box.offsetHeight;
    const scale = laid > 0 && Math.abs(rect.height - laid) >= 1 ? rect.height / laid : 1;
    const rest =
      rect.bottom - (Number.parseFloat(getComputedStyle(box).paddingBottom) || 0) * scale;
    // At its end nothing is below, however a fractional scroll rounds.
    const atEnd = box.scrollTop >= box.scrollHeight - box.clientHeight - 1;
    let count = 0;
    for (const row of atEnd ? [] : box.querySelectorAll('td.event')) {
      if (row.getBoundingClientRect().bottom > rest + 1) count += 1;
    }
    const known = this._monthListBelow;
    if (known?.day === day && known.count === count) return;
    this._monthListBelow = { day, count };
    this.requestUpdate();
  }

  /** Counts a scrolling list's rows below anew as it scrolls. */
  private readonly _onMonthListScroll = (ev: Event): void => {
    const day = this._monthListDrawn?.day;
    if (day && ev.currentTarget instanceof HTMLElement) {
      this._countMonthListBelow(ev.currentTarget, day);
    }
  };

  /**
   * Scrolls a narrow month's list that scrolls down by most of what it shows, for its pill, so the
   * row cut at its foot comes near its top; all the way where less than a row would be left. At
   * once where the system asks for less motion.
   */
  private readonly _pageMonthList = (): void => {
    const box = this._monthListScroller;
    if (!box) return;
    const shown = box.clientHeight - (Number.parseFloat(getComputedStyle(box).paddingBottom) || 0);
    const step = Math.max(shown * 0.8, 1);
    const left = box.scrollHeight - box.clientHeight - box.scrollTop;
    box.scrollBy({
      top: left - step < MONTH_LIST_PAGE_REST ? Math.max(left, step) : step,
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    });
  };

  /**
   * Whether a narrow month's list grows with its day under a cap, rather than taking a fixed room:
   * never in a Sections slot, which the card fills (`MonthRender.monthNarrowGrows`).
   */
  private get _monthListGrows(): boolean {
    return (
      this._drawsNarrowMonth &&
      !this._holdsSectionsSlot &&
      MonthRender.monthNarrowGrows(this.config)
    );
  }

  /**
   * Writes the least a narrow month's list may be on it (`MonthRender.MONTH_LIST_MIN_PROPERTY`),
   * straight onto its style and only when it changed, as `_writeMonthFloors` writes a wide
   * month's floors, so it costs no render. A list not laid out writes nothing and keeps what it
   * had, or the stylesheet's estimate before the first.
   */
  private _writeMonthListMin(): void {
    const list = this.renderRoot.querySelector<HTMLElement>('.month-day-list');
    const least = list
      ? MonthListFit.measureMonthListMin(this.renderRoot, this._monthListParts)
      : null;
    if (!list || least === null) return;
    const value = `${least}px`;
    if (list.style.getPropertyValue(MonthRender.MONTH_LIST_MIN_PROPERTY) !== value) {
      list.style.setProperty(MonthRender.MONTH_LIST_MIN_PROPERTY, value);
    }
  }

  /**
   * Watches what a narrow month's list is fitted from for a change of size: the staged rows, and
   * the rows' box where it is the room. A list that grows under a cap leaves its box out, as that
   * changes with every fit and sets nothing. A list that scrolls stages nothing, and its box and
   * the rows in it are watched instead, for the count its pill shows (`_countMonthListBelow`).
   * Re-aimed whenever those are other elements, as after a day without events or a switch of form;
   * no list, no watch.
   *
   * A growing list's room is its cap, which no box here follows. A cap that clamps the card, or
   * stops clamping it, resizes the card, which the card's own resize observer hears
   * (`_startWidthObserver`); one in a viewport unit moves with the viewport, so the list also
   * listens for the window's resize while it grows. A cap a CSS variable moves without resizing
   * anything is fitted again on the next render, which reads it afresh; nothing polls for it.
   */
  private _watchMonthList(): void {
    const targets: Element[] = [];
    if (this.isConnected && this._monthListDrawn) {
      const staged = this.renderRoot.querySelector(
        `.${MonthRender.MONTH_LIST_PROBE_CLASS} > .month-day-table`,
      );
      const box = this._monthListGrows
        ? null
        : this.renderRoot.querySelector('.month-day-list > .month-day-list-rows');
      const rows = this._monthListScrolls ? box?.querySelector(':scope > .month-day-table') : null;
      if (staged) targets.push(staged);
      if (box) targets.push(box);
      if (rows) targets.push(rows);
    }
    const grows = targets.length > 0 && this._monthListGrows;
    if (
      targets.length === this._monthListWatched.length &&
      targets.every((target, index) => target === this._monthListWatched[index]) &&
      grows === this._monthListViewportWatched
    ) {
      return;
    }
    this._stopMonthList();
    this._monthListWatched = targets;
    if (targets.length === 0 || typeof ResizeObserver === 'undefined') return;
    this._monthListWatch = new ResizeObserver(() => this._syncMonthListFit());
    for (const target of targets) this._monthListWatch.observe(target);
    if (grows) {
      window.addEventListener('resize', this._onMonthListViewport);
      this._monthListViewportWatched = true;
    }
  }

  /** Stops watching a narrow month's list, and the viewport for it, leaving its fit. */
  private _stopMonthList(): void {
    this._monthListWatch?.disconnect();
    this._monthListWatch = null;
    this._monthListWatched = [];
    if (this._monthListViewportWatched) {
      window.removeEventListener('resize', this._onMonthListViewport);
      this._monthListViewportWatched = false;
    }
  }

  /**
   * The row or "+N more" of a narrow month's list that has focus, or null: anything focused in
   * its rows' box, which a new fit can take away.
   */
  private _focusedMonthListPart(): HTMLElement | null {
    const active = this._focusedInCard();
    return active instanceof HTMLElement && active.closest('.month-day-list > .month-day-list-rows')
      ? active
      : null;
  }

  /**
   * Whether the render just made took away the row or "+N more" of a narrow month's list that had
   * focus, leaving focus nowhere in the card, as a new fit or a to-do that leaves can; and whether
   * the list still lists the day it did then. Read before the to-dos' rows play, which put back a
   * copy of a row that left.
   *
   * @returns Null where it was not taken
   */
  private _monthListFocusTaken(): { readonly sameDay: boolean } | null {
    const before = this._monthListFocus;
    this._monthListFocus = null;
    if (!before || before.part.isConnected || this.shadowRoot?.activeElement) return null;
    return { sameDay: before.day !== null && before.day === this._monthListDrawn?.day };
  }

  /**
   * Gives focus a place to go once the render just made took away the row or "+N more" of a narrow
   * month's list that had it (`_monthListFocusTaken`): the list's "+N more", which now stands for
   * that row, else the selected day's cell, without scrolling. Nothing when anything in the card
   * holds focus, as a to-do's chain may have given it on the day still listed (spec §13.3).
   */
  private _keepMonthListFocus(): void {
    if (this.shadowRoot?.activeElement) return;
    const more = this.renderRoot.querySelector<HTMLElement>(
      '.month-day-list > .month-day-list-rows > .month-day-list-more',
    );
    const target =
      more ?? (this._drawsNarrowMonth ? this._monthCellFor(this._monthSelectedDay()) : null);
    target?.focus({ preventScroll: true });
  }

  /**
   * Decides the month's form at the card's width: narrow below `month → min_day_width` a day,
   * wide again only once a day is `MONTH_NARROW_HYSTERESIS` past it (`MonthDay.monthNarrowAt`).
   * Its own state, apart from shedding columns and from List's fallback, neither of which a
   * month uses. Decided whatever the view, so a switch to month draws the form the width asks
   * for at once; and from the card's width alone, which its content does not set, so the form
   * cannot feed back into the width it was decided from.
   *
   * @param widthPx - The card's width, or the width last measured
   * @returns Whether the form changed
   */
  private _syncMonthForm(widthPx: number | null = this._monthWidthPx): boolean {
    this._monthWidthPx = widthPx;
    if (widthPx === null) return false;
    const weekNumbers =
      ViewConfig.resolveViewOption(this.config, 'show_week_numbers', 'month') !== null;
    const dayWidth = MonthDay.monthDayWidth(widthPx, weekNumbers);
    const next = MonthDay.monthNarrowAt(
      dayWidth,
      ViewConfig.resolveMonthOption(this.config, 'min_day_width'),
      this._monthNarrow,
    );
    if (next === this._monthNarrow) return false;
    Logger.debug(`Month ${next ? 'narrow' : 'wide'} at ${Math.round(widthPx)}px`);
    this._holdMonthFocus();
    this._monthNarrow = next;
    return true;
  }

  /**
   * Notes the day of the month's part that holds focus as its form is about to change, which
   * draws every part afresh: a day's cell, a wide day's line or "+N more", or anything in a narrow
   * month's list, which belongs to the day selected. That day becomes the tab stop, and its cell
   * takes focus once the new form is drawn (`_keepMonthFormFocus`). Nothing when focus is anywhere
   * else, in the card or out of it.
   */
  private _holdMonthFocus(): void {
    if (this.effectiveView !== 'month') return;
    const active = this._focusedInCard();
    if (!(active instanceof HTMLElement)) return;
    let day: Date | null = null;
    const cell = Activation.monthCellOn(active);
    if (cell !== undefined) {
      day = new Date(cell);
    } else if (active.closest('.month-day-list')) {
      day = this._monthSelectedDay();
    } else if (active.closest('.month-container')) {
      const key = MonthRender.monthItemDay(active.id);
      day = key === null ? null : Paging.pageStart(key);
    }
    if (day === null) return;
    this._monthFocusDay = FormatUtils.getLocalDateKey(day);
    this._monthFormFocus = true;
  }

  /**
   * Gives focus to the cell of the day whose part held it as the month's form changed
   * (`_holdMonthFocus`), where the new form's render left focus nowhere in the card. The cell is
   * drawn in either form, as the rows are the same six weeks. Called after every update.
   */
  private _keepMonthFormFocus(): void {
    if (!this._monthFormFocus) return;
    this._monthFormFocus = false;
    if (this.effectiveView !== 'month' || this._monthFocusDay === null) return;
    if (this._focusedInCard()) return;
    this._monthCellFor(Paging.pageStart(this._monthFocusDay))?.focus({ preventScroll: true });
  }

  /** Whether the card draws a narrow month now. */
  private get _drawsNarrowMonth(): boolean {
    return this.effectiveView === 'month' && this._monthNarrow;
  }

  /**
   * Whether a Month day's rows draw the day line, the Day Panel's and the Day List's: as List
   * resolves it, list: before the top level, since their rows are List's (month: is never read
   * for it), whichever layout opened the panel; on a card with lists alone, which reads nothing to
   * say so otherwise.
   */
  private get _monthDayLine(): boolean {
    return (
      this._todoSetup.kind !== 'none' &&
      DayLine.drawsDayLine(this._rawConfig, 'list', this._todoSetup)
    );
  }

  /**
   * The day a narrow month lists under its weeks: the one selected on the page shown, else the
   * page's own (`MonthDay.selectedMonthDay`).
   *
   * @param now - The current moment
   * @returns The day, at local midnight
   */
  private _monthSelectedDay(now: Date = new Date()): Date {
    return MonthDay.selectedMonthDay(
      this._headingSelection ?? this._monthSelection,
      this._pageShown,
      this._monthRowsStart(this._pageShown, now),
      now,
      this._monthOwnDay(this._pageShown, now),
      this._monthPageDays,
    );
  }

  /**
   * The day a month page lists by itself on a narrow month, with nothing selected: at home,
   * Month's home day (`_monthHomeDay`), the start date or today, so the card opens, and Home
   * returns, on the day it is configured to start; on any other page, today where it falls in the
   * month the heading names, else that month's 1st, or under `month → start: week` today where
   * the page holds it, else its first day (`MonthDay.defaultMonthDay`).
   *
   * @param page - First day of the page, or null for home
   * @param now - The current moment
   * @returns The day, at local midnight
   */
  private _monthOwnDay(page: string | null, now: Date): Date {
    return page === null
      ? this._monthHomeDay(now)
      : MonthDay.defaultMonthDay(
          this._monthRowsStart(page, now),
          now,
          this._monthStartsAtWeek ? this._monthPageDays : undefined,
        );
  }

  /**
   * Whether Reset would clear a visible Wide Month mark or change the day Narrow Month lists.
   */
  private get _monthSelectionAway(): boolean {
    if (this._headingSelection === null && this._monthSelection === null) return false;
    if (this.effectiveView !== 'month') return false;
    const now = new Date();
    if (!this._drawsNarrowMonth) {
      const picked = this._headingDayOnPage(this._pageShown, now);
      return (
        picked !== null && !(Zone.sameDay(picked, now) && isTileIndicator(this.effectiveConfig))
      );
    }
    const own = this._monthOwnDay(this._pageShown, now);
    return this._monthSelectedDay(now).getTime() !== own.getTime();
  }

  /** The heading pick belongs to the page only while the page still includes it. */
  private _headingDayOnPage(page: string | null, now: Date): Date | null {
    if (this._headingSelection === null) return null;
    const { start, days } = this._pageRange(page, now);
    return MonthDay.selectionOnPage(this._headingSelection, page, start, now, days);
  }

  /**
   * Selects a narrow month's day for a tap on it. Selecting is all a tap on a day does there:
   * adding is the toolbar's add, dated on the day selected, and `day_tap_action` the list's.
   *
   * @param timestamp - The day, any moment of it
   */
  private _selectMonthDay(timestamp: number): void {
    if (this._isBeingEdited) return;
    this._headingSelection = null;
    this._monthSelection = MonthDay.monthSelectionOf(new Date(timestamp), this._pageShown);
    this._monthFocusDay = FormatUtils.getLocalDateKey(new Date(timestamp));
    Logger.debug(`Month: selected ${this._monthSelection.day}`);
    this.requestUpdate();
  }

  /**
   * What a narrow month draws besides its weeks: the day selected, and every day's events as
   * the day model lists them, which its capsules count and its list draws, as many of the selected
   * day's as the card last fitted to the list's room (`_monthListFit`), or all of them in a list
   * that scrolls (`_monthListScrolls`). The selected day's list rings the event a search picked,
   * where it holds it. Undefined for a wide month.
   *
   * @param rowsStart - The page's first row's first day
   * @param ring - The event a pick rings on this page, or null
   * @returns The narrow form's options; where the ring is drawn, in the list, behind its
   *   "+N more", or not yet known while the list waits for its fit; and the day the list is drawn
   *   for, with how many events it holds; or undefined
   */
  private _monthNarrowView(
    rowsStart: Date,
    ring: Search.RingTarget | null,
  ):
    | {
        narrow: MonthRender.MonthNarrow;
        ringed: boolean;
        behindMore: boolean;
        ringPending: boolean;
        list: { day: string; count: number };
      }
    | undefined {
    if (!this._drawsNarrowMonth) return undefined;
    const selected = this._monthSelectedDay();
    const dayLists = MonthDay.monthDayLists(
      this._shownEvents,
      this.effectiveConfig,
      rowsStart,
      this._monthPageDays,
      this.effectiveLanguage,
      this.hass,
    );
    const index = FormatUtils.getCalendarDayDiff(rowsStart, selected);
    const day = FormatUtils.getLocalDateKey(selected);
    const dayTodos = this._todosOn(rowsStart, dayLists.length);
    // The day's to-dos are listed after its events, by the same fit (spec §4.6).
    const todos = dayTodos?.[index];
    const count = (dayLists[index] ?? []).length + (todoLeaves(todos)?.count(todos) ?? 0);
    const listed = ring ? Search.ringRows(dayLists[index] ?? [], ring) : null;
    const found = listed?.found ?? false;
    // The rows the card fitted to this day, else none until it has; a pick past them is behind
    // "+N more", which opens the day's panel to ring it there. A pick waits for a fit made after
    // it, even on a day fitted before, since the fit its render was drawn from may be about to
    // change (`_syncMonthListFit`).
    const scrolls = this._monthListScrolls;
    const shown = scrolls
      ? count
      : this._monthListFit?.day === day
        ? this._monthListFit.shown
        : undefined;
    this._monthListShownDrawn = { day, shown };
    // A list that scrolls holds every row from its first render, so a pick waits for nothing.
    const waits = !scrolls && this._searchRing?.listFitted === false;
    const pending = (shown === undefined || waits) && count > 0;
    const at = listed ? listed.rows.findIndex((event) => event._searchRing === true) : -1;
    return {
      narrow: {
        selected,
        dayLists: listed
          ? dayLists.map((list, each) => (each === index ? listed.rows : list))
          : dayLists,
        dayTodos,
        weatherForecasts: this.weatherForecasts,
        dayAdd: this._dayAddButtons,
        shown,
        scroll: scrolls
          ? {
              below: this._monthListBelow?.day === day ? this._monthListBelow.count : 0,
              scrolled: this._onMonthListScroll,
              page: this._pageMonthList,
            }
          : undefined,
        more: (moreDay, button) => this._openDayPanel(moreDay, button, false, true),
        todoRows: this._todoAxis ? { line: this._monthDayLine } : undefined,
      },
      ringed: found && !pending && at < Math.min(shown ?? 0, count),
      behindMore: found && !pending && at >= Math.min(shown ?? 0, count),
      ringPending: found && pending,
      list: { day, count },
    };
  }

  /**
   * The day whose cell is a month's one tab stop (`tabindex="0"`): the day the keyboard, a tap or
   * a pick last put it on while that day is among the rows, else the narrow form's selected
   * day, else today where the rows show it, else the 1st of the month the header names, or under
   * `month → start: week` the page's first day.
   *
   * @param rowsStart - The page's first row's first day
   * @param now - The current moment
   * @returns The day, at local midnight
   */
  private _monthTabStop(rowsStart: Date, now: Date = new Date()): Date {
    const range = { start: rowsStart, days: this._monthPageDays };
    if (this._monthFocusDay !== null) {
      const day = Paging.pageStart(this._monthFocusDay);
      if (Paging.rangeContains(range, day)) return day;
    }
    if (this._drawsNarrowMonth) return this._monthSelectedDay(now);
    const picked = this._headingDayOnPage(this._pageShown, now);
    if (picked !== null) return picked;
    const today = Dates.startOfDay(now);
    if (Paging.rangeContains(range, today)) return today;
    return this._monthStartsAtWeek ? Dates.startOfDay(rowsStart) : Paging.majorityMonth(range);
  }

  /**
   * A month day's cell, as drawn now, in either form.
   *
   * @param day - The day, any moment of it
   * @returns Its cell, or null where the rows drawn do not hold it
   */
  private _monthCellFor(day: Date): HTMLElement | null {
    const timestamp = Dates.startOfDay(day).getTime();
    const cells = this.renderRoot.querySelectorAll<HTMLElement>('.month-container .month-day');
    return Array.from(cells).find((cell) => Activation.monthCellOn(cell) === timestamp) ?? null;
  }

  /**
   * Moves a month's keyboard focus to a day: its cell becomes the tab stop and takes focus once
   * drawn (`_syncMonthFocus`). A day past the rows drawn pages to its month's weeks first, as the
   * date navigation's arrows would, and so does any day where the key pages a month, though the
   * day is drawn beside the month shown. Under `month → start: week` it pages by whole pages from
   * the one asked for, to the one holding the day. Only where the card pages: with the date
   * navigation, and not while it is being edited. Elsewhere focus moves only to a day drawn, and
   * otherwise stays where it is.
   *
   * @param day - The day, at local midnight
   * @param toItsMonth - Whether to page to the day's month even where its rows are drawn
   */
  private _moveMonthFocus(day: Date, toItsMonth = false): void {
    const from = this._pageRange(this._pageRequested);
    const drawn = Paging.rangeContains(from, day);
    if (toItsMonth || !drawn) {
      if (this._wantsNavigation && !this._isBeingEdited) {
        this._goToPage(
          this._monthStartsAtWeek
            ? Paging.pageContaining(day, from, from.days)
            : Zone.at(Zone.year(day), Zone.month(day), 1),
        );
      } else if (!drawn) {
        return;
      }
    }
    this._monthFocusDay = FormatUtils.getLocalDateKey(day);
    this._monthFocusPending = true;
    this.requestUpdate();
  }

  /**
   * Puts focus on a month's tab stop once a key has moved it there and the page holding it is
   * drawn. Only while focus is still in the month: a key that paged leaves focus on a cell of the
   * page it left until the new one arrives, and focus taken elsewhere meanwhile stays there.
   * Called after every update.
   */
  private _syncMonthFocus(): void {
    if (!this._monthFocusPending) return;
    if (this.effectiveView !== 'month' || this._monthFocusDay === null) {
      this._monthFocusPending = false;
      return;
    }
    if (this._pageRequested !== this._pageShown || this.isInitialLoad) return;
    const cell = this._monthCellFor(Paging.pageStart(this._monthFocusDay));
    if (!cell) return;
    this._monthFocusPending = false;
    const active = this._focusedInCard();
    if (active !== cell && !(active instanceof Element && active.closest('.month-container'))) {
      return;
    }
    cell.focus();
  }

  /**
   * The keys of a month's grid, on a focused day's cell: the arrows move a day or a week, mirrored
   * reading right to left, Home and End to the ends of the cell's week, and Page Up and Page Down
   * page to the month before or after the one the heading names (`majorityMonth`), to the cell's
   * date there where it has one, else its last day. Counted from the heading rather than from the
   * cell, since six rows draw days of the months either side: a step from the cell would land on
   * a date already drawn, and the month would not move. Under `month → start: week` they page by
   * a whole page instead, to the same weekday in the same row. A day past the rows drawn pages
   * there (`_moveMonthFocus`). Enter opens a wide month day's panel and selects a narrow
   * one, on its keydown; Space does on its keyup, as a native button does, so a panel it opened
   * never takes the keyup as a press on what it focused (`_handleKeyUp`). A key with a modifier,
   * and any key on anything but a cell, is left alone, so Home Assistant's own shortcuts work
   * everywhere else.
   *
   * @param ev - A keydown bubbling to `ha-card`
   * @returns True when the key was the month's, and was consumed
   */
  private _handleMonthKeyDown(ev: KeyboardEvent): boolean {
    if (this.effectiveView !== 'month' || ev.defaultPrevented) return false;
    const timestamp = Activation.monthCellOn(ev.target);
    if (timestamp === undefined) return false;
    if (ev.altKey || ev.ctrlKey || ev.metaKey || ev.isComposing) return false;
    const pages = ev.key === 'PageUp' || ev.key === 'PageDown';
    if (pages && !this._wantsNavigation) return false;

    const day = new Date(timestamp);
    const monthAway = (months: number): Date => {
      if (this._monthStartsAtWeek) return Dates.addDays(day, months * this._monthPageDays);
      const named = Paging.majorityMonth(this._pageRange(this._pageRequested));
      return MonthDay.dayInMonth(day, Zone.year(named), Zone.month(named) + months);
    };
    const target = pages
      ? monthAway(ev.key === 'PageUp' ? -1 : 1)
      : MonthDay.monthGridDay(day, ev.key, this._firstDayOfWeek, this._cardRightToLeft);

    if (target === null && ev.key !== 'Enter' && ev.key !== ' ') return false;
    ev.preventDefault();
    ev.stopPropagation();
    if (target !== null) {
      this._moveMonthFocus(target, pages);
    } else if (!ev.repeat) {
      if (ev.key === ' ') this._spaceArmedOn = ev.target;
      else this._activateMonthCell(timestamp, ev.target as HTMLElement);
    }
    return true;
  }

  /**
   * What Enter and Space, or assistive technology's click, do on a month day's cell: open a wide
   * month's day in its panel, or select a narrow month's day.
   *
   * @param timestamp - The day's local midnight
   * @param cell - Its cell, which focus comes back to
   */
  private _activateMonthCell(timestamp: number, cell: HTMLElement): void {
    if (this._drawsNarrowMonth) {
      this._selectMonthDay(timestamp);
    } else {
      this._openDayPanel(new Date(timestamp), cell);
    }
  }

  /** Whether the card reads right to left: the direction its `:dir(rtl)` rules follow too. */
  private get _cardRightToLeft(): boolean {
    const card = this.renderRoot?.querySelector('ha-card');
    return card instanceof Element && getComputedStyle(card).direction === 'rtl';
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
   */
  private _openDayPanel(
    day: Date,
    anchor: HTMLElement,
    focusRinged = false,
    returnToAnchor = false,
  ): void {
    if (this._isBeingEdited) {
      Logger.debug('Not opening a day panel while the card is being edited');
      return;
    }
    this._dayPanel?.close();
    this._dayPanelNarrow = this._drawsNarrowMonth;
    // The panel opens from any layout's "+N more" on a card with lists, and from Grid's on any
    // card, and belongs to it: it closes when that layout, or the anchor, goes (spec §4.7).
    // Month's own rule holds elsewhere.
    this._dayPanelOrigin =
      this._todoSetup.kind === 'none' && this.effectiveView === 'month'
        ? null
        : { view: this.effectiveView, anchor, day };
    if (returnToAnchor) {
      anchor.focus({ preventScroll: true });
    } else {
      this._monthFocusDay = FormatUtils.getLocalDateKey(day);
      (this._monthCellFor(day) ?? anchor).focus({ preventScroll: true });
    }
    this.requestUpdate();
    const language = this.effectiveLanguage;
    const origin = originOf(anchor);
    // A narrow month list's "+N more" spans the list, so the panel, and the popover of a row
    // pressed in it, open beside its words, as they do beside a wide day's.
    const at = origin && returnToAnchor ? { ...origin, rect: Feedback.wordsBox(anchor) } : origin;
    // Month's presentation, whichever layout it opened from.
    const config = () =>
      this.effectiveView === 'month'
        ? this.effectiveConfig
        : this._drawnConfig(this._pageShown, 'month');
    // Once available, keep the live region for in-flight check-offs even if the last row leaves.
    let showTodoStatus = false;
    const params: DayPanel.DayPanelParams = {
      todoStatus: () => (showTodoStatus ||= this._todoAxis),
      source: {
        scrollRowsWithKeys: () => !this._eventsActivatable,
        rows: () => {
          const ring = this._searchRing;
          const grid = this._dayPanelOrigin?.view === 'grid' ? this.effectiveConfig : null;
          // Keep Month's row presentation, but let Grid decide which banners are still ongoing.
          const eligibility = grid
            ? {
                ...config(),
                show_past_events: grid.show_past_events,
                multiday_banners: grid.multiday_banners,
                filter_duplicates: grid.filter_duplicates,
              }
            : config();
          const events = MonthDay.monthDayEvents(
            this._shownEvents,
            eligibility,
            day,
            this.effectiveLanguage,
            this.hass,
          );
          const todos = this._todosOn(day, 1)?.[0];
          // Whatever the day holds, where the calendar's days take to-dos: its rows may stand on the
          // to-do axis, which the to-do stylesheet draws (`DayPanelSource.axis`).
          const root = this._todoDays ? this._dayPanel?.root() : null;
          if (root) this._todos?.attachStyles(root);
          this._syncPanelIdentityStyles();
          return MonthRender.renderMonthDayRows(
            ring && ring.page === this._pageShown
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
        title: () => MonthRender.monthDayTitle(day, this.effectiveLanguage),
        secondary: () => MonthRender.monthDaySecondary(day, this.effectiveLanguage, this.config),
        language: () => this.effectiveLanguage,
        axis: () => this._todoAxis,
        dayLine: () => this._monthDayLine,
        head: () => {
          const todos = this._todosOn(day, 1)?.[0];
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
          };
        },
        activate: (target, origin, gesture, stack) =>
          this._runAbove(stack, () =>
            gesture === 'hold'
              ? this._runEventHold(target, origin, day.getTime())
              : this._activate({ event: target }, origin),
          ),
        stacks: (_target, gesture) => !EventActions.actionLeaves(this._eventPressAction(gesture)),
        holds: () => this._eventHoldRuns || this._hasHoldAction,
        dayButton: () => this._dayAddButtons,
        tapDay: (origin, stack) =>
          this._runAbove(stack, () => this._activate({ day: day.getTime() }, origin, true)),
        dayStacks: () => !EventActions.actionLeaves(this.config.day_tap_action),
      },
      title: MonthRender.monthDayTitle(day, language),
      anchor: at && { ...at, rect: at.rect ?? anchor.getBoundingClientRect() },
      dark: this._panelsDark(),
      ...this._panelFeedback,
      language,
      focusRinged,
    };
    this._showDialog(DayPanel.DAY_PANEL_TAG, params);
    Logger.debug(`Opened the day panel for ${FormatUtils.getLocalDateKey(day)}`);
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
    this._showDialog(DayPanel.DAY_PANEL_TAG, params);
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
   * Stops observing grid disclosure targets and cancels any document.fonts work.
   *
   * Clears the ResizeObserver, the pending rAF, the loadingdone listener, and the
   * active flag on the fonts.ready callback so a late promise resolve cannot schedule
   * apply after this returns.
   */
  private _stopGridDisclosureObserver(): void {
    this._gridDisclosureObserver?.disconnect();
    this._gridDisclosureObserver = null;

    this._gridDisclosureFontsCleanup?.();
    this._gridDisclosureFontsCleanup = null;
    this._gridDisclosureMutations?.disconnect();
    this._gridDisclosureMutations = null;
    this._gridDisclosureAssetsCleanup?.();
    this._gridDisclosureAssetsCleanup = null;
    this._gridDisclosureTargets.clear();
    this._gridDisclosureDirty.clear();

    if (this._gridDisclosureRaf !== null) {
      cancelAnimationFrame(this._gridDisclosureRaf);
      this._gridDisclosureRaf = null;
    }
    if (this._gridDisclosureReleaseRaf !== null) {
      cancelAnimationFrame(this._gridDisclosureReleaseRaf);
      this._gridDisclosureReleaseRaf = null;
    }

    // Invalidate any pending double-rAF that would clear RO suppress after apply.
    this._gridDisclosureSuppressGeneration += 1;
    this._gridDisclosureSuppressRo = false;
  }

  /**
   * Fits the disclosed grid details into their block, by the line rather than by the row.
   *
   * Container queries make the usual case cheap, but their fixed pixel rungs cannot account
   * for a theme or configuration that enlarges text. Keep the title visible and, from the
   * bottom up, first shorten and then — only if shortening cannot help — withdraw the
   * optional rows until the remaining disclosed content fits.
   *
   * Shortening comes first because withdrawal reads as a bug. A 2.5-hour event with a
   * five-line postal address showed its title and its time and then nothing at all, with
   * roughly three empty lines sitting inside the block below them: the whole location row
   * had been given up because its last line did not fit. `-webkit-line-clamp` is already how
   * `location_max_lines` and `description_max_lines` limit those rows, and it supplies the
   * ellipsis on the last visible line for free, so the fix is to compute how many lines the
   * remaining space holds and set that row's own clamp property inline. The clamp can only
   * tighten: the line count is measured after the user's configured limit has applied, so a
   * `location_max_lines: 2` stays at two even where four would have fitted.
   *
   * The 2px a title keeps under its text gives way before any of that, a labeled title's in its
   * summary and any other title's as its own padding. It is spacing, and where it would cost a
   * row or a line the block has no room for it: a one-hour block at `hour_height: 36px` lost
   * its time row to it. So it is taken out wherever the content overflows, before any row is
   * shortened or withdrawn, and handed back once the rows are settled wherever they leave room
   * for it. It stays out only where it alone decides the fit.
   *
   * Measuring requires restoring every hidden and every clamped detail row first, so every
   * apply can reflow observed title/block nodes even when the final result is unchanged.
   * Suppress ResizeObserver until two animation frames later so that reflow cannot re-arm
   * schedule.
   */
  private _applyGridDisclosureSafety(blocks?: Iterable<HTMLElement>): void {
    this._gridDisclosureSuppressGeneration += 1;
    const generation = this._gridDisclosureSuppressGeneration;
    this._gridDisclosureSuppressRo = true;
    const pending = Array.from(
      blocks ??
        this.renderRoot.querySelectorAll<HTMLElement>('.grid-event:not(.grid-event-overflow)'),
    );
    const titles = pending
      .map(GridTitleFit.gridTitleTarget)
      .filter((target): target is GridTitleFit.GridTitleTarget => target !== null);
    titles.forEach(GridTitleFit.resetGridTitle);
    // Every pass starts with the gap in, so the title is measured the same way whatever the
    // last pass decided. The hand-back below would correct the outcome anyway, not the reads.
    for (const block of pending) {
      block.removeAttribute('data-untimed');
      delete block.dataset.gridTitleGap;
      delete block.dataset.gridTitleAlone;
    }
    GridTitleFit.reserveScrollingLabelWidths(titles.map((target) => target.title));

    try {
      const transactions = pending.flatMap((block) => {
        const content = block.querySelector<HTMLElement>('.grid-event-disclosure .event-content');
        if (!content) return [];
        const detailRows = GRID_DETAIL_ROWS.map((row) => ({
          ...row,
          element: content.querySelector<HTMLElement>(row.selector),
        })).filter(
          (row): row is (typeof GRID_DETAIL_ROWS)[number] & { element: HTMLElement } =>
            row.element !== null,
        );

        for (const row of detailRows) {
          row.element.classList.remove('grid-event-detail-clipped');
          if (row.lineProperty) row.element.style.removeProperty(row.lineProperty);
          if (row.overflowProperty) row.element.style.removeProperty(row.overflowProperty);
        }
        return [{ block, content, detailRows, withdrawn: [] as HTMLElement[] }];
      });

      const spending = this._applyGridTimeFit(pending);
      // A weather word too wide for the block's line takes the condition's words with it, or
      // the row, before anything asks whether the content fits; see grid-weather-fit.ts.
      GridWeatherFit.fitGridWeather(
        transactions.flatMap(({ content }) => GridWeatherFit.gridWeatherTarget(content) ?? []),
      );

      // The title settles before anything measures the block's overflow: a text label the line
      // broke inside a word is cut short, the title's first word moves up beside the labels,
      // then it stops at the last whole line the block shows. In that order, because a cut
      // label leaves the first word no room beside it, so it starts on the next line instead.
      // After the time fit, because the class that reveals the time row also tightens an
      // authored title clamp. Before the wrap and detail decisions, because they ask whether
      // the content overflows, and a title line running past the block's edge answered yes for
      // all of them: a time wrap was demoted, and the rows were withdrawn and then restored,
      // unseen, beneath a title nobody could read whole.
      GridTitleFit.cutGridLabels(titles);
      GridTitleFit.leadGridTitles(titles);
      GridTitleFit.cutGridTitleLines(titles);

      // Take the title's 2px out of every block it does not fit in, before the wrap or any row
      // is asked to pay for it. Harmless where the block has no such gap, as a cut title has
      // none: the hand-back below clears the attribute.
      const tight = transactions.filter(({ content }) => gridContentOverflows(content));
      for (const { block } of tight) block.dataset.gridTitleGap = 'yielded';

      // A wrap, or a countdown's words flowing onto a line of their own, is decided on width
      // but paid for in height, so settle that here, before anything else competes for the
      // same pixels. Withdrawing it lands on exactly the class set its fallback rung produces,
      // which is what makes the loop underneath see an identical state whether or not any row
      // was ever offered the extra line - so no location, weather, description or progress
      // row can be withdrawn *because* a time row wrapped, or because its countdown took a line
      // a narrower rung would have saved. Where no rung keeps a countdown's words on the
      // time's line, the countdown itself is left out, so its words cannot cost another row a
      // line either. That is the opportunistic constraint, held by construction rather than
      // by ordering care.
      const unaffordable = transactions.flatMap((transaction) => {
        const spent = spending.get(transaction.block);
        return spent && gridContentOverflows(transaction.content)
          ? [{ transaction, ...spent }]
          : [];
      });
      for (const { target, fallback } of unaffordable) {
        GridTimeFit.demoteGridTimeFit(target, fallback);
      }

      // Keep the existing priority/rollback transaction, but batch each row's reads and
      // writes across blocks. Otherwise restoring one block forces layout for the next.
      for (const { selector } of GRID_DETAIL_ROWS) {
        const choices = transactions.flatMap((transaction) => {
          if (!gridContentOverflows(transaction.content)) return [];
          const row = transaction.detailRows.find(({ element }) => element.matches(selector));
          if (!row || row.element.getClientRects().length === 0) return [];
          const lines = row.lineProperty
            ? this._gridDetailLineCount(transaction.content, row.element)
            : 0;
          return [{ transaction, row, lines }];
        });
        for (const { row, lines } of choices) {
          if (row.lineProperty && lines > 0) {
            row.element.style.setProperty(row.lineProperty, String(lines));
            // The lines a clamp hides must stop painting too; see GRID_DETAIL_ROWS.
            if (row.overflowProperty) row.element.style.setProperty(row.overflowProperty, 'hidden');
          }
        }
        const withdrawals = choices.filter(
          ({ transaction, lines }) => lines < 1 || gridContentOverflows(transaction.content),
        );
        for (const { transaction, row } of withdrawals) {
          if (row.lineProperty) row.element.style.removeProperty(row.lineProperty);
          if (row.overflowProperty) row.element.style.removeProperty(row.overflowProperty);
          row.element.classList.add('grid-event-detail-clipped');
          transaction.withdrawn.push(row.element);
        }
      }
      // The demotion above was charged for every row the block could draw, and the loop may
      // since have withdrawn some of them whole: an event's weather, which has no lines to give,
      // or a location whose first line never fitted. Their line then stood empty under a time
      // that had given up its end for it. So offer the wrap or the flowing words again wherever
      // the block now fits, and take them back wherever it overflows with them. The rows that
      // stayed were fitted under the fallback, so a line the time regains is never one a row
      // that is drawn needed.
      const regained = unaffordable.filter(
        ({ transaction, target }) =>
          !gridContentOverflows(transaction.content) &&
          !target.time.classList.contains('grid-event-detail-clipped'),
      );
      for (const { target, fit } of regained) GridTimeFit.restoreGridTimeFit(target, fit);
      const refused = regained.filter(({ transaction }) =>
        gridContentOverflows(transaction.content),
      );
      for (const { target, fallback } of refused) GridTimeFit.demoteGridTimeFit(target, fallback);
      // A too-tall title cannot be repaired by sacrificing details. Restore them if the
      // transaction did not fit; title rescue below makes its own, separate decision.
      const rollbacks = transactions.filter(({ content }) => gridContentOverflows(content));
      for (const { withdrawn } of rollbacks) {
        withdrawn.forEach((row) => row.classList.remove('grid-event-detail-clipped'));
      }
      // Hand the gap back wherever the rows that stayed leave room for it, so it stays out only
      // where it alone decides the fit. Where the content overflows either way, a title too tall
      // for its block, the gap returns too: taking it out would change nothing that fits.
      const yielded = transactions.filter(({ block }) => block.dataset.gridTitleGap);
      const fitsWithout = yielded.map(({ content }) => !gridContentOverflows(content));
      for (const { block } of yielded) delete block.dataset.gridTitleGap;
      const decides = yielded.map(
        ({ content }, index) => fitsWithout[index] && gridContentOverflows(content),
      );
      yielded.forEach(({ block }, index) => {
        if (decides[index]) block.dataset.gridTitleGap = 'yielded';
      });
      const compact: GridTitleFit.GridTitleTarget[] = [];
      const centered: GridTitleFit.GridTitleTarget[] = [];
      const aloneTitles: GridTitleFit.GridTitleTarget[] = [];
      for (const target of titles) {
        if (!GridTitleFit.normalGridTitleFits(target)) {
          compact.push(target);
          continue;
        }
        const details = GRID_DETAIL_ROWS.flatMap(({ selector }) =>
          Array.from(target.disclosure.querySelectorAll<HTMLElement>(selector)),
        );
        const alone = details.every((detail) => detail.getClientRects().length === 0);
        if (alone) aloneTitles.push(target);
        if (details.length && alone) centered.push(target);
      }
      // Remove an unused gap before centering, after every block's reads: writing inside the
      // loop forces the next block to lay out again.
      for (const target of aloneTitles) target.block.dataset.gridTitleAlone = '';
      GridTitleFit.centerGridTitles(centered);
      GridTitleFit.fitCompactGridTitles(compact);
      const resumed = GridTitleFit.gridTitlesToRemeasure(titles);
      if (resumed.length) this._measureTitleScroll(resumed);
      this._titleMotion?.refresh();
      this._markUntimed(pending);
    } finally {
      // Two frames: layout from the class toggle, then the RO notifications that follow it.
      if (this._gridDisclosureReleaseRaf !== null) {
        cancelAnimationFrame(this._gridDisclosureReleaseRaf);
      }
      this._gridDisclosureReleaseRaf = requestAnimationFrame(() => {
        this._gridDisclosureReleaseRaf = requestAnimationFrame(() => {
          this._gridDisclosureReleaseRaf = null;
          if (generation === this._gridDisclosureSuppressGeneration) {
            this._gridDisclosureSuppressRo = false;
          }
        });
      });
    }
  }

  /**
   * Fit each block's time row across, before the vertical pass decides what to withdraw.
   *
   * Runs first so the vertical budget sees the row set the width decision actually leaves
   * behind: a row this pass hides is not a row the height pass has to pay for, and a row it
   * strips an icon from is no shorter but is finally readable.
   *
   * Phased so that the whole card costs three style recalculations rather than three per
   * block. Each phase is entirely reads or entirely writes, and the second read depends on
   * the second write, which is why there are three and not two.
   *
   * @param blocks - The timed grid blocks being fitted
   * @returns Each block whose decision spends a line a narrower rung would save, with that
   *   decision and its fallback, for the height pass to withdraw where the block cannot pay
   *   and give back where it can once the rows are settled
   */
  private _applyGridTimeFit(blocks: ReadonlyArray<HTMLElement>): ReadonlyMap<
    HTMLElement,
    {
      target: GridTimeFit.GridTimeTarget;
      fit: GridTimeFit.GridTimeFit;
      fallback: GridTimeFit.GridTimeFit;
    }
  > {
    const pairs = blocks
      .map((block) => ({ block, target: GridTimeFit.gridTimeTarget(block) }))
      .filter(
        (pair): pair is { block: HTMLElement; target: GridTimeFit.GridTimeTarget } =>
          pair.target !== null,
      );
    const spending = new Map<
      HTMLElement,
      {
        target: GridTimeFit.GridTimeTarget;
        fit: GridTimeFit.GridTimeFit;
        fallback: GridTimeFit.GridTimeFit;
      }
    >();
    if (pairs.length === 0) return spending;

    const targets = pairs.map(({ target }) => target);

    targets.forEach(GridTimeFit.prepareGridTimeMeasurement);
    const available = targets.map(GridTimeFit.measureGridTimeAvailable);
    targets.forEach(GridTimeFit.releaseGridTimeWidth);
    const base = targets.map((target, index) =>
      GridTimeFit.measureGridTimeCosts(target, available[index]),
    );
    // The wrapped width needs the row in its wrapped shape, which is a write, so it cannot
    // share a phase with the read above. Keep each phase batched across every block: four
    // alternations rather than two is still a constant number of layout flushes, where
    // measuring one block at a time would be one per block.
    targets.forEach(GridTimeFit.openGridTimeWrapMeasurement);
    const wrapWidths = targets.map(GridTimeFit.measureGridTimeWrapped);
    targets.forEach(GridTimeFit.settleGridTimeWrapMeasurement);

    const costs = base.map((measured, index) => ({ ...measured, wrapped: wrapWidths[index] }));
    const fits = costs.map(GridTimeFit.gridTimeFit);
    pairs.forEach(({ block, target }, index) => {
      GridTimeFit.applyGridTimeFit(target, fits[index]);
      const fallback = GridTimeFit.gridTimeFallback(costs[index], fits[index]);
      if (fallback) spending.set(block, { target, fit: fits[index], fallback });
    });

    return spending;
  }

  /**
   * Measure how many lines of a detail row fit, before the batched clamp write.
   *
   * Measures the text span rather than the row, because the row is a flex line that also
   * carries an icon; the span is both what wraps and what the clamp rule targets.
   *
   * @param content - The block's disclosed content, whose overflow is being paid for
   * @param row - The detail row to shorten
   * @returns Fitting line count, or zero when the row must be withdrawn
   */
  private _gridDetailLineCount(content: HTMLElement, row: HTMLElement): number {
    const text = row.querySelector<HTMLElement>('span') ?? row;
    const lineHeight = resolveLineHeightPx(getComputedStyle(text));
    const fitted = fittedGridDetailLines(
      content.scrollHeight - content.clientHeight,
      text.getBoundingClientRect().height,
      lineHeight,
    );

    return Math.max(0, fitted);
  }

  /**
   * Reconciles the disclosure safety fallback after layout has settled.
   */
  private _scheduleGridDisclosureSafety(all = true): void {
    if (all) {
      this._gridDisclosureTargets.forEach((block) => this._gridDisclosureDirty.add(block));
    }
    if (this._gridDisclosureRaf !== null) return;

    this._gridDisclosureRaf = requestAnimationFrame(() => {
      this._gridDisclosureRaf = null;
      // A deferred fonts.ready can resolve after stop/disconnect. Match the weather
      // and entity-color guards: never apply disclosure safety on a detached card or
      // after the view has left the grid.
      if (!this.isConnected || this.effectiveView !== 'grid') {
        return;
      }
      const dirty = Array.from(this._gridDisclosureDirty).filter((block) => block.isConnected);
      this._gridDisclosureDirty.clear();
      if (dirty.length) this._applyGridDisclosureSafety(dirty);
    });
  }

  /**
   * Observes timed grid blocks and title metrics that stay visible under the clip fallback.
   *
   * Block height is absolute time geometry, so a late font load or a theme that only
   * enlarges the title can overflow `.event-content` without resizing `.grid-event`.
   * Observing `.summary` / `.event-title` catches that without watching optional detail
   * rows: those rows can be `display: none` after the safety pass, so observing them
   * re-fires ResizeObserver from the apply pass that just hid them.
   * Apply also suppresses RO for two frames after every measure, because unclip→reclip
   * reflows the title/block nodes we *do* observe even when the final clip state matches.
   * `document.fonts` covers detail-row font loads; `updated()` re-applies after
   * config/theme edits as a backstop.
   */
  private _syncGridDisclosureSafety(remeasure = true): void {
    if (
      !this.isConnected ||
      this.effectiveView !== 'grid' ||
      typeof ResizeObserver === 'undefined'
    ) {
      this._stopGridDisclosureObserver();
      return;
    }
    if (!remeasure && this._gridDisclosureObserver) return;

    const blocks = this.renderRoot.querySelectorAll<HTMLElement>(
      '.grid-event:not(.grid-event-overflow)',
    );
    if (!blocks.length) {
      this._stopGridDisclosureObserver();
      return;
    }

    if (!this._gridDisclosureObserver) {
      this._gridDisclosureObserver = new ResizeObserver((entries) => {
        let targetChangedSize = false;
        for (const entry of entries) {
          const previous = this._gridDisclosureObservedSizes.get(entry.target);
          const next = { width: entry.contentRect.width, height: entry.contentRect.height };
          this._gridDisclosureObservedSizes.set(entry.target, next);
          if (
            previous === undefined ||
            previous.width !== next.width ||
            previous.height !== next.height
          ) {
            const block = this._gridDisclosureTargets.get(entry.target);
            if (block) this._gridDisclosureDirty.add(block);
            targetChangedSize = true;
          }
        }

        if (this._gridDisclosureSuppressRo && !targetChangedSize) return;
        if (targetChangedSize) this._scheduleGridDisclosureSafety(false);
      });
      this._watchGridDisclosureFonts();
    }
    this._observeGridDisclosureTargets(blocks);
    this._scheduleGridDisclosureSafety();
  }

  /**
   * Brings the observed disclosure targets in line with the blocks now on screen.
   *
   * Drops targets whose block has gone and starts observing the title metrics of blocks that
   * arrived since the last call. Observing is all it does to a block that was already there.
   *
   * @param blocks - The timed blocks currently rendered
   */
  private _observeGridDisclosureTargets(blocks: Iterable<HTMLElement>): void {
    const current = new Set<HTMLElement>(blocks);
    for (const [target, block] of this._gridDisclosureTargets) {
      if (!current.has(block) || !block.contains(target)) {
        this._gridDisclosureObserver?.unobserve(target);
        this._gridDisclosureTargets.delete(target);
      }
    }
    // Title stays visible under the clip class; detail rows do not — see the method doc.
    const contentTargets = '.summary, .event-title';
    current.forEach((block) => {
      for (const target of [block, ...block.querySelectorAll(contentTargets)]) {
        if (this._gridDisclosureTargets.has(target)) continue;
        this._gridDisclosureTargets.set(target, block);
        this._gridDisclosureObserver?.observe(target);
      }
    });
  }

  /**
   * Reacts to blocks, banners or day columns arriving or leaving outside a full refit.
   *
   * The update that caused it may have skipped the full pass — a now-line tick does, and so
   * does a Home Assistant update that changed nothing this card was told about but still
   * re-rendered against a later clock. So it observes the new blocks, refits every block, and
   * takes the two scale measurements, which read a day body's height and width, again.
   *
   * Every block, not just the new ones, because a block that stays can change shape through
   * attributes alone, which nothing else here watches. A longer event's text area ends where
   * an event drawn inside it starts; when that event ends and leaves, the longer one drops
   * its limit and grows its text area without changing size, so the resize observer stays
   * quiet and its old fit would stand. Structure changes at event boundaries, a few times a
   * day, so this costs the steady tick nothing.
   */
  private _reconcileGridStructure(): void {
    if (!this.isConnected || this.effectiveView !== 'grid' || !this._gridDisclosureObserver) {
      return;
    }
    this._observeGridDisclosureTargets(
      this.renderRoot.querySelectorAll<HTMLElement>('.grid-event:not(.grid-event-overflow)'),
    );
    this._scheduleGridDisclosureSafety(true);
    this._scheduleGridScaleSync();
  }

  /** Watch font loads, inherited theme changes, and late/recycled title content once per bind. */
  private _watchGridDisclosureFonts(): void {
    const onImage = (event: Event): void => {
      if (!(event.target instanceof HTMLImageElement) || !event.target.matches('.label-image')) {
        return;
      }
      const block = event.target.closest<HTMLElement>('.grid-event');
      if (block) {
        this._gridDisclosureDirty.add(block);
        this._scheduleGridDisclosureSafety(false);
      }
    };
    this.renderRoot.addEventListener('load', onImage, true);
    this.renderRoot.addEventListener('error', onImage, true);
    this._gridDisclosureAssetsCleanup = () => {
      this.renderRoot.removeEventListener('load', onImage, true);
      this.renderRoot.removeEventListener('error', onImage, true);
    };
    const fonts = document.fonts;
    if (fonts) {
      // fonts.ready is a Promise: removeEventListener cannot cancel it. Flag the
      // callback dead in cleanup so a late resolve after stop/disconnect cannot
      // re-arm a disclosure rAF the way a leaked weather subscription does.
      let active = true;
      const onFonts = (): void => {
        if (!active) return;
        this._scheduleGridDisclosureSafety();
      };
      void fonts.ready.then(onFonts);
      if (typeof fonts.addEventListener === 'function') {
        fonts.addEventListener('loadingdone', onFonts);
      }
      this._gridDisclosureFontsCleanup = () => {
        active = false;
        if (typeof fonts.removeEventListener === 'function') {
          fonts.removeEventListener('loadingdone', onFonts);
        }
      };
    }
    if (typeof MutationObserver !== 'undefined') {
      this._gridDisclosureMutations = new MutationObserver((records) => {
        let all = false;
        let structural = false;
        for (const record of records) {
          if (record.type === 'attributes') {
            if (isScrollPauseOnlyMutation(record, this)) continue;
            all = true;
          } else {
            const element =
              record.target instanceof Element ? record.target : record.target.parentElement;
            const block = element?.closest<HTMLElement>('.grid-event:not(.grid-event-overflow)');
            if (block) this._gridDisclosureDirty.add(block);
            else if (element?.closest('style')) all = true;
            else if (changesGridStructure(record)) structural = true;
          }
        }
        if (structural) this._reconcileGridStructure();
        if (all || this._gridDisclosureDirty.size) this._scheduleGridDisclosureSafety(all);
      });
      this._gridDisclosureMutations.observe(this.renderRoot, {
        childList: true,
        characterData: true,
        subtree: true,
      });
      observeTypographyAncestors(this._gridDisclosureMutations, this);
    }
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
    if (this._pageRequested !== null) return false;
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
   * Whether this update can have changed what the grid's fitting passes measured.
   *
   * Unrelated Home Assistant state ticks must not remeasure thousands of unchanged blocks, and
   * neither must the now line's once-a-minute repaint: an update whose only cause was that
   * repaint arrives with no changed properties and no other bare request since the last one.
   * What such a repaint can still change — a block ending or appearing, a banner expiring, a
   * day leaving — adds or removes elements, and the disclosure observer reacts to that on its
   * own (`_reconcileGridStructure`).
   */
  private _gridDisclosureChanged(changedProps: PropertyValues): boolean {
    // A visibility condition answered differently, which adds or takes away a calendar's events.
    if (this._visibilityChanged) return true;
    if (changedProps.size === 0) {
      return this._bareUpdateRequests !== this._bareUpdateRequestsSeen;
    }
    if (changedProps.size !== 1 || !changedProps.has('hass')) return true;
    const previous = changedProps.get('hass') as Types.Hass | undefined;
    if (
      !previous ||
      !this.hass ||
      previous.locale?.language !== this.hass.locale?.language ||
      previous.locale?.time_format !== this.hass.locale?.time_format ||
      previous.locale?.first_weekday !== this.hass.locale?.first_weekday
    ) {
      return true;
    }
    return this.config.entities.some((entry) => {
      const entity = typeof entry === 'string' ? entry : entry.entity;
      // Its rules' labels too, which can name a person the entry does not.
      const labels = EventUtils.labelsOf(entry);
      return (
        previous.states[entity] !== this.hass?.states[entity] ||
        labels.some(
          (label) =>
            label.startsWith('person.') && previous.states[label] !== this.hass?.states[label],
        )
      );
    });
  }

  /**
   * Records a new width and re-renders if it changes the layout.
   *
   * @param cardPx - The card's measured content width in CSS pixels
   * @param switchingView - The switch will open its carried date after this fit
   */
  private _handleWidthMeasured(cardPx: number, switchingView = false): void {
    // Beside a docked sidebar the layout fits the calendar column's width, which the dock is
    // decided from first, by the fit this draws with (spec §6.2); the card's own width everywhere
    // else, a card without lists always.
    const before = this._cardWidthPx;
    this._cardWidthPx = cardPx;
    // The to-do surfaces read the width themselves (the rail, `◧`'s room, the floor), so a card
    // with lists draws again when it moves, whether or not the layout does.
    if (before !== cardPx && this._todoSetup.kind !== 'none') {
      this.requestUpdate();
    }
    const docked = this._syncDock(cardPx);
    const widthPx = this._layoutWidth(cardPx);
    // A month's form follows the calendar column's width whenever it moves, not only when the dock
    // moves here: `◧`, a layout switch and Reset decide the dock before this runs
    // (`_reconcileDock`), and a card whose height stays put measures nothing more to catch up. The
    // toolbar is planned at the card's width, which the dock never moves, and its heading row reads
    // the calendar body's from it (`_monthFormShort`).
    this._syncToolbarLabels(cardPx);
    if (this._syncMonthForm(widthPx) || docked) this.requestUpdate();
    // A layout this device picked, or remembers picking, is fitted by the pick rule until a
    // measurement has confirmed it, as `_chooseView` fitted it; the cold entry rule is the
    // configured view's alone. Otherwise the first measurement undoes a pick the switcher
    // granted: a reload at the width it was made at, or a press before the width settled.
    const next = this._fitAt(widthPx);
    // Two things on screen depend on the width without being the dashboard's layout: the day
    // columns the configured view is fitted to while it is being edited, and whether a grid
    // holding its days is crammed, which decides whether its days scroll sideways at
    // `min_day_width` (`_daysScroll`, backlog item 663) and so whether it swipes, with or without
    // the date navigation. A list's lanes too, which fit the width side by side, scrolling, or
    // not at all.
    const shownBefore = this._shownColumnCount;
    const swipeBefore = this._swipeAvailable;
    const daysScrollBefore = this._daysScroll;
    const lanesBefore = this._listLaneMode;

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
      if (fit.view !== this._previewFit.view || fit.columns !== this._previewFit.columns) {
        this._previewFit = fit;
        this.requestUpdate();
      }
    }

    if (next.view === this._effectiveView && next.columns === this._columnCount) {
      const lanesNow = this._listLaneMode;
      if (
        this._shownColumnCount !== shownBefore ||
        this._swipeAvailable !== swipeBefore ||
        this._daysScroll !== daysScrollBefore ||
        lanesNow !== lanesBefore
      ) {
        this.requestUpdate();
      } else if (lanesNow !== null && this._listLaneModeDrawn === null) {
        // The first width to confirm the lanes as drawn renders nothing, so the update that
        // records what they were drawn as (`updated`) never comes: it is recorded here.
        this._listLaneModeDrawn = lanesNow;
      }
      return;
    }

    Logger.debug(
      `Layout changed from ${this._effectiveView}/${this._columnCount} to ` +
        `${next.view}/${next.columns} at ${Math.round(widthPx)}px`,
    );

    if (!switchingView) this._clearExpiredHeadingAnchor();
    this._effectiveView = next.view;
    this._columnCount = next.columns;
    if (!switchingView) this._refitPage();
    this.requestUpdate();
  }

  /**
   * Keeps a switch's carried day, or recognizes a page that now matches the resized home. A page
   * of the weekly windows is cut again around the day it holds (`_pagesByWeek`), so its pages
   * stay those the arrows walk at the new width.
   */
  private _refitPage(): void {
    const heading = this._headingSelection;
    if (this._pageRequested === null) {
      if (this._carriedDay !== null) this._openOnDate(Paging.pageStart(this._carriedDay));
    } else if (this._pagesByWeek) {
      this._openOnDate(Paging.pageStart(this._carriedDay ?? this._pageRequested));
    } else if (
      this.effectiveView !== 'month' &&
      this._pageRequested === Paging.pageKey(this._homeRange().start)
    ) {
      this._openOnDate(Paging.pageStart(this._pageRequested));
    }
    if (heading && heading !== this._headingSelection) {
      this._headingSelection = { ...heading, page: this._pageRequested };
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
    if (this._futureConfig) {
      this._adoptLanguage();
      return;
    }
    this._readSourcelessChoices();
    if (changedProps.has('hass') || changedProps.has('config')) this._settlePictures();
    if (this._previewSwitching && !this._previewCanSwitch) {
      // Home Assistant can change the flags without replacing the element.
      Menu.closeMenus(this.renderRoot, 'layout');
      this.setLayoutPreviewSwitching(false);
    }
    // First, so the menus, the legend and everything drawn below read this update's answer.
    const focusedTodos = this._showsTodos
      ? this._focusedInCard()?.closest('.todo-view-surface')
      : null;
    this._refreshVisibility();
    this._returnFocusFromTodos = !!focusedTodos && !this._showsTodos;

    // A modal menu outliving its button would leave the page inert, so it closes before a
    // render that takes the button away: the legend unfolding or going, every control of the
    // start group coming back into the row, or editing starting.
    if (Menu.hasOpenMenu(this.renderRoot, 'legend') && !this._legendMenuMayStayOpen()) {
      Menu.closeMenus(this.renderRoot, 'legend');
    }
    if (Menu.hasOpenMenu(this.renderRoot, 'overflow') && !this._startMenuMayStayOpen()) {
      Menu.closeMenus(this.renderRoot, 'overflow');
    }
    if (Menu.hasOpenMenu(this.renderRoot, 'layout') && !this._layoutMenuMayStayOpen()) {
      Menu.closeMenus(this.renderRoot, 'layout');
    }
    // The search panel, likewise, before the card is edited or hidden, or loses its magnifier.
    if (this._search?.isOpen && (this._isBeingEdited || this.hidden || !this._searchButton())) {
      this._search.close();
    }
    // A configuration change can move the month's form at the width it already has.
    this._syncMonthForm();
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
              this._monthNarrow !== this._dayPanelNarrow)
          : this.effectiveView !== 'month' || this._monthNarrow !== this._dayPanelNarrow))
    ) {
      this._dayPanel.close();
    }
    this._focusBeforeFold = this._focusedStartControl();
    if (this._focusedMenuButton()) this._menuFocusBefore = this._startMenuDrawn;
    else if (!this._menuFocusCarried) this._menuFocusBefore = null;
    this._menuFocusCarried = false;
    this._chipFocusBefore = this._focusedLegendPart();
    this._dockFocusBefore = this._todoSetup.kind === 'none' ? null : this._focusedDockPart();
    this._switcherFocusBefore = this._focusedSwitcherForm();
    this._tapFocusBefore = this._focusedTapTarget();
    const listPart = this._focusedMonthListPart();
    this._monthListFocus = listPart
      ? { part: listPart, day: this._monthListDrawn?.day ?? null }
      : null;

    const drawnIn = this._language;
    if (
      this._languagePending ||
      changedProps.has('hass') ||
      (changedProps.has('config') && changedProps.get('config')?.language !== this.config.language)
    ) {
      this._adoptLanguage();
    }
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
    if (this._futureConfig) return;
    // Before the pointer's answers, which rewrite every sheet the root has adopted.
    this._syncIdentitySheet();
    this._drawPointerFeedback();
    // Replaced, the element that captured the pointer hears nothing more of it.
    if (this._pointerCaptureTarget?.isConnected === false) this._dropPress();
    this._syncNewShown();
    if (this._pointerDraftFrom || this._move) this._groundTaken ??= this._gridGround();
    if (this._syncBodyArrival()) this._formFade = false;
    this._keepTapFocus();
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
        sidebar.dispose();
        this._todoSurfaces.delete('sidebar');
      }
    }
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
    // home, and the controls do nothing until editing ends.
    if (
      (changedProps.has('editMode') || changedProps.has('preview')) &&
      this._isBeingEdited &&
      this._pageRequested !== null
    ) {
      this._requestPage(null);
      this._loadPage();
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
      this._bodyArrival = undefined;
      this._swipeMotion?.cancel();
      this._swipeMotion = null;
      this._carriedDay = null;
      if (this._headingSelection || this._monthSelection || this._monthFocusDay) {
        this._headingSelection = null;
        this._monthSelection = null;
        this._monthFocusDay = null;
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
      this._configFingerprint !== null
    ) {
      if (this._syncSidebarWidthChoice(this._configFingerprint)) {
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
    this._syncNowLineTimer();
    this._syncMidnightTimer();
    this._syncReplacedRefresh();
    this._syncNowBoundaryTimer();
    this._syncClockTimer();
    this._syncVisibilityWatch();
    this._syncDaysScrollStart();
    this._syncSwipeArrival();
    this._syncFormFade();
    // The same gate as the disclosure pass: a hass refresh that changed nothing this card
    // draws re-measures neither, and neither does a clock repaint. A resize reaches
    // the cascade through the width observer.
    // What Grid draws of the to-dos moved: asked every update, so a move is told once.
    const todosMoved = this._todoDays && this._todos?.gridMoved?.(this._todoHost) === true;
    const gridChanged = this._gridDisclosureChanged(changedProps) || todosMoved;
    // Read before the passes below run: each can request another update from in here, and
    // that request belongs to the next update, not to this one.
    this._bareUpdateRequestsSeen = this._bareUpdateRequests;
    this._syncGridDisclosureSafety(gridChanged);
    this._syncHeadPin();
    // What the list's lanes were drawn as, which the next fit holds against. Not before the card
    // is measured: lanes drawn side by side for want of a width are no history to hold to.
    this._listLaneModeDrawn =
      this._measuredWidthPx !== null && this._measuredWidthPx > 0 ? this._listLaneMode : null;
    this._measureListDateColumn();
    this._syncLaneScroll();
    this._syncAreaScrollStop();
    if (gridChanged && calendarShown) {
      this._syncCascadeThreshold();
      this._syncOverflowStrip();
    }
    if (calendarShown) this._syncMonthCapacity();
    this._watchMonthProbes();
    // Where a to-do left the day a narrow month's list still lists, focus goes down its chain
    // first (spec §13.3); the list's own place for it is what is left after.
    const listFocusTaken = this._monthListFocusTaken();
    const todosPlaceListFocus = listFocusTaken?.sameDay === true && this._todoDays;
    if (listFocusTaken && !todosPlaceListFocus) this._keepMonthListFocus();
    this._keepMonthFormFocus();
    if (calendarShown) this._syncMonthListFit();
    // An open day panel draws its rows from what this update drew from: the events, the
    // configuration and the time; on a card with lists it goes with the anchor this update took
    // away, such as a "+N more" its day no longer needs (spec §4.7).
    if (this._dayPanelOrigin?.anchor.isConnected === false) this._dayPanel?.close();
    if (this._datePicker && !this._datePicker.current()) this._datePicker.close();
    this._dayPanel?.changed();
    // Focus a to-do route moved, or a to-do that left had (spec §8.7, §13.3).
    if (this._todoDays) this._todos?.calendarUpdated?.(this._todoHost);
    if (todosPlaceListFocus) this._keepMonthListFocus();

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
      this._pageRequested !== null &&
      this._pagesByWeek &&
      this._firstWeekdayMoved(changedProps)
    ) {
      // The weekly windows moved with the first weekday: the page is cut again around its day.
      this._openOnDate(Paging.pageStart(this._carriedDay ?? this._pageRequested));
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
    this._syncToolbarLabelFit();
    this._syncMonthFit();
    this._syncHeadingMiddle();
    this._syncLegendFit(false);
    this._handFocusToMenu();
    this._handFocusFromChips();
    this._handFocusAcrossSwitcher();
    // The fold plan is the calendar body's, which the To-dos body reuses unchanged (spec §7.10).
    if (calendarShown) this._syncStartFoldFit();
    // After the fit check, which may fold the row again and bring the menu back.
    this._handFocusFromMenu();
    this._noteStartMenu();
    // Before anything below scrolls an element into view in the area.
    this._syncPinnedScrollPadding();
    this._syncSearchRing();
    this._todos?.searchUpdated?.(this._todoHost);
    this._syncSearchBody();
    this._syncMonthFocus();
    Legend.markShortenedChips(this.renderRoot);
    Menu.repositionMenus(this.renderRoot);
    Toolbar.paintSelectedView(this.renderRoot);
    this._syncDockRadius();
    this._syncNote();

    // Last, as an editor that hears it may configure the card there and then.
    if (this.isConnected && this._saidEdited !== this._isBeingEdited) {
      this._saidEdited = this._isBeingEdited;
      this.dispatchEvent(new Event(Constants.PREVIEW_CHANGED_EVENT, { bubbles: true }));
    }
  }

  //-----------------------------------------------------------------------------
  // PRIVATE METHODS
  //-----------------------------------------------------------------------------

  private _noteTimer: ReturnType<typeof setTimeout> | undefined;

  /** What Home Assistant had configured the card with ({@link given}) when it last took a note. */
  private _noteOf: CalendarCardPro['given'];

  /** The dashboard's configuration when the card last looked at it for the note. */
  private _noteDashboard: unknown;

  /**
   * Has the dashboard noted once the card has drawn, and again once Home Assistant has configured
   * the card anew, editing has ended, or, by the card's next update, anything else on the dashboard
   * has changed, of which no card is told. Never by a card in full size, which stands on none.
   */
  private _syncNote(): void {
    if (!this.isConnected || this._isBeingEdited || this.overlayFrame) return this._forgetNote();
    const same = this._noteOf === this.given;
    if (same && (this._noteTimer || dashboardConfig(this) === this._noteDashboard)) return;
    this._forgetNote();
    this._noteOf = this.given;
    this._noteTimer = setTimeout(() => {
      this._noteTimer = undefined;
      this._noteDashboard = dashboardConfig(this);
      noteDashboard(this);
    }, NOTE_DELAY);
  }

  private _forgetNote(): void {
    clearTimeout(this._noteTimer);
    this._noteTimer = this._noteOf = undefined;
  }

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
        this._pageRequested === null &&
        this._pageShown === null &&
        !this._legendHidesAShownCalendar &&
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
      this._titleScrollObserver = new ResizeObserver(() => this._scheduleTitleScrollMeasure());
      // The card catches a width change that reflows every title at once; each title catches
      // its own. A transform animation resizes neither, so this cannot re-arm itself.
      this._titleScrollObserver.observe(this);
      titles.forEach((title) => {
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
    if (this._titleScrollRaf !== null) {
      cancelAnimationFrame(this._titleScrollRaf);
    }
    this._titleScrollRaf = requestAnimationFrame(() => {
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
    titles: Iterable<HTMLElement> = this.renderRoot.querySelectorAll<HTMLElement>(
      '.event-title.title-scrollable',
    ),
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

    if (this._titleScrollRaf !== null) {
      cancelAnimationFrame(this._titleScrollRaf);
      this._titleScrollRaf = null;
    }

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
      const observer = new ResizeObserver(() => this._scheduleTitleFits());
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
  private _measureTitleFits(): void {
    const config = this._rowsConfig;
    // Hyphens back first, so the rows beside the time are fitted to the titles as the browser
    // hyphenates them, which is what the cut below is measured on. A title losing its hyphens
    // then needs as many lines as it did or more, so a row cut stays cut where it was measured.
    this.renderRoot
      .querySelectorAll<HTMLElement>(`[${TitleFit.TITLE_UNHYPHENATED}]`)
      .forEach((summary) => summary.removeAttribute(TitleFit.TITLE_UNHYPHENATED));
    TitleFit.fitTitlesBesideTime(
      this.renderRoot.querySelectorAll<HTMLElement>('.summary-row.title-wrap'),
      Helpers.titlesCutBesideTime(config, this.effectiveView)
        ? Number(config.title_max_lines) || 0
        : 0,
    );
    TitleFit.unhyphenateTitleCuts(this._cappedTitles());
  }

  /** The summary of every title on the card that `title_max_lines` caps across lines. */
  private _cappedTitles(): HTMLElement[] {
    return Helpers.titlesCapped(this._rowsConfig, this.effectiveView)
      ? Array.from(this.renderRoot.querySelectorAll<HTMLElement>('.summary:not(.summary-scroll)'))
      : [];
  }

  /** Measures again on the next frame, once a resize or a font load has settled. */
  private _scheduleTitleFits(): void {
    if (this._titleFitRaf !== null) cancelAnimationFrame(this._titleFitRaf);
    this._titleFitRaf = requestAnimationFrame(() => {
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
    if (this._titleFitRaf !== null) {
      cancelAnimationFrame(this._titleFitRaf);
      this._titleFitRaf = null;
    }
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
      ...CardSize.cardSizeStyle(
        this.config,
        this.effectiveView,
        this._monthNarrow ? 'narrow' : 'wide',
        this._holdsSectionsSlot,
        !this.isExpanded,
      ),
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
    };
  }

  /**
   * Whether the card fills a height it is given: a slot of its own on a Sections dashboard
   * (`Sections.holdsSlot`), or the overlay it is in, which it fills the same way.
   */
  private get _holdsSectionsSlot(): boolean {
    return this.overlayFrame !== undefined || Sections.holdsSlot(this.layout, this.config);
  }

  /**
   * Handle visibility changes to refresh data when returning to the page
   */
  private _handleVisibilityChange = () => {
    // A hidden tab must not keep repainting, and a tab coming back must not wait a
    // minute for its line to catch up. `_syncNowLineTimer` does both, and the
    // `requestUpdate` below it is what redraws immediately on return.
    this._syncNowLineTimer();
    this._syncNowBoundaryTimer();
    this._syncClockTimer();

    if (document.visibilityState === 'visible') {
      // A boundary, a minute or midnight may have passed while the tab was hidden and its
      // timers stopped.
      if (this._wantsNowLine || this._wantsNowBoundary) {
        this.requestUpdate();
      }

      this._resyncHiddenCalendars();

      const now = Date.now();
      if (now - this._lastUpdateTime > Constants.TIMING.VISIBILITY_REFRESH_THRESHOLD) {
        Logger.debug('Visibility changed to visible, updating events');
        this.updateEvents('cache');
      }
    }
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
   * 🚨 Guarded on `isConnected` for the same reason as `_syncNowLineTimer`: a load can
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

    const page = this._pageShown;
    const config = this._loadConfigForPage(page);
    const scope = EventUtils.liveScope(hass, config);
    const releases = scope.entityIds.flatMap(
      (entityId) => LiveCalendars.hold(hass, entityId, scope.window) ?? [],
    );
    for (const release of this._liveReleases) release(0);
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
          this._instanceIdForPage(page),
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
    // A second contact while a new event is drawn has thrown it away already
    // (`_draftSecondContact`), and is no new gesture of its own.
    if (this._draft && ev.pointerId !== this._activePointerId) return;
    if (typeof ev.button === 'number' && ev.button !== 0) {
      return;
    }
    // A press on a link in an event's row is the link's: the browser follows it, so it is no
    // tap or hold on anything of the card's, and arms only for a swipe, which a finger may
    // start anywhere on the days.
    const press = this._pressPath(ev);
    const path = press?.path;
    const onLink = this._startsOnRowLink(ev, path);
    const tapTarget = onLink ? undefined : this._eventTapAt(ev, path);
    // A narrow month's day selects, and so covers whatever its day would otherwise do.
    const monthPick = onLink || tapTarget ? undefined : this._monthPickAt(ev, path);
    const dayHit = onLink || tapTarget || monthPick ? undefined : this._dayHitAt(ev, path);
    // Among a narrow month's Day List rows, where a tap on the day runs something, a press that
    // missed every row is nothing: neither the day's tap nor the card's in its place (backlog
    // item 603).
    const amongRows =
      !onLink &&
      !tapTarget &&
      !monthPick &&
      !dayHit &&
      !!path &&
      this._dayTapsActive &&
      Activation.startsAmongRows(path, ev.currentTarget);
    // A press on an event, a day or a link is theirs, so the card's ripple stays still for it
    // from start to end; the stylesheet reads the mark, and the next press anywhere else clears
    // it. A press among a day's rows is the card's own and does nothing, so it is still too.
    (ev.currentTarget as Element | null)?.toggleAttribute?.(
      'data-own-press',
      Boolean(onLink || tapTarget || dayHit || monthPick || amongRows),
    );
    const canSwipe = this._swipeStartsAt(ev);
    const swipeable = canSwipe && this._swipeAvailable;
    const edges =
      canSwipe && ev.pointerType === 'touch' && this._edgeSwipeAvailable
        ? ScrollEdge.scrollEdges(ev)
        : [];
    const edgeSwipe = ScrollEdge.pullsPastEdge(edges, 1) || ScrollEdge.pullsPastEdge(edges, -1);
    const draftFrom = this._draftAnchorFor(dayHit);
    const moveFrom = press?.lifts
      ? (this._moveFrom(ev, tapTarget, press.path, press.handedTo) ?? this._moveTodoFrom(ev))
      : undefined;
    const addContext = onLink ? undefined : this._addContextAt(ev, path);
    // A press where a new event may be drawn has a hold of its own, which draws one, and so does
    // a press on an event a drag may move, which lifts it.
    const holds =
      moveFrom !== undefined ||
      (!onLink && (draftFrom !== undefined || this._holdRunsFor(tapTarget)));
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
    if (ev.isPrimary === false || this._activePointerId !== null) {
      return;
    }

    this._activePointerId = ev.pointerId;
    this._pointerStart = { x: ev.clientX, y: ev.clientY };
    this._pointerMoved = false;
    this._holdTriggered = false;
    this._pointerTapTarget = tapTarget ?? null;
    this._pointerDayHit = dayHit ?? null;
    this._pointerMonthPick = monthPick ?? null;
    this._pointerAmongRows = amongRows;
    this._pointerAddContext = addContext ?? null;
    this._pointerOverlayDay = onLink ? null : (this._overlayDayAt(ev, path) ?? null);
    this._pointerDayAdd = onLink ? null : (this._dayAddAt(ev, path)?.element ?? null);
    this._pointerHandedTo = press?.handedTo ?? null;
    this._pointerSwipeable = swipeable;
    if (edgeSwipe) {
      this._edgeSwipe = { edges, direction: 0 };
      window.addEventListener('pointerdown', this._edgeSecondContact, true);
    }
    this._pointerOnLink = onLink;
    this._pointerDraftFrom = draftFrom ?? null;
    this._move = moveFrom ?? null;
    this._groundTaken = draftFrom || moveFrom ? this._gridGround() : null;
    // A new gesture: whatever click the last one owed has had its chance.
    this._derivedClick = null;
    // Not for a link: capture would retarget the click a tap derives to `ha-card`, and the
    // link would never see it. A swipe needs no capture to be followed, and a finger that
    // moved far enough to page derives no click at all.
    if (!onLink) this._captureActivePointer(ev.currentTarget, ev.pointerId);
    this._washDay(dayHit);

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
          if (this._pointerDraftFrom) {
            this._startDraft();
            return;
          }

          // An event's that a drag may move: it lifts, under the finger. Lifted and let go where
          // it was, it runs what the press would on an event that cannot move: the hold where
          // one runs, else the tap (`_handlePointerUp`).
          if (this._move) {
            this._startMove();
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
   * Keeps the new event's block in step with a render: painted again, so its label follows the
   * language and the time format, and taken away once the grid shows other days (and a press
   * drawing it thrown away).
   */
  private _syncNewShown(): void {
    const shown = this._newShown;
    // Off the grid while the form shows its to-do half, whose to-do may open a lane meanwhile: it
    // is held to the days and lanes shown again once it is back.
    if (!shown || shown.aside) return;
    if ((this._draft && !this._drawsNewEvents) || this._draftContext() !== shown.context) {
      if (this._drawingPress) this._draftStillShown();
      else this._dropNew();
      return;
    }
    this._paintNew();
  }

  /**
   * Whether the active press is drawing on the grid: a new event (`_draft`), or an event it
   * moves, once lifted (`_move`). Escape, a second contact, and the days giving way to others
   * end either, and a finger's scroll is refused while either is under way.
   */
  private get _drawingPress(): boolean {
    return Boolean(this._draft || this._move?.started);
  }

  /**
   * The days a grid shows, and where they and their hours stand. An all-day event is drawn by its day
   * alone, and a to-do without a time moved by it, so there the hours don't count.
   *
   * @returns The days, their boxes, and what scrolls them
   */
  private _gridGround(): GridGround {
    const bodies = [...this.renderRoot.querySelectorAll('.grid-day-body')];
    const scrolls = new Map<Element, GridScroll>();
    let at: Node | null = bodies[0] ?? null;
    while (at) {
      if (at instanceof Element) {
        const own = (at as HTMLElement).offsetWidth;
        const { width } = at.getBoundingClientRect();
        // `offsetWidth` is rounded, so within a pixel of it nothing is scaled.
        const scale = own && Math.abs(width - own) >= 1 ? width / own : 1;
        const most = {
          left: at.scrollWidth - at.clientWidth,
          top: at.scrollHeight - at.clientHeight,
        };
        scrolls.set(at, { left: at.scrollLeft, top: at.scrollTop, most, scale });
      }
      at = (at as Element).assignedSlot ?? at.parentNode ?? (at as ShadowRoot).host ?? null;
    }
    const hours = !(this._pointerDraftFrom?.allDay || this._move?.times.allDay);
    const days = bodies.map((body) => {
      const slot = Activation.daySlotOn(body);
      if (slot?.kind !== 'time') return '';
      const day = GridDraft.dayOf(slot.timestamp);
      return hours ? `${day} ${slot.startMin}-${slot.endMin}` : day;
    });
    const card = this.getBoundingClientRect();
    const boxes = bodies.map((body) => {
      const { left, width, top, height } = body.getBoundingClientRect();
      const across = [left - card.left, width];
      return hours ? [...across, top - card.top, height] : across;
    });
    return { days: days.join(), card: [card.left, card.top], boxes, scrolls };
  }

  /**
   * Whether the grid's days, or their hours, are not where the active press found them. A press tells
   * the day and the hour by where they lie, so all-day events that push the hours down under it, or
   * midnight, would have it write a time nobody chose. A scroll is no such move, but one the browser
   * cuts short, as in a card that grows, is nobody's.
   *
   * Two questions, asked apart, so that neither move can hide in the other: whether the hours moved
   * inside the card, where they go exactly as far as the events area scrolled, and whether the card
   * moved in the window, no further than the page scrolled, as a pinned card stays.
   */
  private get _groundMoved(): boolean {
    const was = this._groundTaken;
    if (!was) return false;
    const now = this._gridGround();
    if (now.days !== was.days || now.boxes.length !== was.boxes.length) return true;
    const strays = (axis: 'left' | 'top') => {
      const side = axis === 'left' ? 0 : 1;
      const [within, around] = [
        { by: 0, near: 0.1 },
        { by: 0, near: 0.1 },
      ];
      for (const [element, before] of was.scrolls) {
        const after = now.scrolls.get(element) ?? before;
        const by = (before[axis] - after[axis]) * before.scale;
        if (by === 0) continue;
        const most = after.most[axis];
        if (most < before.most[axis] && Math.abs(after[axis]) >= most - 1) return true;
        const part = this.renderRoot.contains(element) ? within : around;
        part.by += by;
        // The scale is read off a rounded size, and WebKit rounds how far a zoomed page scrolled.
        if (before.scale !== 1) part.near += 1 + Math.abs(by) / 500;
      }
      const card = now.card[side] - was.card[side];
      return (
        card < Math.min(0, around.by) - around.near ||
        card > Math.max(0, around.by) + around.near ||
        now.boxes.some((box, day) => {
          const [start, size] = [2 * side, 2 * side + 1].map(
            (edge) => box[edge] - was.boxes[day][edge],
          );
          return Math.abs(start - within.by) > within.near || Math.abs(size) > 0.1;
        })
      );
    };
    return strays('left') || (now.boxes[0]?.length > 2 && strays('top'));
  }

  /**
   * The contact of a press whose click may still come and is kept from the card: one that ended before
   * it was let go (`_dropPress`), or that lifted a to-do (`_endMove`).
   */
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
   * Where a press may draw a new event from: a grid's time area or its all-day band, while a
   * tap on a day adds an event there (`_drawsNewEvents`), so the same switch turns both on. A day
   * tap that runs another action draws nothing, and a hold there is the card's.
   *
   * @param hit - The day the press landed on, if any
   * @returns The draft's anchor, or undefined where nothing may be drawn
   */
  private _draftAnchorFor(hit: Activation.DayHit | undefined): GridDraft.DraftAnchor | undefined {
    if (!hit || !this._drawsNewEvents) return undefined;
    if (hit.allDay) return { allDay: true, timestamp: hit.timestamp };
    if (hit.minute === undefined) return undefined;
    return { allDay: false, point: { timestamp: hit.timestamp, minute: hit.minute } };
  }

  /**
   * Begins drawing a new event, from the slot or day the press is on: what a tap there would
   * add, until the pointer moves (`_moveDraft`). Escape throws it away.
   */
  private _startDraft(): void {
    const anchor = this._pointerDraftFrom;
    if (!anchor || this._draft) return;
    if (this._groundMoved) {
      this._dropPress();
      return;
    }
    this._dropNew();
    this._draft = { anchor, moved: false, under: this._pointerDayHit?.element ?? null };
    this._dragScrollLeft = this._daysArea()?.scrollLeft ?? null;
    this._newShown = {
      times: anchor.allDay
        ? GridDraft.allDayDraft(anchor.timestamp, anchor.timestamp)
        : GridDraft.timedDraft(anchor.point, anchor.point, false),
      title: '',
      calendarId: this._draftCalendarId(this._pointerDayHit?.lane),
      lane: this._pointerDayHit?.lane,
      context: this._draftContext(),
      inPopover: false,
      saved: false,
      arrived: false,
    };
    window.addEventListener('keydown', this._draftKeyDown, true);
    window.addEventListener('pointerdown', this._draftSecondContact, true);
    this._paintNew();
  }

  /**
   * What the grid shows now, as far as a draft depends on it: the view, page, edit mode,
   * day action and slots. A load failure may disable new Adds but does not displace a saved
   * block on the same slots.
   *
   * @returns A string that changes whenever any of them does
   */
  private _draftContext(): string {
    const days = [...this.renderRoot.querySelectorAll('.grid-day-body')].map((body) => {
      const slot = Activation.daySlotOn(body);
      return slot?.kind === 'time' ? GridDraft.dayOf(slot.timestamp) : '';
    });
    // The lanes too, so hiding or regrouping one ends a press drawing or moving in it.
    const lanes = this._shownLanes.map((lane) => lane.key).join('\u0000');
    return [
      this.effectiveView,
      this._pageShown,
      this._isBeingEdited,
      DayActions.dayActionKind(this.config.day_tap_action),
      lanes,
      ...days,
    ].join('|');
  }

  /**
   * Whether the draft, or the event a press moves, still stands on the days the grid shows, where
   * the press found them; throws it away, and the press with it, where it does not.
   *
   * @returns True while the draft may go on
   */
  private _draftStillShown(): boolean {
    if (!this._drawingPress || !this._newShown) return false;
    if (
      (!this._draft || this._drawsNewEvents) &&
      this._draftContext() === this._newShown.context &&
      !this._groundMoved
    )
      return true;
    Logger.debug('The days an event was drawn on are gone or moved; throwing the press away');
    this._dropPress();
    return false;
  }

  /**
   * A second contact anywhere while a new event is drawn, or an event moved, throws it away.
   * Heard on the window in the capture phase, because the toolbar's controls keep their presses
   * from the card (`stopCardGesture`) and a second finger on one would otherwise never be heard.
   */
  private readonly _draftSecondContact = (ev: PointerEvent): void => {
    if (this._drawingPress && ev.pointerId !== this._activePointerId) this._endGesture();
  };

  /**
   * Follows the pointer while a new event is drawn: the slot under it in the time area of the
   * day whose column is nearest, or that day in the all-day band, which may be another day
   * than the one the press began on.
   *
   * @param x - The pointer's viewport x
   * @param y - The pointer's viewport y
   */
  private _moveDraft(x: number, y: number): void {
    if (!this._draftStillShown()) return;
    const draft = this._draft;
    const shown = this._newShown;
    if (!draft || !shown) return;
    const anchor = draft.anchor;
    const before = shown.times;
    if (anchor.allDay) {
      const day = Activation.nearestDayAt(
        this.renderRoot.querySelectorAll('.grid-day-header'),
        x,
        this._gridDaysInView(),
      );
      if (!day) return;
      if (day.timestamp !== anchor.timestamp) draft.moved = true;
      shown.times = GridDraft.allDayDraft(anchor.timestamp, day.timestamp);
      draft.under = day.element;
    } else {
      const day = Activation.nearestDayAt(
        this.renderRoot.querySelectorAll('.grid-day-body'),
        x,
        this._gridDaysInView(),
      );
      if (!day?.band) return;
      const point = {
        timestamp: day.timestamp,
        minute: Activation.minuteAt(
          day.element.getBoundingClientRect(),
          y,
          day.band.startMin,
          day.band.endMin,
        ),
      };
      if (!GridDraft.sameSlot(point, anchor.point)) draft.moved = true;
      shown.times = GridDraft.timedDraft(anchor.point, point, draft.moved);
      draft.under = day.element;
    }
    // A pointer moves many times within one quarter hour; only a new span is drawn again.
    if (GridDraft.sameSpan(before, shown.times)) return;
    this._paintNew();
    // A day or longer, it is a banner, whose own row moves the hours.
    if (this._groundTaken) this._groundTaken = this._gridGround();
  }

  /**
   * Draws the new event as the grid draws its events: on each day it covers, the timed block it
   * will be once saved, or for an all-day one the banner, through the grid's own templates, so
   * every option that styles an event styles it. Each is rendered into an element of its own,
   * `NEW_EVENT_HOST_CLASS`, put into the day's plane or the all-day band, which the grid's
   * structure observer leaves alone: that it comes and goes changes nothing else the grid
   * draws, and its block is fitted on its own (`_fitNewBlocks`). Every render paints it again.
   * A banner on days with no all-day event of their own opens the band it is drawn into
   * (`_openBandForNew`).
   */
  private _paintNew(): void {
    const shown = this._newShown;
    if (!shown || shown.aside) {
      this._clearNewDrawing();
      this._openBandForNew(false);
      this._markMoveOrigin();
      return;
    }
    const config = this.effectiveConfig;
    const language = this.effectiveLanguage;
    const hass = this.safeHass;
    const daysOn = (selector: string, kind: 'day' | 'time') =>
      [...this.renderRoot.querySelectorAll(selector)].flatMap((element) => {
        const slot = Activation.daySlotOn(element);
        return slot?.kind === kind ? [{ element, slot, day: GridDraft.dayOf(slot.timestamp) }] : [];
      });
    const wanted = new Map<Element, unknown>();
    const dayStarts = daysOn('.grid-day-header', 'day').map(({ day }) => day);
    const byHeaderDay = shown.todo ? new Map() : this._newEventByDay(shown, dayStarts);
    if (shown.todo) {
      const { allDay, start } = shown.times;
      const column = dayStarts.indexOf(GridDraft.dayOf(start.getTime()));
      const holder = allDay
        ? this.renderRoot.querySelector('.grid-allday-band')
        : this.renderRoot.querySelectorAll('.grid-day-plane')[column];
      if (holder && column >= 0) wanted.set(holder, shown.todo.draw(start, column));
    } else
      // A timed event a full day or longer is drawn as the banner it will be once saved
      // (`multiday_banners`), so drawing or editing it across that length moves it to the band.
      if (shown.times.allDay || [...byHeaderDay.values()].some((event) => event._gridBanner)) {
        const byDay = byHeaderDay;
        const columns = dayStarts.flatMap((day, column) => (byDay.has(day) ? [column] : []));
        const shownAs = byDay.values().next().value;
        const banners: unknown[] = [];
        if (shownAs && columns.length) {
          // As the grid lays out a banner: the event's whole span, over each run of its days.
          const event = { ...shownAs, ...(shownAs._gridSource ?? {}) };
          let runStart = 0;
          for (let index = 1; index <= columns.length; index++) {
            if (index < columns.length && columns[index] === columns[index - 1] + 1) continue;
            const first = columns[runStart];
            const run = dayStarts.slice(first, columns[index - 1] + 1).map((day) => new Date(day));
            const placement = GridUtils.computeBannerPlacement(event, run);
            if (placement) {
              banners.push(
                GridRender.renderNewBanner(
                  event,
                  { ...placement, columnIndex: placement.columnIndex + first },
                  config,
                  language,
                  hass,
                ),
              );
            }
            runStart = index;
          }
        }
        // Where the days shown hold no all-day event there is no band yet: the render this asks
        // for opens one, and paints the banner into it.
        this._openBandForNew(banners.length > 0);
        const band = this.renderRoot.querySelector('.grid-allday-band');
        if (band && banners.length) wanted.set(band, banners);
      } else {
        this._openBandForNew(false);
        const bodies = daysOn('.grid-day-body', 'time');
        const byDay = this._newEventByDay(
          shown,
          bodies.map(({ day }) => day),
        );
        const showNowLine = ViewConfig.resolveTimeGridOption(config, 'show_now_line');
        const now = new Date();
        Zone.setSeconds(now, 0, 0);
        // Where the grid draws lanes, the block keeps to its calendar's slice of each day.
        const lane = this._newLane(shown);
        for (const { element, slot, day } of bodies) {
          const plane = element.querySelector(':scope > .grid-day-plane');
          const event = byDay.get(day);
          const extent = event && GridUtils.segmentMinutes(event);
          if (slot.kind !== 'time' || !plane || !event || !extent) continue;
          const band = { startMin: slot.startMin, endMin: slot.endMin, usedFallback: false };
          // As the grid marks the block under way, on today's column only.
          const nowMin =
            showNowLine &&
            day === GridDraft.dayOf(now.getTime()) &&
            GridUtils.computeNowLinePct(now, band) !== null
              ? GridUtils.minutesFromMidnight(now)
              : null;
          // What a press holds stands on a ground of its own wherever it is.
          const raised =
            (!shown.saved && !shown.inPopover) ||
            this._coversAnEvent(plane, extent.startMin, extent.endMin, band, lane?.key);
          wanted.set(
            plane,
            GridRender.renderNewTimedEvent(
              { ...event, ...extent },
              band,
              raised,
              nowMin,
              config,
              language,
              this.weatherForecasts,
              hass,
              lane,
            ),
          );
        }
      }

    for (const [holder, host] of this._newHosts) {
      if (!wanted.has(holder) || host.parentNode !== holder) this._removeNewHost(holder);
    }
    for (const [holder, template] of wanted) {
      let host = this._newHosts.get(holder);
      if (!host) {
        host = document.createElement('div');
        host.className = GridRender.NEW_EVENT_HOST_CLASS;
        host.setAttribute('data-add-draft', '');
        host.setAttribute('aria-hidden', 'true');
        litRender(template, host, { host: this });
        holder.append(host);
        this._newHosts.set(holder, host);
      } else {
        litRender(template, host, { host: this });
      }
      // While a press holds it, drawing or moving it, it floats over the now line, ringed in its own
      // color, and says when it starts where it has no time row (.grid-new-event).
      host.toggleAttribute('data-lifted', !shown.saved && !shown.inPopover);
      this._sayStart(host, holder, shown.times);
      // Home Assistant has taken what it stands for.
      host.toggleAttribute('data-written', shown.writeGeneration !== undefined);
      this._fitCarriedTodo(host);
    }
    this._fitNewBlocks();
    this._markMoveOrigin();
  }

  /**
   * Hands the stylesheet when what a press holds starts, which a block too short for a time row
   * draws after its title (`_markUntimed`), and a to-do's marker, which has none, always: on the
   * day it starts on alone, and never for one without a time, which the all-day band holds.
   *
   * @param host - What it is drawn into
   * @param holder - The day's plane, or the all-day band
   * @param times - Its times
   */
  private _sayStart(host: HTMLElement, holder: Element, times: Times.EventTimes): void {
    const slot = Activation.daySlotOn(holder.parentElement);
    const here =
      slot?.kind === 'time' &&
      GridDraft.dayOf(slot.timestamp) === GridDraft.dayOf(times.start.getTime());
    const config = this.effectiveConfig;
    const words = FormatUtils.formatTime(
      times.start,
      FormatUtils.resolveTimeFormat24h(config, this.safeHass),
      config.time_two_digit_hours,
      this.effectiveLanguage,
    );
    if (here && !times.allDay) host.style.setProperty(CARRIED_TIME, JSON.stringify(words));
    else host.style.removeProperty(CARRIED_TIME);
  }

  /**
   * Marks the blocks a press holds whose fit left them no time row, for the stylesheet to draw when
   * they start after their titles. Once they are fitted, so the title was given the whole line; it
   * gives way to the time then, cut with its ellipsis.
   *
   * @param blocks - The blocks just fitted
   */
  private _markUntimed(blocks: Iterable<HTMLElement>): void {
    const held = [...blocks].filter((block) => block.parentElement?.matches('[data-lifted]'));
    const untimed = held.map(
      (block) => !block.querySelector('.time-actual')?.getClientRects().length,
    );
    const late = held.filter((_, index) => untimed[index]);
    for (const block of late) {
      // The time takes the size the title was fitted at.
      const title = block.querySelector<HTMLElement>('.summary');
      block.style.setProperty(
        CARRIED_SCALE,
        title?.style.getPropertyValue('--calendar-card-grid-title-scale') || '1',
      );
      block.dataset.untimed = '';
    }
    // A title left no room for a letter and its ellipsis gives way whole.
    const alone = late.filter((block) => {
      const title = block.querySelector<HTMLElement>('.event-title');
      return title !== null && isCrowdedOut(title);
    });
    for (const block of alone) block.dataset.untimed = 'alone';
    for (const block of alone) {
      const line = block.querySelector<HTMLElement>('.summary-row');
      if (!line || line.scrollWidth <= line.clientWidth) continue;
      block.dataset.untimed = 'alone bare';
      fitCarriedTime(line, block, Number.parseFloat(block.style.getPropertyValue(CARRIED_SCALE)));
    }
  }

  /**
   * The same for a to-do's marker, whose time always stands after its title: too narrow for both, it
   * keeps its ring and the time, then the time alone, then that smaller.
   *
   * @param host - What it is drawn into
   */
  private _fitCarriedTodo(host: HTMLElement): void {
    const marker = host.querySelector<HTMLElement>('.todo-grid-marker.grid-carried');
    const title = marker?.querySelector<HTMLElement>('.todo-grid-title');
    if (!marker || !title) return;
    marker.removeAttribute('data-untimed');
    marker.style.removeProperty(CARRIED_SCALE);
    if (!isCrowdedOut(title)) return;
    marker.dataset.untimed = 'alone';
    if (marker.scrollWidth <= marker.clientWidth) return;
    marker.dataset.untimed = 'alone bare';
    fitCarriedTime(marker, marker, 1);
  }

  /**
   * Whether the new event's piece of a day lies over an event or a to-do the day draws, which is
   * when it is drawn raised, hiding what is beneath it as a block over another does.
   *
   * @param plane - The day's plane
   * @param fromMin - Where the piece starts, in minutes of the day
   * @param untilMin - Where it ends
   * @param band - The day's visible band
   * @param lane - The lane it is drawn in, where the grid draws lanes: only what that lane draws
   *   lies under it
   * @returns True where it covers part of one
   */
  private _coversAnEvent(
    plane: Element,
    fromMin: number,
    untilMin: number,
    band: { startMin: number; endMin: number },
    lane?: string,
  ): boolean {
    const { topPct, heightPct } = Activation.spanPct(fromMin, untilMin, band);
    const column = this._todoDays
      ? [...this.renderRoot.querySelectorAll('.grid-day-plane')].indexOf(plane)
      : -1;
    const drawn = [
      ...plane.querySelectorAll<HTMLElement>(':scope > .grid-event'),
      ...this.renderRoot.querySelectorAll<HTMLElement>(
        `.todo-grid-day[data-column="${column}"] > .todo-grid-at`,
      ),
    ];
    const under = lane === undefined ? drawn : drawn.filter((each) => each.dataset.lane === lane);
    return under.some((each) => {
      const top = parseFloat(each.style.getPropertyValue('--calendar-card-grid-block-top'));
      const height =
        parseFloat(each.style.getPropertyValue('--calendar-card-grid-block-height')) ||
        // A to-do's marker is as tall as its line, whatever the hours are.
        (100 * each.getBoundingClientRect().height) /
          plane.parentElement!.getBoundingClientRect().height;
      return top < topPct + heightPct && topPct < top + height;
    });
  }

  /**
   * Has the new event's blocks fitted as any block is: its title clamped to the room it has,
   * and fitted again whenever it is resized or its text changes, as the grid's observers do for
   * every block, with its title scrolling where long titles scroll. The full refit a block's
   * arrival sets off elsewhere would measure every block on the grid, twice a press, for one
   * that changes nothing about them. A block that has gone, with its host or replaced inside
   * it, is forgotten.
   */
  private _fitNewBlocks(): void {
    for (const block of [...this._newObserved]) {
      if (block.isConnected) continue;
      for (const [target, observed] of this._gridDisclosureTargets) {
        if (observed !== block) continue;
        this._gridDisclosureObserver?.unobserve(target);
        this._gridDisclosureTargets.delete(target);
      }
      this._newObserved.delete(block);
    }
    const blocks = [...this._newHosts.values()].flatMap((host) => [
      ...host.querySelectorAll<HTMLElement>(':scope > .grid-event'),
    ]);
    if (!blocks.length) return;
    // A grid with no timed block of its own has no observers yet.
    if (!this._gridDisclosureObserver) this._syncGridDisclosureSafety(false);
    const observer = this._gridDisclosureObserver;
    if (!observer) return;
    let added = false;
    for (const block of blocks) {
      this._newObserved.add(block);
      for (const target of [block, ...block.querySelectorAll('.summary, .event-title')]) {
        if (this._gridDisclosureTargets.has(target)) continue;
        this._gridDisclosureTargets.set(target, block);
        observer.observe(target);
        this._gridDisclosureDirty.add(block);
        added = true;
      }
    }
    if (!added) return;
    this._scheduleGridDisclosureSafety(false);
    this._syncTitleScroll();
  }

  /**
   * Takes the new event out of one element.
   *
   * @param holder - The day's plane or the all-day band it is drawn into
   */
  private _removeNewHost(holder: Element): void {
    this._newHosts.get(holder)?.remove();
    this._newHosts.delete(holder);
  }

  /** Takes the new event off the grid, and its blocks off the observers. */
  private _clearNewDrawing(): void {
    for (const holder of [...this._newHosts.keys()]) this._removeNewHost(holder);
    this._fitNewBlocks();
  }

  /**
   * Ends the press drawing a new event. Its block goes with it, unless the popover has just
   * opened on it, which keeps it until the popover closes (`_newClosed`).
   */
  private _endDraft(): void {
    if (!this._draft) return;
    this._draft = null;
    window.removeEventListener('keydown', this._draftKeyDown, true);
    window.removeEventListener('pointerdown', this._draftSecondContact, true);
    if (!this._newShown?.inPopover) this._dropNew();
  }

  /** Takes the new event's block away, whatever it was waiting for. */
  private _dropNew(): void {
    this._clearNewDrawing();
    this._newShown = null;
    this._markMoveOrigin();
    this._openBandForNew(false);
  }

  /**
   * Opens the grid's all-day band for the new event's banner, or closes it once the banner goes.
   * A grid draws its band for the all-day events of the days it shows, and a new one is not
   * among them until it is saved and the card's events bring it, so on days without one the
   * band opens, one row, while the banner is drawn: switched to all-day in the popover, the new
   * event would otherwise have nowhere to be drawn. That row is the banner's own, as every row
   * of the band is, so it costs the height one all-day event does. A grid whose days hold an
   * all-day event draws its band anyway, and is unchanged by this. Renders only where it changes.
   *
   * @param open - Whether the new event is drawn as a banner
   */
  private _openBandForNew(open: boolean): void {
    if (open === this._bandOpenForNew) return;
    this._bandOpenForNew = open;
    // The band's row moves the hours, so a press reads them anew once it is drawn.
    this._groundTaken = null;
    this.requestUpdate();
  }

  /**
   * Follows the popover adding the new event: its block moves with the times, takes the
   * calendar's color, and is titled as it is typed.
   *
   * @param draft - The popover's draft
   */
  private _followNew(draft: PopoverModel.Draft): void {
    const shown = this._newShown;
    if (!shown?.inPopover) return;
    shown.times = draft.times;
    shown.title = draft.summary;
    shown.calendarId = draft.calendarId;
    shown.location = draft.location;
    shown.description = draft.description;
    this._paintNew();
  }

  /**
   * The popover adding the new event has closed. Thrown away, its block goes at once; saved,
   * it stays until a successful load replaces it or the card leaves those Grid slots.
   */
  private _newClosed(): void {
    const shown = this._newShown;
    if (!shown?.inPopover) return;
    shown.inPopover = false;
    if (!shown.saved || shown.arrived) this._dropNew();
  }

  /**
   * A full load committed the saved calendar's answer without carrying its stale events.
   * The block goes, or goes as the popover closes if it is still open.
   *
   * @param shown - The block the saved event was added from
   */
  private _newArrived(shown: NonNullable<CalendarCardPro['_newShown']>): void {
    if (this._newShown !== shown) return;
    shown.arrived = true;
    if (!shown.inPopover) this._dropNew();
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
   * Refuses the `touchend` of the finger lifting now, for a moment (`_swallowTouchEnd`), as what
   * its press runs opens a panel over the card: the popover or the overlay. The finger lifts onto
   * that panel, where the mouse events and click a browser derives from the touch would act. Not
   * a click, whose touch has ended already, nor a pen, which sends no touch events.
   */
  private _refuseLiftingTouch(): void {
    if (this._lifting === 'touch') {
      this._swallowTouchEndUntil = Date.now() + Constants.TIMING.DERIVED_CLICK_WINDOW;
    }
  }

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
   * Escape while a new event is drawn, or an event moved, throws it away, and the press with
   * it. Heard on the window, since a pointer press leaves no focus in the card for a key to
   * reach it by.
   */
  private readonly _draftKeyDown = (ev: KeyboardEvent): void => {
    if (ev.key !== 'Escape' || !this._drawingPress) return;
    ev.preventDefault();
    ev.stopPropagation();
    this._endGesture();
  };

  /**
   * Refuses native scrolling during event drawing/moving and for a fresh outward swipe at a
   * horizontal scroll edge. Only those layouts bind a non-passive listener.
   */
  private readonly _touchMove = {
    handleEvent: (ev: TouchEvent): void => {
      if (this._drawingPress) {
        if (ev.cancelable) ev.preventDefault();
        return;
      }
      const edge = this._edgeSwipe;
      const start = this._pointerStart;
      if (!edge || !start) return;
      if (!ev.cancelable || ev.touches.length !== 1 || !this._edgeSwipeAvailable) {
        this._clearEdgeSwipe();
        return;
      }
      const dx = ev.touches[0].clientX - start.x;
      const dy = ev.touches[0].clientY - start.y;
      const sideways = Math.abs(dx) >= Constants.UI.SWIPE_MIN_SLOPE_RATIO * Math.abs(dy);
      if (!edge.direction) {
        // Take the first clear outward move or leave this gesture to native scrolling.
        if (Math.hypot(dx, dy) <= 4) return;
        if (this._holdTriggered || !sideways || !ScrollEdge.pullsPastEdge(edge.edges, dx)) {
          this._clearEdgeSwipe();
          return;
        }
        edge.direction = dx < 0 ? -1 : 1;
      } else if (!sideways || edge.direction !== Math.sign(dx)) {
        this._clearEdgeSwipe();
        this._springBackSwipe();
        return;
      }
      ev.preventDefault();
    },
    passive: false,
  };

  private readonly _edgeSecondContact = (ev: PointerEvent): void => {
    if (ev.pointerType === 'touch' && ev.pointerId !== this._activePointerId) this._endGesture();
  };

  private _clearEdgeSwipe(): void {
    if (!this._edgeSwipe) return;
    this._edgeSwipe = null;
    window.removeEventListener('pointerdown', this._edgeSecondContact, true);
  }

  /**
   * Whether a press on this card may draw a new event: a grid whose day taps add, and a calendar
   * that takes one, since the form a length drawn opens starts on an event.
   */
  private get _drawsNewEvents(): boolean {
    return this._gridDaysAdd && this._canAddEvents;
  }

  /** Whether a press on this card's day adds in Grid, which shows there what the form is adding. */
  private get _gridDaysAdd(): boolean {
    return (
      this.effectiveView === 'grid' &&
      DayActions.dayActionKind(this.config.day_tap_action) === 'add'
    );
  }

  /**
   * The calendar a new event would be added to, as the popover will preselect it.
   *
   * @param lane - The lane the press was in, where the grid draws lanes
   * @returns Its entity id, or undefined where no calendar takes one
   */
  private _draftCalendarId(lane?: string): string | undefined {
    return AddEvent.preselectedCalendarId(
      this._writableCalendars,
      this._addEventHiddenIds,
      this._laneCalendars(lane),
    );
  }

  /**
   * The new event as Home Assistant will return it once saved: its title, or "New event", its
   * times, location and description, on its calendar.
   *
   * @param shown - The new event
   * @returns Its event data, before the card has matched it to a calendar entry
   */
  private _newEventSource(
    shown: NonNullable<CalendarCardPro['_newShown']>,
  ): Types.CalendarEventData {
    const { times } = shown;
    const dayAfter = (date: Date) =>
      Zone.at(Zone.year(date), Zone.month(date), Zone.date(date) + 1);
    const span = {
      start: times.allDay
        ? { date: FormatUtils.getLocalDateKey(times.start) }
        : { dateTime: times.start.toISOString() },
      end: times.allDay
        ? { date: FormatUtils.getLocalDateKey(dayAfter(times.end)) }
        : { dateTime: times.end.toISOString() },
    };
    // An event a drag moves is drawn as itself, at its new times.
    if (shown.moving) return { ...shown.moving.source, ...span, _entityId: shown.calendarId };
    return {
      summary: shown.title.trim() || Localize.getTranslations(this.effectiveLanguage).newEvent,
      ...span,
      ...(shown.location?.trim() && { location: shown.location }),
      ...(shown.description?.trim() && { description: shown.description }),
      _entityId: shown.calendarId,
    };
  }

  /**
   * The new event as the card will show it once saved, by day: matched to the calendar entry
   * that will admit it (`processEvents`) and grouped into days as the card's events are
   * (`groupEventsByDay`), so that entry's options, its text replacements and every rule about
   * which days show what apply as they will. Where the card would not show it at all, as a
   * title an entry's filter turns away or a time a hidden past covers, it is split into days as
   * it stands, with the entry it matched, else its calendar's first entry, so a press drawing it
   * still sees where it goes.
   *
   * @param shown - The new event
   * @param dayStarts - The days the grid shows, as the start of each
   * @returns Its pieces, by the start of the day each is on
   */
  private _newEventByDay(
    shown: NonNullable<CalendarCardPro['_newShown']>,
    dayStarts: readonly number[],
  ): Map<number, Types.CalendarEventData> {
    const config = this.effectiveConfig;
    const source = this._newEventSource(shown);
    const byDay = new Map<number, Types.CalendarEventData>();
    const [matched] = EventUtils.processEvents([source], config);
    if (matched) {
      const days = EventUtils.groupEventsByDay(
        [matched],
        config,
        this.isExpanded,
        this.effectiveLanguage,
        this.effectiveView,
        this.hass,
      );
      for (const day of days) {
        const event = day.events.find((candidate) => !candidate._isEmptyDay);
        if (event) byDay.set(GridDraft.dayOf(day.timestamp), event);
      }
      if (byDay.size) return byDay;
    }
    if (!dayStarts.length) return byDay;
    // The entry it matched where one admits it, a private one included, which the first may not be.
    const calendarEntry = config.entities.find(
      (candidate) => typeof candidate === 'object' && candidate.entity === source._entityId,
    );
    const entry =
      matched?._matchedConfig ??
      (typeof calendarEntry === 'object'
        ? EventUtils.entryForTitle(calendarEntry, (source._source ?? source).summary)
        : calendarEntry);
    const asItStands: Types.CalendarEventData = {
      ...source,
      ...(typeof entry === 'object' && { _matchedConfig: entry }),
    };
    // A private entry keeps its words off the card even here, as `groupEventsByDay` does.
    if (PrivateEvents.isPrivate(asItStands)) {
      const shown = PrivateEvents.privateText(
        source,
        asItStands._matchedConfig,
        this.effectiveLanguage,
      );
      asItStands.summary = shown.title;
      asItStands.location = '';
      asItStands.description = '';
      asItStands._privateTitle = shown.locked.title || undefined;
    }
    asItStands._entityLabel = EventUtils.getEntityLabel(source._entityId, config, asItStands);
    const first = new Date(Math.min(...dayStarts));
    const last = new Date(Math.max(...dayStarts));
    const end = Zone.at(Zone.year(last), Zone.month(last), Zone.date(last) + 1);
    const asBanner = EventUtils.drawsAsGridBanner(asItStands, config);
    for (const piece of GridUtils.splitGridEventByDay(asItStands, first, end)) {
      const day = piece.start.dateTime
        ? Zone.parse(piece.start.dateTime)
        : FormatUtils.parseAllDayDate(piece.start.date ?? '');
      byDay.set(GridDraft.dayOf(day.getTime()), asBanner ? { ...piece, _gridBanner: true } : piece);
    }
    return byDay;
  }

  /**
   * The box of the draft's piece on one day, for the popover to open beside.
   *
   * @param element - A day's time area, or its header for an all-day draft
   * @returns The box, in viewport coordinates
   */
  private _draftBoxOn(element: Element): Feedback.PressOrigin['rect'] {
    const rect = element.getBoundingClientRect();
    const slot = Activation.daySlotOn(element);
    const times = this._newShown?.times;
    const piece =
      times && !times.allDay && slot?.kind === 'time'
        ? GridDraft.pieceOnDay(times, slot.timestamp)
        : undefined;
    if (!piece || slot?.kind !== 'time') return rect;
    const { topPct, heightPct } = Activation.spanPct(piece.fromMin, piece.untilMin, slot);
    const top = rect.top + (rect.height * topPct) / 100;
    return {
      left: rect.left,
      right: rect.right,
      top,
      bottom: top + (rect.height * heightPct) / 100,
    };
  }

  /**
   * Whether a press on this card may move an event by drag: a grid whose events open their
   * popover (`event_tap_action` or `event_hold_action` is `details`), where it may change them.
   * Which events, among those, is each event's own (`_moveFrom`).
   */
  private get _movesEvents(): boolean {
    if (this.effectiveView !== 'grid' || this._isBeingEdited) return false;
    if (this.config.allow_event_edit === false) return false;
    return [this.config.event_tap_action, this.config.event_hold_action].some(
      (action) => EventActions.eventActionKind(action) === 'details',
    );
  }

  /**
   * The event a press may move, read at pointer-down: a grid's timed block for an event that
   * starts and ends on one day (`movableTimes`) and that the popover may change. Repeating
   * events included; their drop asks which occurrences it moves (`_dropMove`).
   *
   * @param ev - A pointer-down on `ha-card`
   * @param hit - The event it landed on, if any
   * @param path - The path the press is read from (`_pressPath`)
   * @param handedTo - The event the browser handed a touch to, where that is not `hit`
   * @returns The move it arms, not yet started, or undefined
   */
  private _moveFrom(
    ev: PointerEvent,
    hit: Activation.EventTapHit | undefined,
    path: ReadonlyArray<EventTarget>,
    handedTo?: EventTarget,
  ): EventDrag | undefined {
    if (!hit || !this._movesEvents) return undefined;
    const element = hit.element;
    if (!(element instanceof Element) || !element.classList.contains('grid-event')) {
      return undefined;
    }
    const { event } = hit.target;
    const entityId = event._entityId;
    const entry = EventDetails.buildDetailEntry(event);
    if (!entityId || !entry?.uid) return undefined;
    const times = GridMove.movableTimes(entry);
    if (!times || !this._eventPermissions(event, entry).canEdit) return undefined;

    const body = path.find((node) => Activation.daySlotOn(node)?.kind === 'time') as
      Element | undefined;
    const slot = Activation.daySlotOn(body);
    if (!body || slot?.kind !== 'time') return undefined;
    return {
      element,
      clickOwner: handedTo ?? element,
      target: hit.target,
      entry,
      times,
      key: {
        entityId,
        uid: entry.uid,
        recurrenceId: entry.recurrence_id,
        start: times.start.getTime(),
      },
      grab: {
        timestamp: slot.timestamp,
        minute: GridMove.preciseMinuteAt(
          body.getBoundingClientRect(),
          ev.clientY,
          slot.startMin,
          slot.endMin,
        ),
      },
      started: false,
      left: false,
      blocked: false,
      under: body,
    };
  }

  /**
   * The to-do a press may move, read at pointer-down: a pill or a marker of Grid's whose due date
   * its details could change (`TodoRuntime.gridMove`). A to-do with a time moves as an event of no
   * length does, one without by days alone.
   *
   * @param ev - A pointer-down on `ha-card`
   * @returns The move it arms, not yet started, or undefined
   */
  private _moveTodoFrom(ev: PointerEvent): TodoDrag | undefined {
    const todo = this._movesTodos ? this._todos?.gridMove?.(this._todoHost, ev) : undefined;
    if (!todo) return undefined;
    const { allDay, start } = todo;
    const body = [...this.renderRoot.querySelectorAll('.grid-day-body')].find((each) => {
      const slot = Activation.daySlotOn(each);
      return slot?.kind === 'time' && GridDraft.dayOf(slot.timestamp) === GridDraft.dayOf(+start);
    });
    const slot = Activation.daySlotOn(body);
    if (!body || slot?.kind !== 'time') return undefined;
    return {
      todo,
      contact: ev.pointerId,
      times: { allDay, start, end: start },
      grab: {
        timestamp: slot.timestamp,
        minute: GridMove.preciseMinuteAt(
          body.getBoundingClientRect(),
          ev.clientY,
          slot.startMin,
          slot.endMin,
        ),
      },
      started: false,
      left: false,
      blocked: false,
      under: body,
    };
  }

  /**
   * Whether a press on this card may move a to-do by drag: Grid, its days holding to-dos. Which of
   * them, each press asks (`_moveTodoFrom`).
   */
  private get _movesTodos(): boolean {
    return this._todoDays && this.effectiveView === 'grid';
  }

  /**
   * Lifts the event or to-do the press is on: drawn as itself, where it is, raised over its own block,
   * which fades (`_markMoveOrigin`), to follow the pointer from here (`_followMove`). Escape
   * puts it back.
   */
  private _startMove(): void {
    const move = this._move;
    if (!move || move.started || this._draft) return;
    if (this._groundMoved) {
      this._dropPress();
      return;
    }
    this._dropNew();
    move.started = true;
    // A to-do's own click opens its details, so its press was not captured until now.
    if (move.todo) {
      this._captureActivePointer(this.renderRoot.querySelector('ha-card'), move.contact);
    }
    this._dragScrollLeft = this._daysArea()?.scrollLeft ?? null;
    this._washDay(undefined);
    if (this._holdIndicator) {
      Feedback.removeHoldIndicator(this._holdIndicator);
      this._holdIndicator = null;
    }
    this._newShown = {
      times: move.times,
      title: '',
      context: this._draftContext(),
      inPopover: false,
      saved: false,
      arrived: false,
      ...(move.todo
        ? { todo: move.todo }
        : {
            calendarId: move.key.entityId,
            moving: { key: move.key, source: move.target.event._source ?? move.target.event },
            lane: Lanes.eventLaneKey(move.target.event),
          }),
    };
    window.addEventListener('keydown', this._draftKeyDown, true);
    window.addEventListener('pointerdown', this._draftSecondContact, true);
    this._paintNew();
  }

  /**
   * The span the grid's days are seen in, so a drag never lands on a day scrolled out of view
   * or under the pinned hour axis (`Activation.daysInView`).
   *
   * @returns The viewport span, or undefined without an events area
   */
  private _gridDaysInView(): { left: number; right: number } | undefined {
    const area = this._daysArea();
    this._dragScrollLeft = area?.scrollLeft ?? null;
    return Activation.daysInView(
      area,
      this.renderRoot.querySelector('.grid-container > .grid-axis'),
    );
  }

  /**
   * The events area, which scrolls a crammed grid's days sideways.
   *
   * @returns The area, or null before it is drawn
   */
  private _daysArea(): Element | null {
    return this.renderRoot.querySelector('.content-container');
  }

  /**
   * Follows the pointer with the event a press moves: the time area of the day whose column is
   * nearest, and as many quarter hours up or down as the pointer went (`movedTimes`).
   *
   * @param x - The pointer's viewport x
   * @param y - The pointer's viewport y
   */
  private _followMove(x: number, y: number): void {
    if (!this._draftStillShown()) return;
    const move = this._move;
    const shown = this._newShown;
    if (!move || !shown) return;
    const day = Activation.nearestDayAt(
      this.renderRoot.querySelectorAll('.grid-day-body'),
      x,
      this._gridDaysInView(),
    );
    if (!day?.band) return;
    if (move.times.allDay) {
      // A to-do without a time takes the day under the pointer, wherever it is over it. Carried down
      // its own day it is where it was, and still no press that stayed put, which opens its details.
      const from = this._pointerStart;
      if (from && Math.hypot(x - from.x, y - from.y) > Constants.UI.POINTER_MOVE_TOLERANCE) {
        move.left = true;
      }
      this._moveTo(move, shown, GridDraft.allDayDraft(day.timestamp, day.timestamp));
      return;
    }
    const at = {
      timestamp: day.timestamp,
      minute: GridMove.preciseMinuteAt(
        day.element.getBoundingClientRect(),
        y,
        day.band.startMin,
        day.band.endMin,
      ),
    };
    const times = GridMove.movedTimes(move.times, move.grab, at, day.band);
    move.under = day.element;
    move.blocked = times === undefined;
    if (!times) {
      move.left = true;
      return;
    }
    this._moveTo(move, shown, times);
  }

  /**
   * Draws what a press moves at other times.
   *
   * @param move - The move
   * @param shown - Its block
   * @param times - Where the pointer has it
   */
  private _moveTo(
    move: EventDrag | TodoDrag,
    shown: NonNullable<CalendarCardPro['_newShown']>,
    times: Times.EventTimes,
  ): void {
    if (GridDraft.sameSpan(shown.times, times)) return;
    shown.times = times;
    if (!GridDraft.sameSpan(times, move.times)) move.left = true;
    this._paintNew();
  }

  /**
   * Saves a to-do where a press let it go, and says so as for an event: where it went, with Undo, or
   * why it is back. Every surface draws it there already (`TodoOps.dueShown`), so its block goes with
   * the press.
   *
   * @param move - The move
   * @param times - Where it was let go
   */
  private _dropTodo(move: TodoDrag, times: Times.EventTimes): void {
    const tell = (result: 'moved' | { readonly failed: string }): void => {
      if (result === 'moved') this._notifyMoved(move.times, times, () => undo(tell));
      else this._notify(result.failed);
    };
    const undo = move.todo.drop(times.start, tell);
  }

  /**
   * Moves the event where the press let it go. A single event is written at once, as Calendar
   * on macOS moves one, and stays drawn there until the refresh after the write. A repeating one
   * opens its popover at the new times: an occurrence asks first whether the move is for it or
   * for it and every later one, a series stored with its rule offers Save, and either puts it
   * back on Cancel.
   *
   * @param move - The move
   * @param shown - Its block
   * @param ev - The pointer-up
   */
  private _dropMove(
    move: EventDrag,
    shown: NonNullable<CalendarCardPro['_newShown']>,
    ev: PointerEvent,
  ): void {
    // An event that repeats, an occurrence of a series or a series stored with its rule, is moved
    // in the popover, which keeps the rule and moves it with the event; written here, the rule
    // would be lost.
    if (!move.entry.recurrence_id && !move.entry.rrule) {
      shown.saved = true;
      this._markMoveOrigin();
      void this._writeMove(move, shown);
      return;
    }
    const box = move.under ? this._draftBoxOn(move.under) : undefined;
    const params = this._detailsParams(move.target.event, move.target.color, {
      x: ev.clientX,
      y: ev.clientY,
      pointerType: ev.pointerType,
      rect: box,
    });
    if (!params) return;
    shown.inPopover = true;
    this._openPopover({
      ...params,
      moved: shown.times,
      updated: (...ids) => {
        if (this._newShown === shown) {
          shown.saved = true;
          shown.calendarId = ids[0] ?? move.key.entityId;
          this._markMoveOrigin();
        }
        return this._refreshAfterWrite(
          { ids: ids.length ? ids : [move.key.entityId] },
          this._newShown === shown ? shown : undefined,
        );
      },
      closed: () => {
        if (this._newShown === shown) this._newClosed();
        return undefined;
      },
    });
  }

  /**
   * Writes a single event at the times it was dropped at. Refused, it goes back where it was and
   * Home Assistant shows why, in its own notification. Saved, that notification says where it
   * went and offers Undo (`_undoMove`), since a drop is written with nothing asked first.
   *
   * @param move - The move
   * @param shown - Its block, drawn where it was dropped
   */
  private async _writeMove(
    move: EventDrag,
    shown: NonNullable<CalendarCardPro['_newShown']>,
  ): Promise<void> {
    const hass = this.safeHass;
    const entityId = move.key.entityId;
    try {
      if (!hass) throw new Error('Home Assistant is not connected');
      await Writes.updateEvent(
        hass,
        { entityId, uid: move.key.uid },
        GridMove.moveWrite(move.entry, shown.times),
      );
    } catch (error) {
      Logger.warn('Moving the event failed', error);
      if (this._newShown === shown) this._dropNew();
      this._notify(Writes.writeErrorMessage(error) ?? 'Unknown error');
      return;
    }
    Logger.debug(`Moved an event of ${entityId}`);
    this._refreshAfterWrite({ ids: [entityId] }, this._newShown === shown ? shown : undefined);
    this._notifyMoved(move.times, shown.times, () => void this._undoMove(move, shown));
  }

  /**
   * Says where a drop put an event or a to-do, with Undo beside it.
   *
   * @param from - Where it was
   * @param to - Where it is
   * @param undo - Puts it back
   */
  private _notifyMoved(from: Times.EventTimes, to: Times.EventTimes, undo: () => void): void {
    const translations = Localize.getTranslations(this.effectiveLanguage);
    this._notify(
      GridMove.movedMessage(
        from,
        to,
        translations,
        FormatUtils.resolveTimeFormat24h(this.effectiveConfig, this.safeHass),
        this.effectiveConfig.time_two_digit_hours,
        this.effectiveLanguage,
      ),
      { text: translations.undo, action: undo },
    );
  }

  /**
   * Moves an event a drag moved back to the times it had, for the Undo in the notification the
   * move left (`_writeMove`). Writes the event as it was stored before the move, so nothing but
   * its times changes twice. Refused, Home Assistant shows why, as for the move.
   *
   * @param move - The move to undo
   * @param shown - Its block, which goes if it is still drawn where it was dropped
   */
  private async _undoMove(
    move: EventDrag,
    shown: NonNullable<CalendarCardPro['_newShown']>,
  ): Promise<void> {
    const hass = this.safeHass;
    const entityId = move.key.entityId;
    try {
      if (!hass) throw new Error('Home Assistant is not connected');
      await Writes.updateEvent(
        hass,
        { entityId, uid: move.key.uid },
        GridMove.moveWrite(move.entry, move.times),
      );
    } catch (error) {
      Logger.warn('Moving the event back failed', error);
      this._notify(Writes.writeErrorMessage(error) ?? 'Unknown error');
      return;
    }
    Logger.debug(`Moved an event of ${entityId} back`);
    if (this._newShown === shown) this._dropNew();
    this._refreshAfterWrite({ ids: [entityId] });
  }

  /**
   * Shows a message in Home Assistant's own notification, at the foot of the screen.
   *
   * @param message - What to say
   * @param action - A button beside it, and what pressing it does
   */
  private _notify(message: string, action?: { text: string; action: () => void }): void {
    const notification = new Event('hass-notification', { bubbles: true, composed: true });
    (notification as Event & { detail?: unknown }).detail = action
      ? { message, action, duration: Constants.TIMING.MOVE_UNDO_TOAST }
      : { message };
    this.dispatchEvent(notification);
  }

  /**
   * Ends the press moving an event. Its block goes with it, unless it was dropped, which keeps
   * it while the popover asks about it or until the refresh after its write brings it.
   */
  private _endMove(): void {
    const move = this._move;
    if (!move) return;
    this._move = null;
    if (!move.started) return;
    // However it ended, the click a browser derives from the press is not a tap on the event:
    // thrown away by Escape or a second contact before the pointer lifted, it would otherwise
    // open the event the press set out to move. Pointer-up guards the same element already,
    // which for a touch handed to an event beside the finger is that event, not the block.
    // A to-do hears its click itself, before the card does, so it is kept from the whole card.
    if (move.todo) this._refuseClickOf(move.contact);
    else {
      this._derivedClick = {
        element: move.clickOwner,
        deadline: Date.now() + Constants.TIMING.DERIVED_CLICK_WINDOW,
      };
    }
    if (!this._draft) {
      window.removeEventListener('keydown', this._draftKeyDown, true);
      window.removeEventListener('pointerdown', this._draftSecondContact, true);
    }
    const shown = this._newShown;
    if ((shown?.moving || shown?.todo) && !shown.inPopover && !shown.saved) this._dropNew();
  }

  /**
   * Fades the block of the event a drag moves while it is lifted, and hides it once it is
   * dropped, through an attribute on the block the grid drew, which its structure observers do
   * not see. Found by the event it draws rather than kept from the press, since a render may
   * draw another event in that element meanwhile, and the refresh after the move draws the
   * event in its new place.
   */
  private _markMoveOrigin(): void {
    const shown = this._newShown;
    const key = shown?.moving?.key;
    const state = shown?.saved ? 'dropped' : 'lifted';
    if (shown?.todo) {
      for (const each of this.renderRoot.querySelectorAll<HTMLElement>('[data-todo-focus=grid]')) {
        if (each.dataset.key === shown.todo.key) each.setAttribute('data-move-origin', state);
        else each.removeAttribute('data-move-origin');
      }
      return;
    }
    const blocks = this.renderRoot.querySelectorAll(key ? '.grid-event' : '[data-move-origin]');
    for (const block of blocks) {
      const tap =
        key && !block.closest(`.${GridRender.NEW_EVENT_HOST_CLASS}`)
          ? Activation.tapTargetOn(block)
          : undefined;
      const origin =
        key !== undefined &&
        tap !== undefined &&
        GridMove.isMoveOrigin(key, tap.event._entityId, EventDetails.buildDetailEntry(tap.event));
      if (!origin) block.removeAttribute('data-move-origin');
      else if (block.getAttribute('data-move-origin') !== state) {
        block.setAttribute('data-move-origin', state);
      }
    }
  }

  /**
   * Refuses the browser's own text selection and drag while a press is on an event a drag may
   * move, which would otherwise take the pointer from the card.
   */
  private readonly _refuseNativeDrag = (ev: Event): void => {
    if (this._move && ev.cancelable) ev.preventDefault();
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
   * The day a press landed on, and in a grid's time area the hour, while a tap on a day runs
   * something there (`_dayTapsActive`). Undefined on an event, which covers its day, and off the
   * days.
   *
   * @param ev - A pointer-down on `ha-card`
   * @param path - The path the press is read from (`_pressPath`)
   * @returns Where the press landed, or undefined
   */
  private _dayHitAt(
    ev: PointerEvent,
    path: ReadonlyArray<EventTarget> | undefined,
  ): Activation.DayHit | undefined {
    if (!path || !this._dayTapsActive) return undefined;
    return Activation.findDayHit(path, ev.currentTarget, { x: ev.clientX, y: ev.clientY });
  }

  /**
   * Whether a lane a to-do list has of its own is drawn (backlog item 494). False on a card
   * without lists, which never reads its lanes for it.
   */
  private get _hasListLanes(): boolean {
    return this._todoSetup.kind !== 'none' && this._shownLanes.some((lane) => lane.lists);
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
    return this._laneTakesTodo(hit);
  }

  /**
   * Whether a press there is in a list's own lane that takes a to-do now (`_laneTodoLists`): where
   * `add-event` adds a to-do (`_addTodoInLane`).
   *
   * @param hit - Where the press landed
   * @returns Whether it is
   */
  private _laneTakesTodo(hit: Activation.DayHit | null | undefined): boolean {
    return this._laneTodoLists(hit) !== undefined;
  }

  /**
   * The lists of the list's own lane a press there is in, where one of them can take a to-do now
   * and the card is not being edited.
   *
   * @param hit - Where the press landed
   * @returns The lane's lists, or undefined anywhere else
   */
  private _laneTodoLists(
    hit: Activation.DayHit | null | undefined,
  ): ReadonlyArray<string> | undefined {
    if (hit?.lane === undefined || this._isBeingEdited) return undefined;
    const lists = this._shownLanes.find((candidate) => candidate.key === hit.lane)?.lists;
    if (!lists) return undefined;
    const chrome = this._todos?.chrome?.(this._todoHost).lists ?? [];
    const hidden = this._drawnHidden;
    const takes = chrome.some(
      (list) => list.canAdd === true && lists.includes(list.id) && !hidden.has(list.id),
    );
    return takes ? lists : undefined;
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
    if (!this._drawsNarrowMonth || this._isBeingEdited || !path) return undefined;
    return Activation.findMonthPick(path, ev.currentTarget);
  }

  /**
   * The day a press landed on, events walked past, for the card's own `overlay` action, which opens
   * the card full size on that day: read only while `tap_action` or `hold_action` is `overlay`, so
   * a tap on Thursday in a month opens Thursday, an event's line a wide month lays across the week
   * included (`Activation.monthDayAt`). A press on no day opens on the date in view.
   *
   * @param ev - A pointer-down on `ha-card`
   * @param path - The path the press is read from (`_pressPath`)
   * @returns The day's local midnight, or undefined
   */
  private _overlayDayAt(
    ev: PointerEvent,
    path: ReadonlyArray<EventTarget> | undefined,
  ): number | undefined {
    const opens = (action: Types.ActionConfig | null | undefined) =>
      action?.action === Constants.OVERLAY_ACTION;
    if (!path || (!opens(this.config.tap_action) && !opens(this.config.hold_action))) {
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
   * @param ev - A pointer-down on `ha-card`
   * @param path - The path the press is read from (`_pressPath`)
   * @returns Where the press landed, or undefined
   */
  private _addContextAt(
    ev: PointerEvent,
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
    if (!this._dayTapsActive || !path) return undefined;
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
   * follow the finger (`_nudgeSwipe`).
   */
  private _handlePointerMove(ev: PointerEvent) {
    if (ev.pointerId !== this._activePointerId || !this._pointerStart) return;
    if (this._draft) {
      this._moveDraft(ev.clientX, ev.clientY);
      return;
    }
    if (this._move?.started) {
      this._followMove(ev.clientX, ev.clientY);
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
      if (this._move && ev.pointerType === 'mouse') {
        if (this._holdTimer) {
          clearTimeout(this._holdTimer);
          this._holdTimer = null;
        }
        this._pointerMoved = true;
        this._startMove();
        this._followMove(ev.clientX, ev.clientY);
        return;
      }

      // A mouse never swipes or scrolls the card, so where a hold would draw a new event, a
      // drag draws it at once, as Calendar on macOS does. Touch and pen hold first.
      if (this._pointerDraftFrom && ev.pointerType === 'mouse') {
        if (this._holdTimer) {
          clearTimeout(this._holdTimer);
          this._holdTimer = null;
        }
        this._holdTriggered = true;
        this._washDay(undefined);
        this._startDraft();
        this._moveDraft(ev.clientX, ev.clientY);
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
      this._pointerSwipeable ||
      (deltaX !== 0 && this._edgeSwipe?.direction === Math.sign(deltaX))
    ) {
      this._nudgeSwipe(deltaX, deltaY);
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
   * card when it went far enough and mostly sideways (`_swipeEnded`).
   */
  private _handlePointerUp(ev: PointerEvent) {
    this._rippleRelease.lifted(ev);
    if (ev.pointerId !== this._activePointerId) return;
    if (typeof ev.button === 'number' && ev.button !== 0) return;
    this._lifting = ev.pointerType;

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
    const actions = this._cardActions(this._pointerAddContext, origin, this._pointerOverlayDay);
    let ranOffEvents = false;
    // The days scrolled since the drag last placed its day: read it again where it is let go.
    const drew = this._drawingPress;
    const scrolled = this._dragScrollLeft;
    this._dragScrollLeft = null;
    if (scrolled !== null && (this._daysArea()?.scrollLeft ?? scrolled) !== scrolled) {
      if (this._move?.started) this._followMove(ev.clientX, ev.clientY);
      else if (this._draft) this._moveDraft(ev.clientX, ev.clientY);
    }
    // Thrown away, here or by the lines above, it runs nothing else: it was never a tap.
    if (drew && !this._draftStillShown()) return;
    const move = this._move?.started ? this._move : null;
    const moved = move ? this._newShown : null;
    const draft = this._draft;
    const drawn = draft ? this._newShown : null;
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
        this._notify(Writes.invalidDurationMessage(this.safeHass));
      } else if (!GridDraft.sameSpan(moved.times, move.times)) {
        this._releasePressFocus();
        if (move.todo) this._dropTodo(move, moved.times);
        else this._dropMove(move, moved, ev);
      }
    } else if (draft && !draft.moved && this._laneTakesTodo(dayHit)) {
      // A hold let go where it began, in a list's own lane, adds the to-do a tap there adds.
      this._releasePressFocus();
      this._endDraft();
      this._runDayTap(dayHit ?? undefined, origin);
    } else if (draft && drawn) {
      // The new event drawn: the popover opens on it, beside its piece under the pointer, and
      // the block stays while it is open. It adds what a tap there would, a to-do too, due where
      // the length drawn starts: in a list's own lane, on that lane's lists.
      Logger.debug('Adding the event drawn');
      const box = draft.under ? this._draftBoxOn(draft.under) : undefined;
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
          this._laneTodoLists(dayHit),
        ),
      );
      ranOffEvents = true;
    } else if (this._holdTriggered && !liftedForNothing) {
      if (tapTarget && this._eventHoldRuns) {
        this._releasePressFocus();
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
        this._releasePressFocus();
        this._runEventAction(tapTarget.target, 'tap', origin);
      } else if (this._pointerMonthPick) {
        this._selectMonthDay(this._pointerMonthPick.timestamp);
        ranOffEvents = true;
      } else if (this._pointerAmongRows) {
        // Among a day's rows, a tap that missed every row runs nothing.
      } else if (dayHit && this._dayTapsActive) {
        Logger.debug('Executing day tap action');
        this._releasePressFocus();
        this._runDayTap(dayHit, origin);
        ranOffEvents = true;
      } else if (this._hasTapAction) {
        Logger.debug('Executing tap action');
        this._releasePressFocus();
        Actions.handleAction(this, this.config, 'tap', actions, this._shownEntries);
        ranOffEvents = true;
      }
    } else if (this._pointerSwipeable || this._edgeSwipe?.direction) {
      const start = this._pointerStart;
      if (start) {
        const dx = ev.clientX - start.x;
        const edge = this._edgeSwipe?.direction === Math.sign(dx) && dx !== 0;
        if (edge || this._pointerSwipeable) this._swipeEnded(dx, ev.clientY - start.y, edge);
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
      (tapTarget ? tapTarget.element : (this._pointerDayAdd ?? (ranOffEvents ? null : undefined)));
    this._derivedClick =
      owedBy === undefined
        ? null
        : { element: owedBy, deadline: Date.now() + Constants.TIMING.DERIVED_CLICK_WINDOW };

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
   */
  private _releasePressFocus(): void {
    const focused = this.shadowRoot?.activeElement;
    if (focused instanceof HTMLElement) focused.blur();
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
   * lifted an event to move it, which guards that event's click however it ends (`_endMove`).
   */
  private _endGesture(): void {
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
    this._pointerOverlayDay = null;
    this._pointerDayAdd = null;
    this._pointerHandedTo = null;
    this._pointerSwipeable = false;
    this._clearEdgeSwipe();
    this._pointerOnLink = false;
    this._pointerDraftFrom = null;
    this._lifting = null;
    this._endDraft();
    this._endMove();
    this._washDay(undefined);
    this._springBackSwipe();

    if (this._holdIndicator) {
      Feedback.removeHoldIndicator(this._holdIndicator);
      this._holdIndicator = null;
    }
  }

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
   * Whether a press may end as a swipe that pages: a touch or a pen, on a card that can page,
   * away from the screen's edges. A mouse never swipes: it has the
   * arrows, and a drag with it selects text. The edges belong to the host's own swipes
   * (`SWIPE_EDGE_GUARD`).
   *
   * @param ev - The pointer-down
   * @returns Whether the gesture it starts may page
   */
  private _swipeStartsAt(ev: PointerEvent): boolean {
    if (ev.pointerType !== 'touch' && ev.pointerType !== 'pen') return false;
    if (!this._canSwipeDates) return false;

    const guard = Constants.UI.SWIPE_EDGE_GUARD;
    const width = window.innerWidth;
    return ev.clientX >= guard && (!(width > 0) || ev.clientX <= width - guard);
  }

  /**
   * Which way a swipe pages once its finger lifts: far enough sideways
   * (`SWIPE_MIN_DISTANCE`), and mostly sideways (`SWIPE_MIN_SLOPE_RATIO`).
   *
   * A finger moving left turns to the next page, as a page of a book turns, and right to the
   * previous one. Reading right to left, the days run the other way and so does the swipe,
   * as the arrows do: the direction is the card's own, the authority its `:dir(rtl)` rules
   * follow too.
   *
   * @param deltaX - Horizontal travel from pointer-down to pointer-up, positive to the right
   * @param deltaY - Vertical travel, positive downward
   * @returns `1` forward, `-1` back, `0` for a gesture that does not page
   */
  private _swipeDirection(deltaX: number, deltaY: number): -1 | 0 | 1 {
    const across = Math.abs(deltaX);
    if (across < Constants.UI.SWIPE_MIN_DISTANCE) return 0;
    if (across < Constants.UI.SWIPE_MIN_SLOPE_RATIO * Math.abs(deltaY)) return 0;

    return deltaX < 0 !== this._cardRightToLeft ? 1 : -1;
  }

  /**
   * Ends a gesture that moved and could swipe: pages the card through the arrows' own path,
   * when it went far enough and mostly sideways, and remembers the page asked for so its days
   * slide in from the side the finger came from once they are drawn (`_syncSwipeArrival`).
   *
   * @param deltaX - Horizontal travel from pointer-down to pointer-up, positive to the right
   * @param deltaY - Vertical travel, positive downward
   * @param edge - Whether the swipe took over at a horizontal scroll edge
   */
  private _swipeEnded(deltaX: number, deltaY: number, edge: boolean): void {
    const direction = this._swipeDirection(deltaX, deltaY);
    // Asked again rather than trusted from pointer-down: the configuration or the layout may
    // have taken swiping away while the finger was down.
    if (direction === 0 || !(edge ? this._edgeSwipeAvailable : this._swipeAvailable)) return;

    Logger.debug(`Swipe pages ${direction > 0 ? 'forward' : 'back'}`);
    const before = this._pageRequested;
    this._stepPage(direction);
    if (this._pageRequested === before || prefersReducedMotion()) return;
    this._swipeArrival = {
      page: this._pageRequested,
      from: deltaX < 0 ? 1 : -1,
      ...(edge && { edge: true }),
    };
  }

  /**
   * Lets the days follow a swipe's finger while it moves mostly sideways: with resistance and
   * no further than `SWIPE_NUDGE_MAX`, a hint at the page to come rather than a drag of this
   * one. Back where they belong once the finger turns mostly vertical, and never under
   * `prefers-reduced-motion`.
   *
   * The offset is written straight onto the content container's style, which no render binds,
   * and only while a swipe is under way: a transform left standing would make the container a
   * containing block and a stacking context for everything drawn in it.
   *
   * @param deltaX - Horizontal travel from pointer-down, positive to the right
   * @param deltaY - Vertical travel, positive downward
   */
  private _nudgeSwipe(deltaX: number, deltaY: number): void {
    const sideways = Math.abs(deltaX) >= Constants.UI.SWIPE_MIN_SLOPE_RATIO * Math.abs(deltaY);
    let nudge = this._swipeNudge;
    if (!nudge) {
      if (!sideways || prefersReducedMotion()) return;
      const element = this.renderRoot.querySelector<HTMLElement>('.content-container');
      if (!element) return;
      this._bodyArrival = undefined;
      this._swipeMotion?.cancel();
      this._swipeMotion = null;
      nudge = this._swipeNudge = { element, offset: 0 };
    }

    const offset = sideways ? resistedSwipeOffset(deltaX) : 0;
    if (offset === nudge.offset) return;
    nudge.offset = offset;
    if (offset === 0) {
      clearInlineTransform(nudge.element);
    } else {
      nudge.element.style.transform = `translateX(${offset.toFixed(1)}px)`;
    }
  }

  /** Springs the days a swipe moved back to where they belong, as its gesture ends. */
  private _springBackSwipe(): void {
    const nudge = this._swipeNudge;
    if (!nudge) return;
    this._swipeNudge = null;
    clearInlineTransform(nudge.element);
    if (nudge.offset === 0) return;

    const { element, offset } = nudge;
    this._swipeMotion?.cancel();
    this._swipeMotion = null;
    if (typeof element.animate !== 'function' || prefersReducedMotion()) return;
    const motion = element.animate(
      [{ transform: `translateX(${offset.toFixed(1)}px)` }, { transform: 'translateX(0)' }],
      { duration: Constants.TIMING.SWIPE_SPRING_BACK, easing: 'ease-out' },
    );
    motion.finished?.catch(() => undefined);
    this._swipeMotion = motion;
    for (const running of element.getAnimations?.() ?? []) {
      if ((running as Partial<CSSTransition>).transitionProperty === 'opacity') running.cancel();
    }
  }

  /**
   * Starts crammed days at their first day whenever the card draws another page or another
   * layout (backlog item 725): an edge swipe, the arrows, the date picker, home and a switch
   * between two crammed layouts alike, and with or without motion. The days scroll sideways in
   * the events area (`_daysScroll`, backlog item 663), which outlives both, so without this the
   * new page would open as far along as the last was scrolled. A redraw of the same page and
   * layout keeps the user's own scroll, and a search's pick is scrolled into view after this,
   * once its page is drawn (`_syncSearchRing`).
   *
   * A list whose lanes scroll sideways (`_listLanesScroll`) scrolls in the same area, and starts
   * at its first lane on the same terms (backlog item 728): every page it turns to, and a switch
   * to it from another layout, as it opens on a fresh load.
   *
   * Zero is inline start in both directions. The sticky strip and its scroll padding already
   * leave the first day or lane clear there; no child needs to be scrolled into view.
   */
  private _syncDaysScrollStart(): void {
    if (this.isInitialLoad) return;
    const view = this.effectiveView;
    const page = this._pageShown ?? '';
    const last = this._daysScrollDrawn;
    if (last?.view === view && last.page === page) return;
    this._daysScrollDrawn = { view, page };
    if (!this._scrollsSideways) return;
    const area = this.renderRoot.querySelector<HTMLElement>('.content-container');
    if (area && area.scrollLeft !== 0) area.scrollLeft = 0;
  }

  /**
   * Gives the events area a tab stop of its own where it scrolls up and down and holds nothing that
   * takes focus (backlog item 759), as a list or a grid at a height of its own whose events run no
   * action does. Chromium makes such a scroller a stop by itself and WebKit does not, so in Safari
   * a keyboard could neither reach the area nor scroll it. Where anything in it takes focus, Tab
   * reaches that, and the arrows and Page Down scroll the area from there, so it takes no stop.
   *
   * Read after every update, which covers what the area draws and its events gaining or losing a
   * tap, as the card resizes, and, while the area holds nothing to focus, as it or anything it draws
   * changes size without either, as a font arriving late does (`_watchArea`). Only a change redraws,
   * and the stop moves nothing the reading depends on. A stop that holds focus stays until focus
   * leaves it, so a keyboard scrolling the area is never dropped to the page.
   */
  private _syncAreaScrollStop(): void {
    const area = this.isConnected
      ? this.renderRoot.querySelector<HTMLElement>('.content-container')
      : null;
    // The loading and error notices are a line each and never scroll, so a card still loading
    // watches nothing.
    const candidate =
      area !== null && !area.querySelector(':scope > .calendar-card') && !holdsFocusable(area);
    this._watchArea(candidate ? area : null);
    const alone = candidate && area.scrollHeight - area.clientHeight > 1;
    if (alone === this._areaScrollsAlone) return;
    if (!alone && area !== null && this.shadowRoot?.activeElement === area) {
      area.addEventListener('blur', this._onAreaBlur, { once: true });
      return;
    }
    this._areaScrollsAlone = alone;
    this.requestUpdate();
  }

  /** Reads the events area again once focus leaves the stop it kept (`_syncAreaScrollStop`). */
  private readonly _onAreaBlur = (): void => this._syncAreaScrollStop();

  /**
   * Watches the events area and each element it draws directly, while it holds nothing to focus,
   * so a change of size that no update or resize of the card brings is read too. Bound again only
   * when what it draws is replaced; a card whose events take focus watches nothing.
   *
   * @param area - The area to watch, or null to watch nothing
   */
  private _watchArea(area: HTMLElement | null): void {
    const targets = area ? [area, ...area.children] : [];
    const watched = this._areaWatched;
    if (targets.length === watched.length && targets.every((each, at) => each === watched[at])) {
      return;
    }
    this._areaWatch?.disconnect();
    this._areaWatched = [];
    if (targets.length === 0 || typeof ResizeObserver === 'undefined') return;
    this._areaWatch ??= new ResizeObserver(() => this._syncAreaScrollStop());
    for (const target of targets) this._areaWatch.observe(target);
    this._areaWatched = targets;
  }

  /** Stops watching the events area (`_watchArea`). */
  private _stopAreaWatch(): void {
    this._areaWatch?.disconnect();
    this._areaWatch = null;
    this._areaWatched = [];
  }

  /**
   * Slides in the page a swipe or a step asked for once its days are drawn: at once for a page
   * already loaded, after its events arrive for one that is not.
   * A page asked for any other way since, by the arrows, the picker, home or another swipe,
   * takes the arrival with it (`_requestPage`), and so does the card ceasing to swipe.
   *
   * A page already loaded is drawn in the update straight after the finger lifts, before the
   * days have sprung back, and the arrival takes over from the spring-back. That is the turn of
   * a page rather than a jump: the days that followed the finger are gone by then, and the new
   * ones come in from the other side.
   *
   * Through the Web Animations API, so nothing is added to the card's DOM or attributes: the
   * observers that refit the grid when its structure changes see nothing.
   */
  private _syncSwipeArrival(): void {
    const arrival = this._swipeArrival;
    if (!arrival) return;
    // A page the arrows asked for slides in wherever they do, a crammed grid's included.
    if (
      arrival.step
        ? this._isBeingEdited
        : !(arrival.edge ? this._edgeSwipeAvailable : this._swipeAvailable)
    ) {
      this._swipeArrival = null;
      return;
    }
    if (this._pageShown !== arrival.page || this.isInitialLoad) return;

    this._swipeArrival = null;
    const element = this.renderRoot.querySelector<HTMLElement>('.content-container');
    if (!element) return;

    const offset =
      arrival.from *
      (arrival.step ? Constants.UI.STEP_ARRIVAL_OFFSET : Constants.UI.SWIPE_ARRIVAL_OFFSET);
    this._swipeMotion?.cancel();
    this._swipeMotion = arrive(element, offset) ?? null;
  }

  /** Plays the next body (or just the days if the sidebar stays docked) after Lit draws it. */
  private _queueBodyArrival(side?: SwitchSide, dockWas?: boolean): void {
    this._swipeArrival = null;
    this._bodyArrival = { side, dockWas };
  }

  /** Plays before the paint of the new layout, without replaying on its later data updates. */
  private _syncBodyArrival(): boolean {
    const arrival = this._bodyArrival;
    if (!arrival) return false;
    this._bodyArrival = undefined;
    if (this._isBeingEdited) return false;
    const selector =
      arrival.dockWas === this._drawsSidebar
        ? '.content-container'
        : 'ha-card > :is(.todo-view, .todo-dock, .content-container)';
    const pane = this.renderRoot.querySelector<HTMLElement>(selector);
    if (!pane) return false;
    this._swipeArrival = null;
    this._swipeMotion?.cancel();
    this._swipeMotion = arriveFrom(pane, arrival.side) ?? null;
    return true;
  }

  /**
   * Fades in the form a month just took as the sidebar beside it opened or closed
   * (`_reconcileLeft`). The column's slide already moves the calendar, so the new form fades
   * in place, from the first frame that paints it (backlog item 607).
   */
  private _syncFormFade(): void {
    if (!this._formFade) return;
    this._formFade = false;
    const element = this.renderRoot.querySelector<HTMLElement>('.content-container');
    if (!element || this._isBeingEdited) return;
    this._swipeMotion?.cancel();
    this._swipeMotion = arrive(element) ?? null;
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
    if (this._handleEventKeyDown(ev)) return;
    if (this._handleMonthKeyDown(ev)) return;
    if (ev.currentTarget != null && ev.target !== ev.currentTarget) return;

    if (ev.key === 'Enter' || ev.key === ' ') {
      // Match pointer-up: default and explicit `tap_action: none` must not activate, and
      // neither must an `add-event` the card cannot run now.
      if (!this._hasTapAction) {
        return;
      }
      ev.preventDefault();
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
    const day = this._dayTapsActive ? Activation.dayAddOn(node) : undefined;
    return day === undefined ? undefined : { day };
  }

  /**
   * Activates a button of the card's own from the keyboard or assistive technology: an
   * event's own action, or a day's button, which runs `day_tap_action`. Neither has a hold
   * there, so an event runs its tap where it has one, and otherwise its hold.
   *
   * @param target - What the button acts on
   * @param origin - Where the button is, for the cue while the dialog loads
   */
  private _activate(
    target: { event: Activation.EventTapTarget } | { day: number },
    origin: Feedback.PressOrigin | undefined,
    panel = false,
  ): void {
    if ('event' in target) {
      this._runEventAction(target.event, this._eventTapRuns ? 'tap' : 'hold', origin);
    } else {
      Logger.debug('Executing day tap action');
      this._runDayTap(undefined, origin, target.day, panel);
    }
  }

  /**
   * Runs `day_tap_action` on a day: a press on it where it shows no event, its button from the
   * keyboard, or the day panel's title.
   *
   * `add-event` opens a new event there (`_addEventAt`). One of Home Assistant's actions goes to
   * Home Assistant with the day's fields filled in (`fillDayAction`): the day, and in a grid's
   * time area the quarter hour pressed, as `add-event` would start a new event there. Nothing runs
   * while the card is being edited.
   *
   * @param hit - The day the press landed on, if any
   * @param origin - Where the press was, for a new event's popover to open beside
   * @param dayTimestamp - A day to run on with no hit, from a day's button
   * @param panel - Whether it is the Day Panel's +, which opens the add form as the toolbar's
   *   does, in Grid too (spec §10.3)
   */
  private _runDayTap(
    hit: Activation.DayHit | undefined,
    origin?: Feedback.PressOrigin,
    dayTimestamp?: number,
    panel = false,
  ): void {
    const action = this.config.day_tap_action;
    const kind = DayActions.dayActionKind(action);
    if (kind === 'add') {
      if (this._addTodoInLane(hit, origin)) return;
      this._addEventAt(hit, origin, dayTimestamp, panel ? 'last' : 'press');
      return;
    }
    if (kind !== 'forward' || !action || this._isBeingEdited) return;

    // A narrow month runs on the day it lists, wherever nothing names another, as it adds.
    const timestamp =
      hit?.timestamp ??
      dayTimestamp ??
      (this._drawsNarrowMonth ? this._monthSelectedDay().getTime() : undefined);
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
      this._activate(target, this._keyOrigin(target, ev.target));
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

    const cell = this.effectiveView === 'month' ? Activation.monthCellOn(ev.target) : undefined;
    if (cell !== undefined) {
      if (armed === null || armed !== ev.target) return;
      ev.preventDefault();
      ev.stopPropagation();
      this._activateMonthCell(cell, ev.target as HTMLElement);
      return;
    }

    const target = this._keyTargetOn(ev.target);
    if (!target || armed === null || armed !== ev.target) return;

    ev.preventDefault();
    ev.stopPropagation();
    this._activate(target, this._keyOrigin(target, ev.target));
  }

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
      this._derivedClick = null;
      if (element) ev.stopPropagation();
      return;
    }

    if (!element) return;
    ev.stopPropagation();
    if (eventHit) {
      this._activate({ event: eventHit.target }, this._detailsOrigin(eventHit.element));
    } else if (dayHit) {
      this._activate({ day: dayHit.timestamp }, originOf(dayHit.element));
    } else if (pickHit) {
      this._selectMonthDay(pickHit.timestamp);
    } else if (cellHit) {
      this._activateMonthCell(cellHit.timestamp, cellHit.element);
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
    if (this.effectiveView !== 'month' || this._monthNarrow || this._isBeingEdited) return;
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
    const wasBlocked = this._futureConfig !== undefined;
    // The card reads every shape up to the profile shape (`config_version: 7`, backlog item 821).
    if (Migrate.shapeOf(config as Readonly<Record<string, unknown>>) === 'future') {
      if (!wasBlocked && this.isConnected) this._stopCard();
      this._futureConfig = { language: config.language };
      this._endFirstPaintWait('todos');
      this._askLanguage();
      this.requestUpdate();
      return;
    }
    this._futureConfig = undefined;
    this._bodyArrival = undefined;
    this._swipeMotion?.cancel();
    this._swipeMotion = null;
    if (this._previewChoice !== undefined) this._setPreviewChoice(undefined);
    const previousConfig = this.config;
    const previousInstanceId = this._instanceId;

    for (const message of Config.findDeprecatedKeys(config)) {
      Logger.deprecation(message);
    }
    // Every shape is read as profiles (backlog item 821): an older card is migrated in memory, and
    // from here on `config` is the profile shape, with its calendars and lists flattened into the
    // `entities` and `todo_lists` every reader takes.
    const written = config;
    this._writtenConfig = written;
    this._sourcelessRead = false;
    const read = Config.readProfileConfig(config as Readonly<Record<string, unknown>>);
    config = read.config as Partial<Types.Config>;
    this._migration = read.migration;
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
    // The full-size card of a card with lists reads its own `view` as one of the layouts, else
    // Grid, before the rule below: the opener's body decides whether it starts on To-dos
    // (spec §8.6). One without lists reads it as it always has.
    if (this.overlayFrame?.todos && !ViewConfig.VIEWS.includes(mergedConfig.view)) {
      Logger.warn(
        `Ignoring "overlay.view: ${JSON.stringify(mergedConfig.view)}": the full-size card opens ` +
          'on a layout, and on To-dos where the card it opens from shows them. Opening "grid".',
      );
      mergedConfig.view = 'grid';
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
    // Reported here, on the value as written, because normalizing is what replaces it.
    Config.validateFoldedLengths(this.config);
    Config.validateWeekMarkColors(this.config);
    Config.normalizeLengthOptions(this.config);
    ViewConfig.validateView(this.config);
    ViewConfig.validateColumnOverrides(this.config);
    // Reported once per configuration, rather than by every render that leaves them out.
    for (const entry of Config.undrawableToolbarButtons(this.config)) {
      Logger.warn(
        `Toolbar button left out, as it cannot be drawn as written: ${JSON.stringify(entry)}. ` +
          'Each needs an icon; a name and an entity are text, and a tap_action is an action.',
      );
    }
    for (const member of Config.unknownSwitcherViews(this.config)) {
      // A card with lists offers To-dos for it; on one without, it names no layout, as before.
      if (member === 'todos' && todos.kind !== 'none') continue;
      Logger.warn(
        'Layout left out of toolbar.view_switcher_layouts, as it names none: ' +
          `${JSON.stringify(member)}. Expected ${ViewConfig.VIEWS.map((view) => `"${view}"`).join(', ')}.`,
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

    // Column fitting is hysteretic: it holds the current answer inside a band so
    // the layout does not oscillate. Discarding that state on every setConfig()
    // re-fit the card from scratch, so an edit unrelated to layout could drop a
    // measured column card back to the list view at an unchanged width and leave
    // it there until the next resize. Only seed from a fit that a real
    // measurement produced — the optimistic pre-measurement answer must not.
    const replaced = this._syncDeviceChoice(written);
    // Any other configuration starts at home, as a reload does. The days on screen stay until
    // home's events are committed, so nothing is drawn under the wrong dates meanwhile.
    const leftPage = replaced && this._pageRequested !== null;
    if (leftPage) this._requestPage(null);
    if (replaced) {
      // Nor is a day carried or selected at home kept: it would carry on from a configuration
      // it was never chosen under.
      this._carriedDay = null;
      this._headingSelection = null;
      this._monthSelection = null;
      this._monthFocusDay = null;
    }
    const seededFit = ViewConfig.resolveColumnFit(
      this.requestedView,
      this._fitConfig,
      this._measuredWidthPx,
      this._measuredWidthPx === null
        ? null
        : { view: this._effectiveView, columns: this._columnCount },
    );

    this._effectiveView = seededFit.view;
    this._columnCount = seededFit.columns;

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
      this._loadPage();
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
    // A page's query names its own first day, so only home's moves with the form.
    if (!moved) return this._pageRequested === null ? 'reload' : 'none';
    if (this._pageRequested !== null) this._requestPage(null);
    this._carriedDay = null;
    this._headingSelection = null;
    this._monthSelection = null;
    this._monthFocusDay = null;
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
  private _syncSidebarWidthChoice(fingerprint: string): boolean {
    if (this._isBeingEdited || this.overlayFrame) return false;
    const widthKey =
      this._todoSetup.kind === 'none'
        ? undefined
        : JSON.stringify([this.ownerDocument.location?.pathname, fingerprint]);
    if (widthKey === this._sidebarWidthKey) return false;
    this._sidebarResize?.cancel();
    this._flushSidebarWidth();
    this._sidebarWidthKey = widthKey;
    this._storedSidebarWidth =
      widthKey === undefined ? undefined : TodoChoice.readSidebarWidth(widthKey);
    return true;
  }

  /** The configuration as Home Assistant last passed it, which `_syncDeviceChoice` reads. */
  private _writtenConfig: unknown;

  /** Whether the chips of the profiles that hold nothing were read for this configuration. */
  private _sourcelessRead = false;

  /**
   * Reads this device's choices again once the first `hass` says the card has profiles that hold
   * nothing, whose chips are drawn only where a list takes assignees, which only `hass` can say
   * (`_sourcelessPeople`): read in `setConfig`, before it, their stored state and their
   * `hidden_by_default` were left out, and the next press would have stored the set without them.
   */
  private _readSourcelessChoices(): void {
    if (this._sourcelessRead || !this.hass || this._configFingerprint === null) return;
    this._sourcelessRead = true;
    if (this._sourcelessPeople().length === 0) return;
    this._configFingerprint = null;
    this._syncDeviceChoice(this._writtenConfig);
  }

  /**
   * An older card's device choices, carried to its profile shape once it is connected and not
   * being edited (`_carryPendingChoice`).
   */
  private _pendingImport: { rawConfig: unknown; migration: Migrate.Migration } | null = null;

  /**
   * Carries an older card's device choices to its profile shape, once it is connected and not being
   * edited, and reads them again from there.
   *
   * @returns Whether it carried them
   */
  private _carryPendingChoice(): boolean {
    const pending = this._pendingImport;
    if (pending === null || !this.isConnected || this._isBeingEdited) return false;
    // Connected and not edited, the sync carries them itself; a layout it brings is fitted at the
    // width already measured.
    this._configFingerprint = null;
    this._syncDeviceChoice(pending.rawConfig);
    if (this._cardWidthPx !== null) this._handleWidthMeasured(this._cardWidthPx);
    this.requestUpdate();
    return true;
  }

  /**
   * Adopts what this device remembers for a newly set configuration: the view its switcher
   * picked, and the calendars its legend hides.
   *
   * Each half is read for itself, the view only while the switcher is on and the hidden
   * calendars only while the legend is, so a card with a legend and no switcher remembers
   * too. A different fingerprint is a different configuration, which is what resets every
   * device to `view`, and to the calendars it starts hidden, after an edit. Nothing is deleted here:
   * Home Assistant builds a fresh card for a changed configuration rather than handing it to
   * the old one, so a card almost never learns which configuration it replaced. The cost is
   * narrow and stated in the docs: a configuration changed back to exactly what it was finds
   * the choice made for it again.
   *
   * @param rawConfig - Configuration exactly as Home Assistant passed it
   * @returns True when the configuration is a different one from the last
   */
  private _syncDeviceChoice(rawConfig: unknown): boolean {
    // Keyed by the profile shape, so a card keeps its device's choices across the save that
    // writes that shape; an older card's first load carries them over once (backlog item 821).
    const migration = this._migration;
    const fingerprint = ViewChoice.configFingerprint(migration?.config ?? rawConfig);
    if (this.overlayFrame) return this._adoptOverlayChoice(fingerprint, this.overlayFrame);
    // Only a card that reads the device's choices carries them, so one that reads none still
    // touches no storage.
    const reads = this._wantsViewSwitcher || this._wantsLegend || this._todoSetup.kind !== 'none';
    this._pendingImport = null;
    if (migration && migration.config !== rawConfig && reads) {
      // Home Assistant says a card is the editor's preview only after it is configured, and a
      // preview, configured anew on every keystroke, must never move them: carried once it is
      // connected and known not to be one (`_startCard`).
      if (!this.isConnected || this._isBeingEdited) this._pendingImport = { rawConfig, migration };
      else
        this._importDeviceChoice(ViewChoice.configFingerprint(rawConfig), fingerprint, migration);
    }
    this._syncSidebarWidthChoice(fingerprint);
    if (fingerprint === this._configFingerprint) return false;

    this._configFingerprint = fingerprint;
    const remembered = this._wantsViewSwitcher ? ViewChoice.readViewChoice(fingerprint) : undefined;
    this._viewChoice =
      remembered !== undefined &&
      remembered !== this.config.view &&
      this._switcherViews.includes(remembered)
        ? remembered
        : null;

    // What this device chose for the card's to-dos: its body and its sidebar.
    const todo = this._todoChoice(fingerprint);
    const setup = this._todoSetup;
    this._todosShown =
      setup.kind === 'todo-only' ||
      (todo.surface ?? (setup.startsOnTodos ? 'todos' : 'calendar')) === 'todos';
    // A mixed card starting on To-dos has nothing measured yet: the cold start's height.
    this._todoHold = null;
    this._todoCold = this._todosShown && setup.kind === 'mixed';
    this._storedSidebar = todo.sidebarOpen;
    this._heldSidebarMode = this._heldSidebarList = undefined;
    this._sidebarDecided = false;
    this._listsMatchStorage = true;

    // A device that chose nothing for this configuration, or whose storage cannot be read, starts
    // with the calendars the configuration starts hidden.
    const start = this._startHiddenCalendars();
    const stored = this._wantsLegend
      ? ViewChoice.readStoredHiddenCalendars(fingerprint, ViewChoice.deviceStorage(), start)
      : undefined;
    const hidden = this._keptHidden([
      ...(stored ?? start),
      ...(todo.hiddenLists ?? this._startHiddenLists()),
    ]);
    this._hiddenCalendars = hidden.length > 0 ? new Set(hidden) : NO_HIDDEN_CALENDARS;
    this._hiddenMatchesStorage = stored !== undefined;
    // What Only shows on this device, read beside the chips' choices (backlog item 823).
    this._only = this._wantsOnly ? (ViewChoice.readOnlyChoice(fingerprint) ?? null) : null;
    this._onlyStatus = '';
    this._legendFold = null;
    this._legendStrip = null;
    return true;
  }

  /**
   * Carries this device's choices for a card written in an older shape over to its profile shape,
   * once: the layout, the hidden chips mapped to the profiles that hold them now, Only where its
   * chip did not split, the to-do choices and the sidebar's width (`ViewChoice.importChoice`,
   * `TodoChoice.importTodoChoice`). Nothing where the profile shape already has a choice.
   *
   * @param from - The fingerprint of the configuration as written
   * @param to - The fingerprint of its profile shape
   * @param migration - What reading it as profiles did
   */
  private _importDeviceChoice(from: string, to: string, migration: Migrate.Migration): void {
    const successors = migration.receipt.successors;
    if (this._wantsViewSwitcher || this._wantsLegend) {
      // What it moved is read again, even under a fingerprint the card already reads.
      if (ViewChoice.importChoice(from, to, successors)) this._configFingerprint = null;
    }
    if (this._todoSetup.kind === 'none') return;
    this._sidebarWidthKey = IMPORTED_WIDTH;
    const path = this.ownerDocument.location?.pathname;
    TodoChoice.importTodoChoice(
      { fingerprint: from, widthKey: JSON.stringify([path, from]) },
      { fingerprint: to, widthKey: JSON.stringify([path, to]) },
      successors,
    );
  }

  /**
   * What the overlay's card takes for the device's choice: nothing it remembers, so it opens in
   * the layout its configuration names every time, and the calendars the card that opened it
   * hides. Nothing is read from the device's storage or written to it: `_configFingerprint`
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
    this._viewChoice = null;
    // The opener's body, where the overlay offers it, else the calendar (spec §8.6), and its
    // sidebar; shown, never stored.
    this._todosShown = frame.todos?.surface === 'todos' && frame.todos.setup.reachable;
    this._storedSidebar = frame.todos?.sidebarOpen;
    this._storedSidebarWidth = frame.todos?.sidebarWidth;
    this._heldSidebarMode = this._heldSidebarList = undefined;
    const hidden = this._keptHidden(frame.hidden);
    this._hiddenCalendars = hidden.length > 0 ? new Set(hidden) : NO_HIDDEN_CALENDARS;
    // The opener's Only, shown and never stored (backlog item 823).
    this._only = frame.only ?? null;
    this._onlyStatus = '';
    this._hiddenMatchesStorage = false;
    this._legendFold = null;
    this._legendStrip = null;
    return true;
  }

  /**
   * Opens the card on a day, as a layout switch carries one to the next layout (`_openOnDate`): a
   * month on the weeks of the month holding it, the day selected, any other layout on the page
   * starting that day; its own home for null. For the overlay's card, before it is attached, so
   * the first load it makes is that page's.
   *
   * @param day - The day, at local midnight, or null
   * @param headingDay - A heading pick to keep, independently of the page's starting day
   */
  public openOn(day: Date | null, headingDay?: Date): void {
    this._openOnDate(day);
    if (headingDay !== undefined) this._keepHeadingDay(headingDay);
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
    this._syncMonthForm(widthPx);
    this._handleWidthMeasured(widthPx);
  }

  /**
   * What the overlay's card takes of this card's to-dos (`OverlayFrame.todos`): its setup and its
   * device's state, so the full-size card opens as this one shows, and can neither add lists nor
   * widen the lock.
   *
   * @returns The opener's to-do state
   */
  private _overlayTodos(): TodoConfig.OverlayTodos {
    const lists = new Set(this._todoSetup.lists);
    // The overlay offers To-dos as an `overlay.toolbar.view_switcher_layouts` the author wrote
    // says, else where this card does, or where `todos.view_in` keeps it for the full-size card; its
    // own `view` never starts it there (spec §8.6).
    const overlay = this._rawConfig.overlay;
    const written =
      Helpers.isConfigBlock(overlay) && Helpers.isConfigBlock(overlay.toolbar)
        ? overlay.toolbar.view_switcher_layouts
        : undefined;
    const authored = Array.isArray(written) ? (written as unknown[]) : undefined;
    return {
      setup: {
        ...this._todoSetup,
        startsOnTodos: false,
        rawSwitcher: authored,
        // A card with no calendars is its to-dos, whatever the switcher it writes leaves out.
        reachable:
          this._todoSetup.kind === 'todo-only' ||
          (authored
            ? authored.includes('todos')
            : TodoConfig.fullSizeReachable(this.config, this._todoSetup)),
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
      hiddenLists: [...this._activeChipChoices].filter((id) => lists.has(id)),
      ...this._todos?.overlayState?.(this._todoHost),
    };
  }

  /**
   * Opens the card full size in the overlay (`rendering/overlay.ts`): its configuration with its
   * `overlay:` block on top (`OverlayConfig.overlayConfig`), on the day pressed where a press on a
   * day opened it and otherwise on the date in view, the calendars its legend hides hidden there
   * too. It grows out of the press, as a popover does, or out of
   * the card's middle without one, and starts focus where a press leaves no ring
   * (`OverlayParams.pointer`). A finger or a pen whose lifting opens it lifts onto it: a finger's
   * `touchend` is refused (`_refuseLiftingTouch`), and the overlay swallows what either may still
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
    const config = OverlayConfig.overlayConfig(this._rawConfig);
    const page = this._pageRequested;
    const hasHeadingPick = dayTimestamp === undefined && this._headingSelection !== null;
    const sameLayout =
      hasHeadingPick && OverlayConfig.overlayView(this.config) === this.effectiveView;
    const keepPick = sameLayout ? this.effectiveView === 'month' : this._canCarryHeadingDay();
    const headingDay = hasHeadingPick && keepPick ? this._headingDayOnPage(page, new Date()) : null;
    const openerDay = () =>
      sameLayout
        ? page === null
          ? null
          : Paging.pageStart(page)
        : (headingDay ?? this._dateInView());
    const todos = this._todoSetup.kind === 'none' ? undefined : this._overlayTodos();
    if (todos && !todos.lists) {
      // A cold overlay resolves the opener's lists and settings until the frame can carry them:
      // its profiles hold the lists, and its `todos:` block the settings.
      if ('todos' in this._rawConfig) config.todos = this._rawConfig.todos;
      else delete config.todos;
    }
    const params: Overlay.OverlayParams = {
      cardTag: this.localName,
      config,
      day: dayTimestamp === undefined ? openerDay() : Dates.startOfDay(new Date(dayTimestamp)),
      ...(headingDay && { headingDay }),
      hidden: [...this._activeChipChoices],
      ...(this._onlyActive !== null && { only: this._onlyActive }),
      ...(todos && { todos }),
      ...(this._drawsSidebar && { dockWidth: this.getBoundingClientRect().width }),
      ...(OverlayConfig.overlaySize(this._rawConfig) === 'screen' && { screen: true }),
      label: this.effectiveTitle?.trim() || this._untitledName(config),
      from: origin ?? originOf(this),
      pointer: origin?.pointerType !== undefined,
      lifted: this._lifting === 'touch' || this._lifting === 'pen',
    };
    this._refuseLiftingTouch();
    this._showDialog(Overlay.OVERLAY_TAG, params);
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
    const conditioned = [this._rawConfig, config].some((raw) => {
      const read = Config.readProfileConfig(raw);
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
   * Every mode loads the page the date navigation asks for (`_pageRequested`): home from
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
        this._pageShown = this._pageRequested;
        this._loadedWindowShown = null;
        this._setFailures([]);
        this.isInitialLoad = false;
      }
      return;
    }

    const isAppearLoad = load === 'navigate';
    this._appearLoadPending = false;

    const page = this._pageRequested;
    const config = this._loadConfigForPage(page);
    const instanceId = this._instanceIdForPage(page);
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
    const savedBlock = this._newShown;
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
          cold
            ? (partial) =>
                this._schedulePartialCommit(partial, instanceId, page, config, generation)
            : undefined,
          cold ? (pending) => this._waitFor(pending, generation) : undefined,
        );
      } finally {
        this._cancelPartialCommit(generation);
        this._endWaiting(generation);
      }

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
      const shown = this._newShown;
      if (
        shown?.writeGeneration !== undefined &&
        result.writeGeneration !== undefined &&
        result.writeGeneration >= shown.writeGeneration &&
        shown.calendarId &&
        result.answeredCalendars?.includes(shown.calendarId)
      ) {
        this._newArrived(shown);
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
   *   (`_loadedWindowShown`)
   */
  private _commitEvents(
    result: Types.EventFetchResult,
    instanceId: string,
    page: string | null,
    loaded: Types.Config,
  ): void {
    const failedEntities = result.failedEntities ?? [];

    this.events = [...(result.events ?? [])];
    this._eventsInstanceId = instanceId;
    this._pageShown = page;
    this._recordLoadedWindow(loaded);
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
   */
  private _recordLoadedWindow(loaded: Types.Config): void {
    const previous = this._loadedWindowShown;
    const spansMonth = ViewConfig.reachesMonth(loaded);
    if (
      previous !== null &&
      previous.startDate === loaded.start_date &&
      previous.days === loaded.days_to_show &&
      previous.spansMonth === spansMonth
    ) {
      return;
    }
    this._loadedWindowShown = {
      startDate: loaded.start_date,
      days: loaded.days_to_show,
      spansMonth,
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
   *   (`_loadedWindowShown`)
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
    this._partialCommit = { partial, instanceId, page, loaded, generation };
    if (this._partialTimer !== null) return;

    this._partialTimer = window.setTimeout(() => {
      this._partialTimer = null;
      const pending = this._partialCommit;
      this._partialCommit = null;
      if (!pending || pending.generation !== this._eventRequestGeneration || !this.isConnected) {
        return;
      }
      if (!this._partialDrawsAnEvent(pending.partial.events, pending.page)) return;
      this.events = [...pending.partial.events];
      this._drawnRaw = pending.partial.raw ?? [];
      this._drawnLoadedAt = pending.partial.lastSuccess ?? {};
      this._eventsInstanceId = pending.instanceId;
      this._pageShown = pending.page;
      // A wider load from the same first day keeps the days drawn until every calendar has
      // answered, since one still out may have events on the days it adds. A load starting
      // elsewhere, the next month above all, is measured against its own window: against the
      // one before, it would draw only the days the two share.
      const shown = this._loadedWindowShown;
      if (
        shown === null ||
        shown.startDate !== pending.loaded.start_date ||
        shown.spansMonth !== ViewConfig.reachesMonth(pending.loaded)
      ) {
        this._recordLoadedWindow(pending.loaded);
      }
      this._eventsFetchedAt = pending.partial.fetchedAt;
      this._setFailures([]);
      this.isInitialLoad = false;
    }, 0);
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
    let days = this._daysOnScreen(this.groupedEvents, this._pageShown);
    if (page !== this._pageShown) {
      const span = this._daysSpan(page);
      days = days.filter((day) => day.timestamp >= span.from && day.timestamp < span.until);
    }
    return Render.drawsEvent(this.effectiveView, days, this.effectiveConfig);
  }

  /**
   * The days a page draws now, from its first to midnight after its last (`_pageRange`).
   *
   * @param page First day of the page, or null for home
   * @returns Epoch milliseconds
   */
  private _daysSpan(page: string | null): { from: number; until: number } {
    const range = this._pageRange(page);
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
    // A layout that pages through weeks draws its page's days, which can be fewer than those
    // loaded for it, and never a day between two windows. A page a change of first weekday left
    // between windows, or across two, draws nothing of the old windows while its replacement
    // loads: none of its days, where it starts between two.
    if (this._pagesByWeek) {
      const window = this._weekWindow();
      const range = this._pageRange(page);
      if (!Paging.inWeekWindow(range.start, window)) return [];
      const from = range.start.getTime();
      const until = Dates.addDays(range.start, range.days).getTime();
      return days.filter(
        (day) =>
          day.timestamp >= from &&
          day.timestamp < until &&
          Paging.inWeekWindow(new Date(day.timestamp), window),
      );
    }
    if (this.effectiveView === 'list') return days;

    const count = this._shownColumnCount;
    if (this._wantsNavigation && count > 0 && count < this._viewDays) {
      const range = this._pageRange(page);
      const from = range.start.getTime();
      const until = Dates.addDays(range.start, range.days).getTime();
      return days.filter((day) => day.timestamp >= from && day.timestamp < until);
    }
    if (count <= 0 || count >= days.length) {
      return days;
    }
    const start = ViewConfig.visibleDayWindowStart(days, count, new Date());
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
    const config = this._drawnConfig(page, this.effectiveView);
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
    const sameQuery = this._eventsInstanceId === this._instanceIdForPage(this._pageRequested);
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
    if (this.hasCompactModeLimits()) {
      this.isExpanded = !this.isExpanded;
    }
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
    if (this._futureConfig) {
      return html`
        <ha-card
          >${Render.renderCardContent('futureConfig', this.effectiveLanguage, this.hass)}</ha-card
        >
      `;
    }
    const customStyles = this.getCustomStyles();

    const handlers = {
      keyDown: (ev: KeyboardEvent) => this._handleKeyDown(ev),
      keyUp: (ev: KeyboardEvent) => this._handleKeyUp(ev),
      click: (ev: MouseEvent) => this._handleClick(ev),
      pointerDown: (ev: PointerEvent) => this._handlePointerDown(ev),
      pointerMove: (ev: PointerEvent) => this._handlePointerMove(ev),
      pointerUp: (ev: PointerEvent) => this._handlePointerUp(ev),
      pointerCancel: (ev: PointerEvent) => this._handlePointerCancel(ev),
      pointerLeave: (ev: PointerEvent) => this._handlePointerLeave(ev),
      lostPointerCapture: (ev: PointerEvent) => this._handleLostPointerCapture(ev),
      touchMove:
        this._drawsNewEvents || this._movesEvents || this._movesTodos || this._edgeSwipeAvailable
          ? this._touchMove
          : undefined,
      touchEnd: this._handleTouchEnd,
      nativeDrag: this._movesEvents || this._movesTodos ? this._refuseNativeDrag : undefined,
    };

    let content: TemplateResult;
    // Whether the content holds at least one control of its own: an event that is a target, a
    // day's add button, or a link in an event's row. Not while loading, and not for an error
    // or, for events, for days holding nothing but empty-day placeholders.
    let drawsEventTarget = false;
    const dayAdd = this._dayAddButtons;

    const shownDays = (days: Types.EventsByDay[]): Types.EventsByDay[] =>
      this._daysOnScreen(days, this._pageShown);
    // The days drawn, to-dos composed in, where deciding whether to draw them asked for them first:
    // composed once, as `todos.js` counts each composition as a draw (`_drawsDaysBesideFailures`).
    let onScreen: Types.EventsByDay[] | undefined;
    let groupedOnce: Types.EventsByDay[] | undefined;
    const grouped = () => (groupedOnce ??= this.groupedEvents);
    const noCalendarAnswered = this._shownFailures.length > 0 && !this._shownCalendarAnswered();
    const unknownEmptyDays = noCalendarAnswered && this._todoAxis;
    // A narrow month's selected day and every day's list, decided once the events are in.
    let monthNarrow: MonthRender.MonthNarrow | undefined;
    this._monthListDrawn = null;
    // Built once per render, the first time either the list or the header asks for it.
    let headerToolbar: Toolbar.HeaderToolbar | undefined;
    const toolbarNow = () => (headerToolbar ??= this._headerToolbar());

    const renderDays = (days: Types.EventsByDay[]): TemplateResult => {
      if (this.effectiveView === 'grid') {
        return Render.renderGridGroupedEvents(
          days,
          this.effectiveConfig,
          this.effectiveLanguage,
          this.weatherForecasts,
          this.safeHass,
          undefined,
          this._cascadeThresholds,
          this._overflowStripPct,
          this._eventsActivatable,
          dayAdd,
          this._bandOpenForNew,
          CardSize.fillsCard(this.config, 'grid', this._holdsSectionsSlot),
          this._laneHeads(this._shownLanes),
          (day, button) => this._openDayPanel(day, button, false, true),
          this._daysScrollPx,
        );
      }

      if (this.effectiveView === 'month') {
        const rowsStart = this._monthRowsStart(this._pageShown);
        return Render.renderMonthGroupedEvents(
          days,
          rowsStart,
          this.effectiveConfig,
          this.effectiveLanguage,
          this._monthCapacity,
          this.safeHass,
          this._eventsActivatable,
          {
            more: (day, button) => this._openDayPanel(day, button),
            narrow: monthNarrow,
            focusDay: this._monthTabStop(rowsStart),
            selectedDay: this._headingDayOnPage(this._pageShown, new Date()),
            scaleLines: this._monthScaleLines,
            unknownEmptyDays,
          },
        );
      }

      return this.effectiveView === 'column'
        ? Render.renderColumnGroupedEvents(
            days,
            this.effectiveConfig,
            this.effectiveLanguage,
            this.weatherForecasts,
            this.safeHass,
            this._eventsActivatable,
            dayAdd,
            this._laneHeads(this._shownLanes),
            this._daysScrollPx,
          )
        : Render.renderGroupedEvents(
            days,
            this.effectiveConfig,
            this.effectiveLanguage,
            this.weatherForecasts,
            this.safeHass,
            this._eventsActivatable,
            dayAdd,
            this._headingMonth(toolbarNow()),
            this._listLanes(),
          );
    };

    if (this._todoSetup.kind === 'todo-only') {
      // A to-do-only card's body is the To-dos view alone, its own loading states included, ahead
      // of the calendar's loading line and its error for a card without calendars (spec §8.5).
      content = html``;
    } else if (this.isInitialLoad) {
      content = Render.renderCardContent('loading', this.effectiveLanguage, this.hass);
    } else if (this.safeHass && !this.config.entities.length && this._todoSetup.kind === 'none') {
      // A card with no calendar and no list yet says what to do, not that something failed.
      content = Render.renderCardContent('setup', this.effectiveLanguage, this.hass);
    } else if (!this.safeHass || !this.config.entities.length) {
      content = Render.renderCardContent('error', this.effectiveLanguage, this.hass);
    } else if (
      noCalendarAnswered &&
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
      const ringTarget = ring && this._pageShown === ring.page ? ring.target : null;
      // To-dos join the days before the width sheds any, so it sheds them alike (spec §4.1).
      const composed = onScreen ?? shownDays(this._composeTodoDays(grouped()));
      const ringed = Search.ringIn(composed, ringTarget);
      this._searchRingDrawn = ringed.found;
      this._searchRingBehindMore = null;
      this._searchRingPending = false;
      const days = ringed.days;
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
        gridColumn < 0 ? null : { column: gridColumn, day: new Date(days[gridColumn].timestamp) };
      // A timed event only a "+N" strip stands for is no event on screen, so there is no ring to wait
      // for. An all-day event is the band's to judge: its "+N more" hands the ring to the day's panel
      // (`_gridRingMore`).
      if (this.effectiveView === 'grid' && ringed.found) {
        this._searchRingDrawn = GridRender.gridDrawsRing(
          days,
          this.effectiveConfig,
          this._cascadeThresholds,
          this._overflowStripPct,
          LaneRender.laneHeads(
            this._shownLanes,
            this.effectiveConfig,
            this.safeHass,
            undefined,
            this.effectiveLanguage,
          ),
        );
      }
      const month = this.effectiveView === 'month';
      const rowsStart = month ? this._monthRowsStart(this._pageShown) : undefined;
      const narrowView = rowsStart && this._monthNarrowView(rowsStart, ringTarget);
      monthNarrow = narrowView ? narrowView.narrow : undefined;
      this._monthListDrawn = narrowView ? narrowView.list : null;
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
          this._monthCapacity,
          MonthRender.monthLinesOf(this.effectiveConfig, this._monthScaleLines),
          ViewConfig.monthWeekRows(this.config),
          MonthRender.monthLinesAt(this._monthScaleLines),
        );
        if (!this._searchRingDrawn) this._searchRingBehindMore = Paging.pageStart(ring.day);
      }
      content = renderDays(days);
      // A month's day cells are controls of their own, the grid's cells, in either form.
      drawsEventTarget =
        month ||
        (dayAdd !== undefined && days.length > 0) ||
        (this._eventsActivatable &&
          Render.drawsEvent(this.effectiveView, days, this.effectiveConfig)) ||
        Render.drawsMore(this.effectiveView, days, this.effectiveConfig) ||
        Render.drawsLink(this.effectiveView, days, this.effectiveConfig);
    }

    const toolbar = toolbarNow();
    const drawnToolbar = this._showsTodos ? this._todosBodyToolbar(toolbar) : toolbar;
    this._startMenuHeld = Toolbar.menuControls(drawnToolbar);

    return Render.renderMainCardStructure(
      customStyles,
      this.effectiveTitle,
      content,
      handlers,
      this.isLoading,
      this.isTitlePending,
      this.effectiveView,
      this._hasTapAction,
      this._hasHoldAction,
      this._renderFetchErrorNotice(),
      drawnToolbar,
      this._hostsControls(toolbar, drawsEventTarget),
      this._pageRequested !== this._pageShown && !this.isInitialLoad,
      this._refreshPhase,
      this._swipeAvailable,
      this._tapControl(),
      this._weatherStale(Date.now()),
      this._listLanesScroll,
      this._todoStructure(),
      this._daysScroll,
      this._areaScrollsAlone,
      this.effectiveTitle ||
        Localize.getTranslations(this.effectiveLanguage)[
          Toolbar.VIEW_LABEL_KEYS[this.effectiveView]
        ],
      unknownEmptyDays,
    );
  }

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
   * Which of the card's two tap targets has focus: the card itself, or the control that stands
   * in for it while the card hosts controls of its own.
   *
   * @returns The target with focus, or null for focus anywhere else
   */
  private _focusedTapTarget(): 'card' | 'control' | null {
    const active = this._focusedInCard();
    if (!active) return null;
    if (active.matches('ha-card')) return 'card';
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
    const card = this.shadowRoot?.querySelector<HTMLElement>('ha-card');
    const control = card?.querySelector<HTMLElement>(':scope > .card-tap-control');
    const target = control ?? (card?.hasAttribute('tabindex') ? card : null);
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
   * The controls this render draws in the header toolbar, and whether the switcher shows words.
   *
   * @returns The toolbar; with no control in it, no toolbar is drawn
   */
  private _headerToolbar(): Toolbar.HeaderToolbar {
    // A to-do-only card has no calendar body: no month, dates or filter (spec §8.5). Its search
    // finds its to-dos (backlog item 530).
    const todoOnly = this._todoSetup.kind === 'todo-only';
    // A card with people or shared spaces draws its filter even with lists alone: its button, as
    // the To-dos body does (backlog items 708, 823). A card of plain lists draws none.
    const legend = this._plainListsCard ? undefined : this._legend();
    const controls: ToolbarControls = {
      heading: todoOnly ? undefined : this._monthHeading(legend !== undefined && !legend.folded),
      navigation: todoOnly ? undefined : this._dateNavigation(),
      legend,
      viewSwitcher:
        this._viewSwitcher() ??
        (Config.resolveToolbar(this.config).show ? this._minimalSwitcher() : undefined),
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
      ToolbarFold.switcherLabelWidth(
        views.filter((view): view is Types.EffectiveView => view !== 'todos'),
        views.includes('todos'),
      ) +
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
      controls.viewSwitcher ? 'views' : '',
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
   * while it takes a tab stop of its own (`_syncAreaScrollStop`). Answered from what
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
      toolbar.viewSwitcher !== undefined ||
      toolbar.reset !== undefined ||
      toolbar.refresh !== undefined ||
      toolbar.search !== undefined ||
      toolbar.addEvent !== undefined ||
      toolbar.customButtons !== undefined ||
      toolbar.overlay !== undefined ||
      toolbar.close !== undefined ||
      drawsEventTarget ||
      // The events area's own tab stop, where days or lanes scroll sideways or it scrolls with
      // nothing in it to focus (backlog items 663 and 759).
      this._daysScroll ||
      this._listLanesScroll ||
      this._areaScrollsAlone ||
      // Checkboxes and fields, from the first paint, on any card with lists (spec §4.1).
      this._todoSetup.kind !== 'none'
    );
  }

  /**
   * The notice naming calendars that could not be loaded, or nothing.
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
    const failed = this.isInitialLoad ? [] : this._shownFailures;
    // `todos.js` refused where no to-do surface is drawn to say so (`_todoSurface`): its dated
    // to-dos are missing from the days, so the to-do lists are named here.
    const todosUnsaid =
      this._todoLoadFailed &&
      this._todoSetup.kind !== 'none' &&
      !this._drawsSidebar &&
      !this._showsTodos;
    let notice: TemplateResult | typeof nothing = nothing;
    if (failed.length > 0 || todosUnsaid) {
      const names = failed.map((entityId) =>
        CalendarNames.failedCalendarName(entityId, this.config, this.hass),
      );
      if (todosUnsaid) names.push(this._haString('panel.todo') ?? 'To-do lists');
      notice = Render.renderFetchErrorNotice(names, this.effectiveLanguage, this.hass);
    }
    if (this._waitingFor === null) return notice;
    // While a load waits, the line naming what it waits for stands above the notice, as a retry
    // or a page after a failure has both, in one template whether the notice is drawn or not, so
    // the line stays the element that waited when an earlier load's failures clear under it.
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
   * A month suggests the day its narrow form selects by itself (`_monthOwnDay`): at home, the
   * start date or today; elsewhere today where it falls in the month the heading names, else that
   * month's 1st, never a dimmed day of the month before that its first row opens on.
   *
   * @returns The dialog's `selectedDate`
   */
  private _newEventDate(): Date {
    const range = this._pageRange(this._pageShown);
    if (this.effectiveView === 'month') {
      const now = new Date();
      return AddEvent.newEventDate(this._monthOwnDay(this._pageShown, now), 1, now);
    }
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
   * is now; in a grid's time area, at the quarter hour pressed; in a grid's all-day band, as an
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
   * @param dayTimestamp - A day to add on with no hit, from a day's add button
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
      (this._drawsNarrowMonth ? this._monthSelectedDay().getTime() : undefined);
    const times =
      timestamp === undefined
        ? AddEvent.newEventTimes(this._newEventDate())
        : AddEvent.newEventTimesOn(timestamp, hit?.allDay ? 'all-day' : hit?.minute);
    // Only a pressed day dates the to-do (backlog item 844).
    const pressed = hit !== undefined || dayTimestamp !== undefined;
    // A press on a grid's hours, its all-day band or a day's date shows what is being added, where
    // the grid will draw it; the Day Panel's + (`last`) shows nothing under the panel.
    const inGrid = pressed && form !== 'last';
    const add =
      form === 'event'
        ? undefined
        : this._sharedAdd(pressed ? times.start : undefined, hit?.minute !== undefined, form);
    if (add && !add.renderSwitch) {
      this._openTodoPopover(add.todo, undefined, origin);
      if (inGrid && this._gridDaysAdd) add.todo.preview?.(true);
      return;
    }
    this._openCreateEventDialog(times, origin, inGrid, hit?.lane, add);
  }

  /**
   * The form shared with a to-do for a press on the calendar (spec §10.1), where a list can take
   * one now. It opens on what this device added last, but for a press in Grid, which always opens
   * on Event and remembers nothing: a pressed hour is where an appointment goes, whoever added a
   * to-do last on a shared screen. + and the Day Panel's + keep the last one in Grid too.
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
    const lists = this._shownLanes.find((candidate) => candidate.key === lane)?.lists;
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
      if (this._gridDaysAdd) add.todo.preview?.(true);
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
   *   or a tap adds: a new event as a block (`_newShown`), and the to-do half's to-do while the form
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
      this._dropNew();
      return;
    }

    const writable = this._writableCalendars;
    const calendarId = AddEvent.preselectedCalendarId(
      writable,
      this._addEventHiddenIds,
      this._laneCalendars(lane),
    );
    if (!calendarId) {
      shared?.todo.dispose();
      this._dropNew();
      return;
    }

    // Only the block this press drew carries on into the popover. Any other is left from an
    // earlier one, still open or waiting on its saved event, and gives way.
    let shown = this._draft ? this._newShown : null;
    if (!shown) this._dropNew();
    if (showNew && this._drawsNewEvents) {
      shown ??= {
        times,
        title: '',
        context: this._draftContext(),
        inPopover: false,
        saved: false,
        arrived: false,
      };
      shown.times = times;
      shown.calendarId = calendarId;
      shown.lane ??= lane;
      shown.aside = shared?.mode === 'todo';
      shown.inPopover = true;
      this._newShown = shown;
      this._paintNew();
    }
    const follows = shown !== null && shown.inPopover;
    const todo = showNew && this._gridDaysAdd ? shared?.todo : undefined;

    this._openPopover({
      mode: 'new',
      ...(shared && { shared }),
      calendarId,
      calendars: writable.map((id) => this._popoverCalendar(id)),
      times,
      canEdit: true,
      canDelete: false,
      anchor: origin,
      // The block stands for the event half: while the form shows a to-do, the grid shows that
      // to-do in its place, and the block comes back with the length it had.
      ...(shared &&
        (follows || todo) && {
          modeShown: (mode) => {
            todo?.preview?.(mode === 'todo');
            if (!shown || this._newShown !== shown) return;
            shown.aside = mode === 'todo';
            this._paintNew();
            this.requestUpdate();
          },
        }),
      // The popover names the calendar it wrote to; one that does not is any that accepts
      // new events.
      updated: (...ids) => {
        shared?.added('event');
        const saved = follows && shown && this._newShown === shown ? shown : null;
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
            if (this._newShown === shown) this._followNew(draft);
            return undefined;
          }
        : undefined,
      closed: follows
        ? () => {
            if (this._newShown === shown) this._newClosed();
            return undefined;
          }
        : undefined,
    });
    if (shared?.mode === 'todo') todo?.preview?.(true);
  }

  //-----------------------------------------------------------------------------
  // DATE NAVIGATION
  //-----------------------------------------------------------------------------

  /**
   * The month heading, whenever the toolbar is shown.
   *
   * It names the page asked for, so a press on the arrows answers at once; the days below stay
   * those of the page whose events have arrived, dimmed, until the new page's land. The month is
   * that of the day the page's list starts from (its first day, or its last for a list read
   * latest first; `Paging.leadingDay`), and for month the month holding most of its weeks, or under
   * `month → start: week` the month of its first day (`_headerMonth`), in full while every month in
   * full fits beside the
   * arrows and in the language's short form while it does not (`_syncMonthFit`), and always in
   * full while the chips show, since they are drawn only where the full month leaves them room.
   * Everything comes from `Intl` in the card's language, so no card string is needed.
   *
   * @param chipsShown - Whether this render draws the legend's chips
   * @returns Heading description for the wrapper, or undefined while the toolbar is hidden
   */
  private _monthHeading(chipsShown: boolean): Toolbar.MonthHeading | undefined {
    if (!Config.resolveToolbar(this.config).show) return undefined;

    const now = new Date();
    const language = this.effectiveLanguage;
    const page = this._pageRange(this._pageRequested, now);
    const short = !chipsShown && this._monthFormShort();
    const form: Paging.MonthForm = short ? 'short' : 'long';

    return {
      text: Paging.monthHeadingParts(this._headerMonth(page), language, form),
      reserve: Paging.monthHeadings(language, form),
      full: Paging.monthHeadings(language, 'long'),
      short,
      range: Paging.rangeLabel(page, language, now),
      languageMark: TextDirection.languageMark(language, this.hass),
    };
  }

  /**
   * A day in the month the toolbar's heading names, while the toolbar draws it.
   *
   * @param toolbar - The toolbar this render draws
   * @returns The day, or undefined without a heading on screen
   */
  private _headingMonth(toolbar: Toolbar.HeaderToolbar): Date | undefined {
    if (!toolbar.heading || !Toolbar.drawsToolbar(toolbar)) return undefined;
    return this._headerMonth(this._pageRange(this._pageRequested, new Date()));
  }

  /**
   * The day the heading names a page's month by: the day its list starts from
   * (`Paging.leadingDay`), and for month the first day of the month holding most of its weeks
   * (`Paging.majorityMonth`), since its first row often begins in the month before. Under
   * `month → start: week`, whose page is the coming weeks rather than a month, the page's first
   * day, the top left one, as the eye reads it.
   *
   * @param page - The page's days
   * @returns A day of the month to name
   */
  private _headerMonth(page: Paging.PageRange): Date {
    if (this.effectiveView === 'month' && this._monthStartsAtWeek) {
      return Dates.startOfDay(page.start);
    }
    return this.effectiveView === 'month'
      ? Paging.majorityMonth(page)
      : Paging.leadingDay(page, this._listsLatestFirst);
  }

  /**
   * What the width the month fits in full from depends on, other than the card's width.
   *
   * @returns A string that changes whenever that width might
   */
  private _monthFitSignature(): string {
    return [
      this.effectiveLanguage,
      // The heading row's inline padding follows the view.
      this.effectiveView,
      String(this._toolbarFontGeneration),
      this._wantsNavigation ? 'navigation' : '',
      String(this.config.title_font_size ?? ''),
      // The arrows beside the month are larger under `large`.
      Config.resolveToolbar(this.config).size,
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
    if (!row || !month || !probe) return;
    this._watchToolbarFonts();

    // In the card's own pixels: at full size it is first measured while its window still grows.
    const widthOf = RowFit.widthsIn(row);
    const headingWidth = this._calendarBodyWidth(widthOf(this));
    const full = widthOf(probe);
    const rowWidth = widthOf(row);
    if (headingWidth <= 0 || full <= 0 || rowWidth <= 0) return;
    const block = month.closest<HTMLElement>('.toolbar-identity') ?? month;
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
    const fullFromPx = headingWidth + full - (room - navigationRoom) - 0.5;

    // The resize observer reads the new width back from here (`_syncToolbarLabels`).
    const wasShort = this._monthFormShort();
    this._monthFit = { signature: this._monthFitSignature(), fullFromPx };
    if (this._monthFormShort() !== wasShort) {
      Logger.debug(
        `Month heading ${wasShort ? 'fits in full' : 'shortened'} at ${Math.round(headingWidth)}px`,
      );
      this.requestUpdate();
    }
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
   * standing on their baseline. The row aligns its items' feet and the month stands at its foot,
   * so the height depends only on the month's own font and line, never on where the controls
   * sit: writing it cannot move what it was measured from. Written straight onto the row, which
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
    const rowBox = row.getBoundingClientRect();
    if (rowBox.height <= 0) return;
    const cap = marker.getBoundingClientRect();
    const scale =
      Math.abs(rowBox.width - row.offsetWidth) < 1 ? 1 : rowBox.width / row.offsetWidth || 1;

    const foot = rowBox.bottom - (parseFloat(getComputedStyle(row).paddingBottom) || 0) * scale;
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

  /**
   * The date navigation, when the configuration asks for it.
   *
   * While the card is being edited everything is drawn and nothing responds. Previous and next
   * are named by Home Assistant's own strings, in its language, as the add button is; without
   * them the wrapper falls back to English accessible names that are never shown. Home is named
   * through `Intl` in the card's language, so no card string is needed.
   *
   * @returns Navigation description for the wrapper, or undefined for none
   */
  private _dateNavigation(): Toolbar.DateNavigation | undefined {
    if (!this._wantsNavigation) return undefined;

    const now = new Date();
    const language = this.effectiveLanguage;
    const latestFirst = this._listsLatestFirst;

    return {
      homeName:
        this.effectiveView === 'month' && !this._monthStartsAtWeek
          ? Paging.monthHomeButtonName(this._homeRange(now), language, now)
          : Paging.homeButtonName(this._homeRange(now), language, now, latestFirst),
      languageMark: TextDirection.languageMark(language, this.hass),
      previousName: this._haString('ui.common.previous'),
      nextName: this._haString('ui.common.next'),
      inert: this._isBeingEdited,
      // Only while the card is still home: paging away ends it at once.
      homeConfirming: this._homeConfirming && this._pageRequested === null,
      onPrevious: () => this._slidePage(() => this._stepPage(-1)),
      onHome: () => this._slidePage(() => this._pressHome()),
      onNext: () => this._slidePage(() => this._stepPage(1)),
      onOpenPicker: (button, pressed) => this._openDatePicker(button, pressed),
    };
  }

  /** How a picker beside a to-do's field draws. */
  private _fieldPickerLook() {
    return {
      dark: this._panelsDark(),
      language: this.effectiveLanguage,
      ...this._panelFeedback,
    };
  }

  /** Builds the Month conventions the heading, event and to-do pickers share. */
  private _datePickerCalendar(now = new Date()): DatePicker.DatePickerCalendar {
    const month =
      this.effectiveView === 'month'
        ? this.effectiveConfig
        : this._drawnConfig(this._pageRequested, 'month', now);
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
    const requested = this._pageRequested;
    const view = this.effectiveView;
    const config = this.config;
    const language = this.effectiveLanguage;
    const calendar = this._datePickerCalendar(now);
    const zone = Zone.currentRevision();
    const page = this._pageRange(requested, now);
    const date =
      this._headingDayOnPage(requested, now) ??
      (view === 'month' || this._carriedDay !== null ? this._dateInView(now) : null) ??
      (view === 'month' ? this._monthOwnDay(requested, now) : this._headerMonth(page));
    const current = () =>
      button.isConnected &&
      this.isConnected &&
      !this.hidden &&
      this._wantsNavigation &&
      !this._isBeingEdited &&
      this.config === config &&
      this.effectiveView === view &&
      this._pageRequested === requested &&
      this.effectiveLanguage === language &&
      this._firstDayOfWeek === calendar.firstDay &&
      Zone.currentRevision() === zone;
    button.focus({ preventScroll: true });
    const anchor = originOf(button);
    const params: DatePicker.DatePickerParams = {
      date,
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
        this._slidePage(() => this._pickDate(Paging.pageKey(day)));
        this._keepHeadingDay(day);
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
    this._showDialog(DatePicker.DATE_PICKER_TAG, params);
  }

  /**
   * Turns the page as `turn` does, and has the page it asks for slide in once drawn, as a swipe's
   * does (`_syncSwipeArrival`): from the inline end going forward in time, from the inline start
   * going back, so the side it comes from says which way the card went (backlog item 556).
   *
   * @param turn - What turns the page: an arrow, home or the date picker
   */
  private _slidePage(turn: () => void): void {
    const before = this._pageRequested;
    const was = this._pageRange(before).start.getTime();
    turn();
    const page = this._pageRequested;
    if (page === before) return;
    const forward = this._pageRange(page).start.getTime() > was;
    this._swipeArrival = { page, from: forward !== this._cardRightToLeft ? 1 : -1, step: true };
  }

  /**
   * Goes home from a press on the home button, and shows that it did for `HOME_CONFIRMATION`.
   * A press with the card already home, or while it is being edited, moves nothing and shows
   * nothing.
   */
  private _pressHome(): void {
    const away = this._pageRequested !== null;
    // Home lists Month's home day on a narrow month, whichever day was selected, on home's page
    // or not, and puts a month's tab stop back on its own day. Nor does a day a switch carried here
    // carry on from it.
    if (!this._isBeingEdited) this._carriedDay = null;
    if (
      (this._headingSelection || this._monthSelection || this._monthFocusDay) &&
      !this._isBeingEdited
    ) {
      this._headingSelection = null;
      this._monthSelection = null;
      this._monthFocusDay = null;
      this.requestUpdate();
    }
    this._goToPage(null);
    if (!away || this._pageRequested !== null) return;

    clearTimeout(this._homeConfirmTimer);
    this._homeConfirming = true;
    this._homeConfirmTimer = setTimeout(() => {
      this._homeConfirmTimer = undefined;
      this._homeConfirming = false;
      this.requestUpdate();
    }, Constants.TIMING.HOME_CONFIRMATION);
  }

  /** Ends home's filled house at once, as on disconnect, so a card put back is never stuck on it. */
  private _settleHomeConfirmation(): void {
    clearTimeout(this._homeConfirmTimer);
    this._homeConfirmTimer = undefined;
    this._homeConfirming = false;
  }

  /**
   * Moves one page back or forward, by exactly the days on screen, or through the weekly windows
   * on a layout that pages through weeks (`_pagesByWeek`); for month, to the weeks of the month
   * before or after the one the heading names, or under `month → start: week` by its weeks, as
   * the other layouts move.
   *
   * From the page asked for rather than the one shown, so quick presses add up while a page
   * is still loading.
   *
   * @param direction - `-1` for back, `1` for forward
   */
  private _stepPage(direction: -1 | 1): void {
    const from = this._pageRange(this._pageRequested);
    if (this.effectiveView === 'month' && !this._monthStartsAtWeek) {
      const month = Paging.majorityMonth(from);
      this._goToPage(Zone.at(Zone.year(month), Zone.month(month) + direction, 1));
      return;
    }
    if (this._pagesByWeek) {
      this._goToPage(
        Paging.weekPageStep(
          from.start,
          this._weekWindow(),
          this._weekColumns,
          this._firstDayOfWeek,
          direction,
        ),
      );
      return;
    }
    this._goToPage(Paging.stepPage(from.start, from.days, direction));
  }

  /**
   * Opens the page holding a day picked in the date picker, lined up with home, or home when
   * the day is one of its own; on a layout that pages through weeks, the page of the day's
   * week's window that holds it (`Paging.weekPageStart`). For month, the weeks of the picked day's month, or home when
   * those are home's; under `month → start: week`, the page lined up with home that holds the
   * day, as the other layouts open.
   *
   * @param value - The picked day, `YYYY-MM-DD`
   */
  private _pickDate(value: string): void {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return;
    const date = Paging.pageStart(value);
    if (isNaN(date.getTime())) return;

    if (this.effectiveView === 'month' && !this._monthStartsAtWeek) {
      this._goToPage(Zone.at(Zone.year(date), Zone.month(date), 1));
      return;
    }

    const home = this._homeRange();
    const weekly = this._pagesByWeek;
    if (Paging.rangeContains(home, date)) {
      this._goToPage(null);
    } else if (weekly) {
      this._goToPage(
        Paging.weekPageStart(date, this._weekWindow(), this._weekColumns, this._firstDayOfWeek),
      );
    } else {
      this._goToPage(Paging.pageContaining(date, home, home.days));
    }
    // The day picked, for a change of width to cut the page again around (`_refitPage`).
    if (weekly) this._carriedDay = this._pageRequested === value ? null : value;
  }

  /**
   * Asks for a page, and loads it.
   *
   * A page that draws what home does is home: it draws the card's own window, past events
   * hidden as configured. For Month that is any day of home's month, whose weeks are home's, or
   * under `month → start: week` any day of home's first week; for the other layouts home's first
   * day. Nothing happens for the page already asked for, so the home button at home is inert, and
   * nothing at all while the card is being edited.
   *
   * A month page under `start: week` is keyed by its first row's first day, the week holding the
   * day asked for, so a layout switch's day opens the weeks from its own.
   *
   * @param start - First day of the page, or null for home
   */
  private _goToPage(start: Date | null): void {
    if (this._isBeingEdited) {
      Logger.debug('Not paging while the card is being edited');
      return;
    }

    const month = this.effectiveView === 'month';
    const first =
      start !== null && month && this._monthStartsAtWeek
        ? ViewConfig.monthRowsStart(start, this._firstDayOfWeek)
        : start;
    const page =
      first === null ||
      (month
        ? Paging.pageKey(
            ViewConfig.monthPageRowsStart(first, this.config, this._firstDayOfWeek),
          ) === Paging.pageKey(this._monthRowsStart(null))
        : Paging.pageKey(first) === Paging.pageKey(this._homeRange().start))
        ? null
        : Paging.pageKey(first);
    if (page === this._pageRequested) return;

    Logger.debug(`Paging to ${page ?? 'home'}`);
    this._requestPage(page);
    this.requestUpdate();
    this._loadPage();
  }

  /**
   * Asks for another page without loading it yet.
   *
   * @param page - First day of the page, or null for home
   */
  private _requestPage(page: string | null): void {
    this._pageRequested = page;
    this._carriedDay = null;
    this._headingSelection = null;
    // Another page lists its own day, and keeps a month's tab stop on it. A key or a pick that
    // moves a month's focus onto it says so once this returns (`_moveMonthFocus`,
    // `_pickSearchResult`); a page asked for any other way does not.
    if (this._monthSelection && this._monthSelection.page !== page) this._monthSelection = null;
    this._monthFocusDay = null;
    this._monthFocusPending = false;
    // A page asked for any way at all ends the slide a swipe's page was waiting for. A swipe
    // asks through here as well, and records its arrival only once this returns.
    this._swipeArrival = null;
    // Likewise a search ring waiting for another page than this one: it would otherwise ring,
    // and take focus, whenever that page was next shown, however long after.
    if (this._searchRing && this._searchRing.page !== page) this._settleSearchRing();
  }

  /**
   * Loads the page asked for: drawn from its cache at once when there is one, fetched when it
   * is due or missing. Home after a calendar changed while the card was away is fetched.
   */
  private _loadPage(): void {
    if (this._pageRequested === null && this._homeStale) {
      this._homeStale = false;
      void this.updateEvents('network');
      return;
    }
    void this.updateEvents('page');
  }

  //-----------------------------------------------------------------------------
  // REFRESH
  //-----------------------------------------------------------------------------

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
        this._refreshPhase !== 'idle' ? this._refreshPhase : this.isLoading ? 'turning' : 'idle',
      unasked: this._refreshPhase === 'idle' && this.isLoading,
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
        if (generation !== this._eventRequestGeneration && this.isLoading) {
          this._refreshAwaitsLoad = { ticket, startedAt };
          return;
        }
        this._showRefreshOutcome(startedAt, rejected || this._shownFailures.length > 0);
      });
  }

  /**
   * Show how a refresh someone asked for ended, once it has turned for its minimum, and then
   * end it.
   *
   * @param startedAt - When it was asked for
   * @param failed - Whether a calendar could not be loaded
   */
  private _showRefreshOutcome(startedAt: number, failed: boolean): void {
    const turnLeft = Math.max(0, Constants.TIMING.REFRESH_MIN_TURN - (Date.now() - startedAt));
    this._refreshPhaseTimer = setTimeout(() => {
      this._setRefreshPhase(failed ? 'failed' : 'done');
      this._refreshPhaseTimer = setTimeout(
        () => this._settleRefreshPhase(),
        Constants.TIMING.REFRESH_CONFIRMATION,
      );
    }, turnLeft);
  }

  /** Show how a refresh ended whose load was replaced, once the card is done loading. */
  private _syncReplacedRefresh(): void {
    const awaiting = this._refreshAwaitsLoad;
    if (!awaiting || this.isLoading) return;
    this._refreshAwaitsLoad = null;
    if (awaiting.ticket !== this._refreshTicket) return;
    this._showRefreshOutcome(awaiting.startedAt, this._shownFailures.length > 0);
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
    this._searchTodoPick = null;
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
    this._showDialog(SearchPanel.SEARCH_PANEL_TAG, params);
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
      hidden: this._activeHiddenCalendars,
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
      nameOf: (entityId) => this._calendarName(entityId),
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
    if (row.todo) {
      this._searchTodoPick = row;
      return;
    }
    // From the To-dos view, an event is found on the calendar: the layout last shown, else the
    // starting one, paged to its day and ringed as in a layout (backlog item 673).
    if (this._showsTodos) this._showTodos(false);
    this._pickSearchDay(row.day);
    this._searchRing = {
      target: row.target,
      page: this._pageRequested,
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
   * behind the day's "+N more" (backlog item 680), as `_ringBehindMore` does for an event: a narrow
   * month's from its Day List's "+N more", a wide month's from the day's cell, and Grid's from the
   * "+N more" or collapsed marker that holds it, focus starting on the row the panel rings.
   *
   * @param key - The day, `YYYY-MM-DD`
   * @param anchor - Grid's: what holds the to-do on the day
   * @returns Whether it opened
   */
  private _openSearchPanel(key: string, anchor?: HTMLElement): boolean {
    if (this._isBeingEdited || this.isLoading) return false;
    const [year, month, date] = key.split('-').map(Number);
    const day = Zone.at(year, month - 1, date);
    if (this.effectiveView === 'grid') {
      if (!anchor?.isConnected) return false;
      // Where the panel opens beside, and focus goes back to: a crammed grid may have scrolled it
      // out of view, or under its hour axis, which the area's scroll padding keeps it clear of.
      this._syncPinnedScrollPadding();
      anchor.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      this._openDayPanel(day, anchor, true, true);
      return true;
    }
    if (this.effectiveView !== 'month') return false;
    if (this._drawsNarrowMonth) {
      // Only once the day's list is drawn with the fit the card last made for it: before that it
      // draws no rows, and the fit may still move the pick into view.
      const drawn = this._monthListShownDrawn;
      const fit = this._monthListFit;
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
    const cell = this._monthCellFor(day);
    if (!cell) return false;
    this._openDayPanel(day, cell, true);
    return true;
  }

  /** Pages to a search result's day and selects it in Month. */
  private _pickSearchDay(day: string): void {
    if (this._isBeingEdited) return;
    this._headingSelection = null;
    this._pickDate(day);
    if (this.effectiveView === 'month') {
      // After the page, which lets go of a selection made on another.
      this._monthSelection = MonthDay.monthSelectionOf(Paging.pageStart(day), this._pageRequested);
      this._monthFocusDay = day;
    }
  }

  /**
   * The search panel has closed. Home Assistant gives focus back to the magnifier a frame after
   * it hears so, so a ringed event takes focus only once that has happened, two frames on.
   */
  private _searchGone(): void {
    const afterRender = (then: () => void) => requestAnimationFrame(() => setTimeout(then));
    const watching = this._searchTodoPick ? this._watchTodoPickDismissal() : undefined;
    afterRender(() =>
      afterRender(() => {
        watching?.();
        this._searchPanelGone = true;
        const todo = this._searchTodoPick;
        this._searchTodoPick = null;
        if (todo) this._todos?.revealSearchTodo?.(this._todoHost, todo);
        this.requestUpdate();
      }),
    );
  }

  /**
   * Keeps what scrolls into view in a crammed area clear of the strip pinned at its start: Grid's
   * hour axis, or Columns' lane names (backlog item 663). The area's scroll padding is that strip's
   * width, so `scrollIntoView`, and the browser's own scroll to a focused element, stop beside it
   * rather than under it, either way the card runs. Measured, since the axis is `max-content` by
   * default; none where nothing is pinned.
   */
  private _syncPinnedScrollPadding(): void {
    const area = this.renderRoot.querySelector<HTMLElement>('.content-container');
    if (!area) return;
    const strip = this._daysScroll
      ? this.renderRoot.querySelector<HTMLElement>(
          '.grid-container.axis-pinned > .grid-axis, .column-grid.with-lanes > .lane-header',
        )
      : null;
    // Layout pixels, as the padding is, whatever transform draws the card scaled.
    const width = strip?.offsetWidth ?? 0;
    const padding = width > 0 ? `${width}px` : '';
    if (area.style.getPropertyValue('scroll-padding-inline-start') !== padding) {
      area.style.setProperty('scroll-padding-inline-start', padding);
    }
  }

  /**
   * Lets a to-do a search picked go if the user presses, types or moves focus while the panel's
   * dismissal plays out, before the pick is handed over to be revealed, which watches the same way
   * from then on (`todos.js` › `watchPick`). Home Assistant giving focus back to the magnifier is
   * the dismissal's own, not the user's.
   *
   * @returns Stops watching
   */
  private _watchTodoPickDismissal(): () => void {
    const events = ['pointerdown', 'keydown', 'focusin'] as const;
    const stop = () => {
      for (const type of events) window.removeEventListener(type, letGo, true);
    };
    const letGo = (ev: Event) => {
      const target = ev.composedPath()[0];
      if (ev.type === 'focusin' && target instanceof Element && target.closest('.search-button')) {
        return;
      }
      this._searchTodoPick = null;
      stop();
    };
    for (const type of events) window.addEventListener(type, letGo, true);
    return stop;
  }

  /**
   * Rings the event a pick paged to once the page draws it, for `SEARCH_RING`, and moves focus to
   * it once the panel has gone where it is a target; where the page cannot draw it, a narrow
   * card's limit or a column the width sheds, the card was paged all the same and there is
   * nothing to ring, so focus stays on the magnifier. Called after every update.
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
      const gridMore = this._searchRingDrawn ? this._gridRingMore() : null;
      if (gridMore) {
        if (!this._searchPanelGone) return;
        const focus = ring.focus;
        ring.focus = false;
        this._startSearchRing(ring);
        ring.inPanel = true;
        // Where the panel opens beside, and focus goes back to: a crammed grid starts a new page
        // at its first day (`_syncDaysScrollStart`), which may leave this day out of view.
        gridMore.button.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
        this._openDayPanel(gridMore.day, gridMore.button, focus, true);
        Logger.debug(
          'Search: the pick is behind Grid\'s "+N more"; ringing it in its day\'s panel',
        );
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
      } else if (this._pageShown === ring.page && !this.isLoading && !this.isInitialLoad) {
        Logger.debug('Search: the page does not draw the result picked; nothing to ring');
        this._searchRing = null;
        return;
      }
    } else if (
      behindMore &&
      !ring.inPanel &&
      !this._searchRingDrawn &&
      this._drawsNarrowMonth &&
      this._searchPanelGone
    ) {
      // Focus is owed to the ring, or was on the list, which a new fit moves to "+N more"
      // (`_keepMonthListFocus`) when it takes the row that had it.
      const focus = ring.focus || this._focusedMonthListPart() !== null;
      ring.focus = false;
      this._ringBehindMore(ring, behindMore, focus);
      return;
    }

    if (ring.focus && ring.until !== undefined && this._searchPanelGone) {
      ring.focus = false;
      // A month's tab stop goes to the day as well, so the keyboard carries on from there.
      if (this.effectiveView === 'month') {
        this._monthFocusDay = ring.day;
        this.requestUpdate();
      }
      const ringed = this.renderRoot.querySelector<HTMLElement>('.search-ring');
      const target = ringed?.matches(FOCUSABLE_EVENT)
        ? ringed
        : ringed?.querySelector<HTMLElement>(FOCUSABLE_EVENT);
      target?.focus({ preventScroll: true });
      ringed?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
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
    const listMore = this._drawsNarrowMonth
      ? this.renderRoot.querySelector<HTMLElement>('.month-day-list .month-day-list-more')
      : null;
    const cell = this._monthCellFor(day);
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
    // A timed event behind a "+N" strip, on a day whose strips open its panel.
    const strip = this.renderRoot.querySelector<HTMLElement>('button[data-search-ring]');
    const slot = strip && Activation.daySlotOn(strip.closest('.grid-day-body')!);
    if (slot && 'timestamp' in slot) return { button: strip, day: new Date(slot.timestamp) };
    const at = this._searchRingGridDay;
    if (!at || this.renderRoot.querySelector('.search-ring')) return null;
    // Its grid column, after the hour axis (`renderBandMore`).
    const button = [...this.renderRoot.querySelectorAll<HTMLElement>('.grid-more')].find(
      (each) => each.style.gridColumn === String(at.column + 2),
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
   * (`SearchSession.facesChanged`, backlog item 850).
   */
  private _syncSearchBody(): void {
    if (!this._search?.isOpen) return;
    this._search.todosChanged();
    this._search.facesChanged();
  }

  /** Ends a ring wherever it stands: at its end, at another pick, and on disconnect. */
  private _settleSearchRing(): void {
    clearTimeout(this._searchRingTimer);
    this._searchRingTimer = undefined;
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

  //-----------------------------------------------------------------------------
  // LEGEND
  //-----------------------------------------------------------------------------

  /**
   * Whether the configuration asks for the calendar legend, in either form, and leaves it a
   * calendar to list. A card whose every calendar is left out with `show_in_legend: false` has
   * no legend: nothing drawn, no hidden calendars read, and nothing for a reset to undo.
   */
  private get _wantsLegend(): boolean {
    const toolbar = Config.resolveToolbar(this.config);
    return toolbar.show && toolbar.legend !== false && this._filterIds.length > 0;
  }

  /** Whether the configuration asks for the legend as chips, which fold where they do not fit. */
  private get _wantsLegendChips(): boolean {
    return this._wantsLegend && Config.resolveToolbar(this.config).legend === 'chips';
  }

  /**
   * The calendar legend, when the configuration asks for it.
   *
   * One entry per calendar, colored by its accent as its events are and named as the card
   * names it: the name the configuration gives it, else Home Assistant's. While the card is
   * being edited every calendar is shown and nothing
   * toggles. Folded into a button under `menu`, and under `chips` while they did not all fit
   * at this width (`_syncLegendFit`).
   *
   * @returns Legend description for the wrapper, or undefined for none
   */
  private _legend(): Legend.CalendarLegend | undefined {
    if (!this._wantsLegend) return undefined;

    // Without the calendars the visibility conditions hide: no chip, no row, and nothing the
    // legend could show again.
    const ids = this._legendCalendarIds();
    if (ids.length === 0) return undefined;

    const hidden = this._activeHiddenCalendars;
    const registryColors = EntityColors.entityColors();
    const translations = Localize.getTranslations(this.effectiveLanguage);
    // Lists are typed apart, named and colored as lists, never as calendars (spec §9.4): as
    // `todos.js` names and colors them, the automatic palette included, and before it is here as
    // the first entry naming each does (spec §2.2).
    const listIds = new Set(this._todoSetup.lists);
    const known = new Map(
      listIds.size
        ? (this._todos?.chrome?.(this._todoHost).lists ?? []).map((list) => [list.id, list])
        : [],
    );
    const written = (value: unknown) =>
      typeof value === 'string' && value.trim() !== '' ? value : undefined;
    // The overlay's lists are its opener's, as the opener read them, once the frame carries them:
    // its own `todo_lists` is the opener's with the `overlay:` block's on top, which reaches
    // nothing else.
    const resolved = this.overlayFrame?.todos?.lists;
    const entries: readonly unknown[] = resolved ?? [this.config.todo_lists].flat();
    const lists = ids
      .filter((id) => listIds.has(id))
      .map((id) => {
        const first = entries.find(
          (item) =>
            (typeof item === 'string' ? item : (item as Types.TodoListConfig | null)?.entity) ===
            id,
        );
        const entry: Partial<Types.TodoListConfig> =
          typeof first === 'object' && first ? (first as Types.TodoListConfig) : {};
        return {
          id,
          name:
            known.get(id)?.name ??
            written(entry.name) ??
            String(this.hass?.states?.[id]?.attributes?.friendly_name ?? id),
          color: known.get(id)?.color ?? written(entry.color) ?? 'var(--primary-color)',
          shown: !hidden.has(id),
        };
      });
    const projection = this.config._profiles;
    const units = new Map(
      Profiles.filterUnits(this.config.entities).map((unit) => [unit.key, unit]),
    );
    // A list shares its profile's chip.
    const owner = (listId: string) => projection?.lists[listId]?.owner;
    const profileChip = (profile: Types.Profile, entries: ReadonlyArray<unknown>) =>
      this._profileChip(profile, entries, lists, hidden, registryColors);
    const calendars: Legend.LegendCalendar[] = ids
      .filter((id) => !listIds.has(id))
      .map((id) => {
        const unit = units.get(id);
        // A profile's chip; one that holds nothing has one too (backlog item 823).
        const profile = Profiles.profileOfKey(id, this.config);
        if (profile) return profileChip(profile, unit?.entries ?? []);
        return {
          id,
          name: this._calendarName(id),
          color: EventUtils.getEntityAccentColorWithOpacity(
            id,
            this.effectiveConfig,
            undefined,
            undefined,
            registryColors,
            this.hass,
          ),
          shown: !hidden.has(id),
        };
      });
    // An identity whose calendars this viewer's conditions hide keeps its chip, while a list of it
    // shows; one with only lists draws one too. Drawn as a list's chip, as they always were.
    const placed = new Set(calendars.map((calendar) => calendar.id));
    const listed = new Set(
      Profiles.listedUnits(this.config.entities).filter((key) => Profiles.isProfileUnit(key)),
    );
    const own: Legend.LegendCalendar[] = [];
    const loose: Legend.LegendCalendar[] = [];
    for (const list of lists) {
      const id = owner(list.id);
      if (id !== undefined) {
        const key = Profiles.profileKey(id);
        if (placed.has(key)) continue;
        const identity = Profiles.profileOfKey(key, this.config);
        // Left out of the filter with `show_in_legend: false` on a calendar of its own, its lists
        // keep their own chips, as a linked list does whose calendar is left out.
        const leftOut = units.has(key) ? !listed.has(key) : identity?.show_in_legend === false;
        if (identity && !leftOut) {
          placed.add(key);
          const chip = { ...profileChip(identity, []), bare: true as const };
          own.push(listed.has(key) ? chip : { ...chip, listish: true });
          continue;
        }
        if (identity?.show_in_legend === false) continue;
        own.push({ ...list, listish: true });
        continue;
      }
      loose.push(list);
    }
    // Every chip in the order the profiles are written, with no grouping by kind (A23): a list's
    // chip at its profile's place, a person holding nothing at theirs.
    const rank = new Map((projection?.profiles ?? []).map((profile, index) => [profile.id, index]));
    const rankOf = (chip: Legend.LegendCalendar) => {
      const profile = Profiles.isProfileUnit(chip.id)
        ? chip.id.slice(Profiles.PROFILE_PREFIX.length)
        : owner(chip.id);
      return (profile === undefined ? undefined : rank.get(profile)) ?? rank.size;
    };
    const chips = projection
      ? [...calendars, ...own].sort((a, b) => rankOf(a) - rankOf(b))
      : [...calendars, ...own];
    const signature = this._legendSignature(Legend.legendItems({ calendars: chips, lists: loose }));
    const folded = !this._wantsLegendChips || this._legendFoldedFor(signature);
    // A strip is judged for these chips at the width they were measured at (`_syncLegendFit`).
    const scrolls = !folded && this._legendStrip === signature;
    // Folded, or beside a strip, the button counts what it lists, since neither shows them all;
    // one alone keeps the plain name, which "1 calendars" would read worse than.
    const counts = chips.length + loose.length;
    const counted = (folded || scrolls) && counts > 1;

    return {
      calendars: chips,
      ...(lists.length > 0 && {
        lists: loose,
        profilesName: translations.filterProfiles,
        listsName: this._haString('panel.todo') ?? 'To-do lists',
        todosLabel: translations.viewTodos,
      }),
      // Read only where a profile opens to its calendars, so a card whose profiles hold one asks
      // Home Assistant for nothing more.
      ...(chips.some((chip) => chip.calendars) && {
        calendarLabel: this._haString('panel.calendar') ?? 'Calendar',
      }),
      sourcesName: translations.filterSources,
      opened: this._legendOpened,
      name: this._haString('ui.components.calendar.my_calendars'),
      folded,
      ...(scrolls && { scrolls, strip: this._chipStrip }),
      ...(counted && {
        totalName: translations.filterTotal.replace('{count}', String(counts)),
      }),
      inert: this._isBeingEdited,
      showAllLabel: translations.showAll,
      hideAllLabel: translations.hideAll,
      ...(this._wantsOnly && { only: this._legendOnly(translations) }),
      onToggle: (id) => this._toggleCalendar(id),
      onSetMany: (many, shown) => this._showCalendars(many, shown),
      onDisclose: (id, open) => {
        this._legendOpened = new Map([...this._legendOpened, [id, open]]);
        this.requestUpdate();
      },
      onSetAll: (shown) => this._setAllCalendars(shown),
    };
  }

  /**
   * The filter's Only, for the legend (backlog item 823): what it shows, whether its picker offers
   * Not assigned, its words, and what a press does.
   *
   * @param translations - The card's strings
   * @returns Only, for the legend
   */
  private _legendOnly(translations: Types.Translations): Legend.LegendOnly {
    const chosen = this._onlyActive;
    return {
      ...(chosen !== null && { chosen }),
      unassignedKey: ViewChoice.ONLY_UNASSIGNED,
      unassigned: this._offersUnassigned,
      label: translations.only,
      heading: translations.showOnly,
      notAssigned: translations.notAssigned,
      onlyName: translations.onlyName,
      showOnlyName: translations.showOnlyName,
      everyoneName: translations.onlyEveryone,
      chosenName: translations.onlyChosen,
      status: this._onlyStatus,
      onOnly: (key) => this._setOnly(key ?? null, true),
    };
  }

  /**
   * The chip of a profile: one for everything under it, its calendars and lists each a row of their
   * own in the menu where it holds two or more (A23). Named as the profile, colored in its color
   * (else its first calendar's, as a calendar's chip always was), and drawing its avatar.
   *
   * @param profile - The profile
   * @param entries - Its calendar entries the filter lists, in order
   * @param lists - The lists the legend lists
   * @param hidden - The filter's hidden set
   * @param registryColors - Colors Home Assistant holds
   * @returns The chip
   */
  private _profileChip(
    profile: Types.Profile,
    entries: ReadonlyArray<unknown>,
    lists: ReadonlyArray<Legend.LegendCalendar>,
    hidden: ReadonlySet<string>,
    registryColors: ReadonlyMap<string, string>,
  ): Legend.LegendCalendar {
    const id = Profiles.profileKey(profile.id);
    const projection = this.config._profiles;
    const parts = lists.filter((list) => projection?.lists[list.id]?.owner === profile.id);
    const name = Profiles.profileNameOn(profile, this.config, this.hass);
    const from = Profiles.firstSourceOf(profile, this.config) ?? '';
    const first = entries[0] as Types.EntityConfig | undefined;
    const look: Types.EntityConfig = {
      entity: from,
      accent_color: profile.color ?? first?.accent_color,
      _lookFrom: from,
    };
    // A list's own color must not override the color written on its profile. Home Assistant's
    // calendar registry has no list color, so keep the list's palette fallback in that case.
    const color =
      profile.calendars.length === 0 &&
      parts.length > 0 &&
      (profile.color === undefined || EntityColors.isEntityColorSentinel(profile.color))
        ? parts[0].color
        : EventUtils.getEntryAccentColor(look, this.effectiveConfig, registryColors, this.hass);
    // Its calendars, each once, as rows of their own beside its lists: one alone keeps the profile's
    // key, as its chip's row always toggled it; two or more are hidden one at a time.
    // A calendar the viewer's conditions hide has no row, as a profile they hide has no chip; each
    // keeps the key it has while they show it.
    const verdicts = this._visibility;
    const split = this._splitSources.has(id);
    const entityIds = [
      ...new Set(
        entries
          .filter(
            (entry) =>
              !Visibility.configEntryHidden(entry as Types.EntityConfig | string, verdicts),
          )
          .map((entry) => (entry as Types.EntityConfig | null)?.entity)
          .filter((entity): entity is string => typeof entity === 'string'),
      ),
    ];
    const calendars =
      entityIds.length > 1 || (entityIds.length === 1 && (parts.length > 0 || split))
        ? entityIds.map((entity) => {
            const key = split ? Profiles.sourceKey(id, entity) : id;
            const entry = entries.find(
              (each) => (each as Types.EntityConfig | null)?.entity === entity,
            ) as Types.EntityConfig;
            return {
              id: key,
              name: CalendarNames.calendarName(
                entity,
                { entities: entries as Types.EntityConfig[] },
                this.hass,
              ),
              color: EventUtils.getEntryAccentColor(
                entry,
                this.effectiveConfig,
                registryColors,
                this.hass,
              ),
              shown: !Profiles.keyHidden(hidden, key),
            };
          })
        : undefined;
    // Its split names each calendar, and each list, so no two of them read alike (backlog item 893),
    // compared as the menu draws them: one named as the profile reads "Calendar" or "To-dos" there.
    const named = <T extends Legend.LegendCalendar>(
      rows: T[],
      entity: (row: T, at: number) => string,
      generic: string,
    ) =>
      CalendarNames.distinctNames(
        rows.map((row, at) => ({ entity: entity(row, at), name: row.name })),
        this.hass,
        (each) => (each === name ? generic : each),
      ).map((distinct, at) =>
        distinct === rows[at].name ? rows[at] : { ...rows[at], name: distinct },
      );
    const ownCalendars =
      calendars &&
      named(calendars, (_, at) => entityIds[at], this._haString('panel.calendar') ?? 'Calendar');
    const ownParts = named(
      [...parts],
      (part) => part.id,
      Localize.getTranslations(this.effectiveLanguage).viewTodos,
    );
    return {
      id,
      name,
      shown: !hidden.has(id),
      ...(ownCalendars && { calendars: ownCalendars }),
      ...(parts.length > 0 && { parts: ownParts }),
      // A profile of lists alone is its lists: its key hides nothing of its own.
      ...(parts.length > 0 && profile.calendars.length === 0 && { bare: true }),
      color,
      face: this._profileFace(profile, name),
    };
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
      this._wantsOnly ||
      this.shadowRoot.querySelector(
        '.ccp-avatar, .label-tag, [data-gives-way], .legend-menu-kind, .legend-menu-disclose',
      ) !== null;
    syncIdentityStyles(this.shadowRoot, wanted, wanted && this._panelsDark());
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
   * A profile's face on its chip: its avatar (`rendering/avatar.ts`), nothing for `avatar: none`.
   *
   * @param profile - The profile
   * @param name - Its name as the chip shows it
   * @returns The face, or undefined
   */
  private _profileFace(profile: Types.Profile, name: string): TemplateResult | undefined {
    const data = profileAvatar(profile, this.config, this.safeHass, this.effectiveLanguage, name);
    return data === undefined ? undefined : drawAvatar(data);
  }

  /**
   * What the width of the legend's chips depends on, other than the card's width.
   *
   * @param calendars - The calendars the legend lists
   * @returns A string that changes whenever the chips might change width
   */
  private _legendSignature(calendars: ReadonlyArray<Legend.LegendCalendar>): string {
    return [
      // The month beside the chips, which keeps the room of its widest name, follows all of
      // these, as the chips' own width follows the language and the fonts.
      this.effectiveLanguage,
      // The heading row's inline padding follows the view.
      this.effectiveView,
      String(this._toolbarFontGeneration),
      this._wantsNavigation ? 'navigation' : '',
      String(this.config.title_font_size ?? ''),
      // The chips and the arrows beside them are larger under `large`.
      Config.resolveToolbar(this.config).size,
      ...calendars.map(
        (calendar) =>
          `${calendar.id}\u0001${calendar.name}${'sources' in calendar ? `\u0001${calendar.sources}` : ''}`,
      ),
      // Beside a docked sidebar the heading row is the calendar column's, narrower than the card;
      // the calendar body's in the To-dos view too, so a fold holds there (backlog item 617).
      ...(this._todoSetup.kind === 'none' ? [] : [`dock:${this._calendarBodyWidth(1000)}`]),
    ].join('\u0000');
  }

  /**
   * Whether the legend's chips are folded into a button now.
   *
   * Folded from the width at which its chips did not fit, drawn with the same calendars,
   * names, language, view, fonts, navigation, title size and control size, until the card is
   * wide enough for them by a margin. Anything else draws the chips, which `_syncLegendFit` then
   * measures.
   *
   * @param signature - From `_legendSignature`
   * @returns True to draw the button
   */
  private _legendFoldedFor(signature: string): boolean {
    const fold = this._legendFold;
    if (!fold || fold.signature !== signature) return false;
    return this._legendWidthPx === null || this._legendWidthPx < fold.unfoldAtPx;
  }

  /**
   * Whether an open legend menu still has its button after the coming render.
   *
   * @returns False when the legend is going, unfolding or the card is being edited
   */
  private _legendMenuMayStayOpen(): boolean {
    if (!this._wantsLegend || this._isBeingEdited || this.hidden) return false;
    const legend = this._legend();
    // The To-dos view draws the button whatever the calendar draws (backlog item 708).
    return legend !== undefined && (this._showsTodos || Legend.drawsFilterButton(legend));
  }

  /**
   * Hides a calendar's events on this device, or shows them again, and remembers it there.
   *
   * Nothing is fetched: hidden calendars stay loaded, so this only redraws.
   *
   * @param id - The calendar's entity id
   */
  private _toggleCalendar(id: string): void {
    // Under Only a chip turns from what it shows, and every other chip comes back as it was
    // (backlog item 823): a press on a gray chip shows it. One calendar of a profile is hidden
    // while it is, or while its profile is (A23).
    const shown = !Profiles.keyHidden(
      this._onlyActive === null ? this._hiddenCalendars : this._activeHiddenCalendars,
      id,
    );
    const next = Profiles.withKeysShown(this._hiddenCalendars, [id], !shown, this._splitSources);
    this._hideCalendars(next, `${shown ? 'Hid' : 'Showed'} ${id}`);
  }

  /**
   * Shows these calendars and lists on this device, or hides them, and remembers it there: a
   * person's chip, their calendar and the lists that belong to it.
   *
   * @param ids - Entity ids, each one the legend lists
   * @param shown - True to show them, false to hide them
   */
  private _showCalendars(ids: ReadonlyArray<string>, shown: boolean): void {
    const next = Profiles.withKeysShown(this._hiddenCalendars, ids, shown, this._splitSources);
    this._hideCalendars(next, `${shown ? 'Showed' : 'Hid'} ${ids.join(', ')}`);
  }

  /**
   * Shows every calendar the legend lists on this device, or hides every one, and remembers it
   * there: the menu's Show all and Hide all. A calendar the legend leaves out with
   * `show_in_legend: false` is not among them, so it stays shown either way, and one its
   * visibility conditions hide keeps what it was set to for when they show it again. The menu
   * offers neither while it would change nothing (`renderLegendButton`).
   *
   * @param shown - True to show every calendar, false to hide every one
   */
  private _setAllCalendars(shown: boolean): void {
    const split = this._splitSources;
    const next = Profiles.withKeysShown(
      this._hiddenCalendars,
      this._visibleFilterKeys(this._legendCalendarIds(), split),
      shown,
      split,
    );
    this._hideCalendars(next, shown ? 'Showed every calendar' : 'Hid every calendar');
  }

  /**
   * Shows every list the filter hides, and leaves hidden calendars hidden: the sidebar's Show
   * Lists, where the filter hides every list (spec §6.8). A list shares its profile's chip, so it
   * shows the profiles holding a list too, and those holding nothing whose chips hide their
   * assigned to-dos (backlog item 823), whose calendars come back with their chips; and it leaves
   * Only.
   */
  private _showLists(): void {
    const lists = new Set(this._todoSetup.lists);
    const people = new Set(
      (this.config._profiles?.profiles ?? [])
        .filter(
          (profile) =>
            profile.lists.length > 0 ||
            (profile.calendars.length === 0 && profile.lists.length === 0),
        )
        .map((profile) => Profiles.profileKey(profile.id)),
    );
    this._hideCalendars(
      new Set([...this._hiddenCalendars].filter((id) => !lists.has(id) && !people.has(id))),
      'Showed every list',
    );
  }

  /**
   * Hides exactly these calendars on this device, remembers them there, and tells every other
   * card with this configuration (`_announceHiddenCalendars`).
   *
   * Nothing is fetched: hidden calendars stay loaded, so this only redraws.
   *
   * @param next - Entity ids of the calendars to hide, each one the legend lists
   * @param message - What changed, for the log
   */
  private _hideCalendars(next: ReadonlySet<string>, message: string): void {
    if (this._isBeingEdited) {
      Logger.debug('Not hiding calendars while the card is being edited');
      return;
    }
    if (!this._wantsLegend) return;

    // Any choice made on the chips leaves Only, the chips' own choices coming back with it.
    const leftOnly = this._only !== null;
    if (leftOnly) {
      this._only = null;
      this._onlyStatus = '';
      if (this._configFingerprint !== null) {
        ViewChoice.writeOnlyChoice(this._configFingerprint, undefined);
      }
    }
    this._adoptHiddenCalendars([...next]);
    if (leftOnly) this._onlyChanged();
    if (this._configFingerprint !== null) {
      // The configured start is forgotten rather than stored, so a reset and a choice that came
      // back to it read alike, and a card that starts nothing hidden stores no empty list.
      // Hidden lists go to the to-do choice, so the legacy set keeps calendars alone.
      const lists = new Set(this._todoSetup.lists);
      const calendars = new Set([...next].filter((id) => !lists.has(id)));
      if (lists.size > 0) {
        // Forgotten at the configured start, as the calendars are; an identity's lists that start
        // hidden are stored as shown, an empty list, once shown.
        const hidden = [...next].filter((id) => lists.has(id));
        this._listsMatchStorage = this._storeTodoChoice({
          hiddenLists: sameCalendars(new Set(hidden), this._startHiddenLists())
            ? undefined
            : hidden,
        });
      }
      this._hiddenMatchesStorage = ViewChoice.writeHiddenCalendars(
        this._configFingerprint,
        sameCalendars(calendars, this._startHiddenCalendars()) ? undefined : [...calendars],
      );
    }
    this._announceHiddenCalendars([...next], this._hiddenMatchesStorage);
    Logger.debug(message);
  }

  /**
   * Shows what Only shows on this device, or everyone for null, remembers it there and tells every
   * other card with this configuration (backlog item 823). The chips' own choices stay as they
   * are, for when it shows everyone again. Nothing while the card is edited.
   *
   * @param key - A chip's key, Not assigned's, or null for everyone
   * @param said - Whether the picker's status says what it shows now, after a press there
   */
  private _setOnly(key: string | null, said = false): void {
    if (this._isBeingEdited || !this._wantsOnly) return;
    if (key === this._only) return;
    this._only = key;
    if (said) this._onlyStatus = this._onlyStatusText();
    if (this._configFingerprint !== null) {
      ViewChoice.writeOnlyChoice(this._configFingerprint, key ?? undefined);
    }
    this._announceHiddenCalendars([...this._hiddenCalendars], this._hiddenMatchesStorage);
    Logger.debug(key === null ? 'Showed everyone' : `Showed only ${key}`);
    this._onlyChanged();
  }

  /** What Only's status region says of what it shows now: "Only Anna shown.", "Everyone shown." */
  private _onlyStatusText(): string {
    const translations = Localize.getTranslations(this.effectiveLanguage);
    const legend = this._legend();
    const name = legend ? Legend.onlyChosenName(legend) : undefined;
    return name === undefined
      ? translations.everyoneShown
      : translations.onlyStatus.replace('{name}', name);
  }

  /** Redraws for a change of Only, which changes what search and every surface show. */
  private _onlyChanged(): void {
    this._search?.visibilityChanged();
    this.requestUpdate();
  }

  /**
   * Takes up what Only shows from another card or tab with this configuration.
   *
   * @param only - What it shows there, or null for everyone
   */
  private _adoptOnly(only: string | null): void {
    if (only === this._only) return;
    this._only = only;
    this._onlyStatus = '';
    this._onlyChanged();
  }

  /**
   * Tells every other card with this configuration which calendars it hides now. They share
   * the remembered set, and take this one up at once (`_handleLegendChanged`).
   *
   * @param hidden - Entity ids of the calendars hidden now
   * @param stored - Whether `localStorage` took the change
   */
  private _announceHiddenCalendars(hidden: string[], stored: boolean): void {
    if (this._configFingerprint === null) return;
    const change: Legend.LegendChange = {
      fingerprint: this._configFingerprint,
      hidden,
      only: this._only,
      stored,
      ...(this._todoSetup.lists.length > 0 && { listsStored: this._listsMatchStorage }),
      source: this,
    };
    window.dispatchEvent(new CustomEvent(Legend.LEGEND_CHANGED_EVENT, { detail: change }));
  }

  /**
   * Under `legend: chips`, scrolls the chips in a strip when they do not all fit in the heading
   * row but three of them do, folds them into the filter button below that, and, after a resize,
   * draws them again once they fit.
   *
   * Reads the chips the last render drew, laid out: their natural width against the room the
   * month, which keeps the room of its widest name in full, and the arrows leave them
   * (`_legendChipsRoom`), and the first three chips' widths (`ToolbarFold.chipStripPlan`). Chips
   * that fit are drawn as they always were. Chips that overflow while three complete ones fit
   * the strip scroll in it, beside the filter button (`chip-strip.ts`), for what they were drawn
   * with. Below that, the card remembers what they were drawn with and the card width from
   * which they would fit, or scroll, by a small margin, and draws exactly the `menu` layout
   * instead until the card is that wide, or the calendars, their names, the language, the view,
   * the fonts, the navigation or the title size change. Then the chips are drawn again and
   * measured again. An unfold that still does not fit folds again from a wider width, so the two
   * cannot alternate. The strip reads the same numbers whichever form is drawn, so it cannot
   * alternate with the chips either. Never a part of the chips without a strip, so the card never
   * shows a filter that seems to list every calendar and does not.
   *
   * After a render (`updated`) this only folds, at the width the legend was last judged at,
   * and before anything is painted, so a card that cannot fit its chips never shows them cut
   * off. Anything a width change decides waits for the pass a frame after the resize
   * (`_scheduleLegendFit`): a fold or an unfold changes the card's height, which must not
   * happen while the browser is delivering resize observations.
   *
   * Only ever reads layout that exists. Without it — a card not laid out yet, a section folded
   * away, or a test environment with no layout engine — every box is empty, and nothing is
   * concluded.
   *
   * @param mayUnfold - Whether the card width may move, which can draw the chips again
   */
  private _syncLegendFit(mayUnfold = true): void {
    if (!this.isConnected || !this._wantsLegendChips) return;
    this._watchToolbarFonts();

    // In the card's own pixels: at full size it is first judged while its window still grows, when
    // the row's padding would leave the chips no room.
    const widthOf = RowFit.widthsIn(this);
    const cardWidth = widthOf(this);
    if (cardWidth <= 0) return;
    // The To-dos view draws no chips, only the filter's button (backlog item 708): they are judged
    // on the calendar's heading row alone, a frame after the card returns to it (`_showTodos`).
    if (this._showsTodos) return;
    if (mayUnfold || this._legendWidthPx === null) {
      this._legendWidthPx = cardWidth;
    } else if (Math.abs(cardWidth - this._legendWidthPx) > 0.5) {
      // A width the legend has not been judged at is a resize, and this render may be running
      // inside the browser's delivery of it: the pass a frame later decides.
      this._scheduleLegendFit();
      return;
    }

    const lane = this.renderRoot.querySelector<HTMLElement>('.toolbar-legend:not([data-motion])');
    const chips = lane?.querySelector<HTMLElement>('.legend-chips');
    if (!lane || !chips) {
      // Folded: draw the chips again if the card is now wide enough for them.
      const drawnFolded = this.renderRoot.querySelector('.legend-button') !== null;
      if (mayUnfold && drawnFolded && this._legend()?.folded === false) {
        this._legendUnfoldedAtPx = cardWidth;
        this.requestUpdate();
      }
      return;
    }

    const needed = widthOf(chips);
    const available = this._legendChipsRoom(lane, widthOf);
    if (needed <= 0 || available === null) {
      ChipStrip.syncStripEdges(lane);
      return;
    }
    // A strip's room is read off the strip, whose gaps are wider; the plan reasons from the room
    // chips that fit have, so it reads the same whichever form is drawn.
    const scrolling = lane.classList.contains('scrolls');
    const fitRoom = scrolling ? ToolbarFold.fitRoomFromStrip(available) : available;
    if (!scrolling && needed <= fitRoom + 0.5) {
      // Chips that fit, drawn as they always were: nothing else is read.
      this._legendUnfoldedAtPx = null;
      ChipStrip.syncStripEdges(lane);
      return;
    }
    const plan = ToolbarFold.chipStripPlan({
      neededPx: needed,
      fitRoomPx: fitRoom,
      firstChipsPx: [...chips.children].slice(0, 3).map(widthOf),
      chipGapPx: parseFloat(getComputedStyle(chips).columnGap) || 0,
    });
    if (plan.mode === 'scroll' && scrolling) {
      // A strip drawn for these chips and still right: nothing to change, nothing more to read.
      this._legendUnfoldedAtPx = null;
      ChipStrip.syncStripEdges(lane);
      return;
    }

    const legend = this._legend();
    if (!legend) return;
    const signature = this._legendSignature(Legend.legendItems(legend));

    if (plan.mode !== 'fold') {
      this._legendUnfoldedAtPx = null;
      const strip = plan.mode === 'scroll' ? signature : null;
      if (this._legendStrip !== strip) {
        this._legendStrip = strip;
        Logger.debug(
          strip ? `Legend chips need ${Math.ceil(needed)}px; they scroll` : 'Legend chips fit',
        );
        this.requestUpdate();
      }
      ChipStrip.syncStripEdges(lane);
      return;
    }

    const fitsFrom = Math.ceil(cardWidth + plan.shortPx) + Constants.UI.LEGEND_UNFOLD_MARGIN;
    this._legendWidthPx = cardWidth;
    this._legendFold = {
      signature,
      unfoldAtPx: Math.max(fitsFrom, (this._legendUnfoldedAtPx ?? 0) + 1),
    };
    this._legendUnfoldedAtPx = null;
    Logger.debug(
      `Legend chips need ${Math.ceil(needed)}px of ${Math.floor(fitRoom)}px; folded until ` +
        `${this._legendFold.unfoldAtPx}px`,
    );
    this.requestUpdate();
  }

  /**
   * The room the heading row leaves the legend's chips, in CSS pixels, in the form drawn: the row
   * less every month in full, which the month keeps the room of while the chips show, and the
   * arrows, with a gap on either side of the chips, and less the chips' box's own padding, which
   * its negative margins give back, all of it but a strip's end gutter. Read from the month's hidden copy and the arrows' group rather than from
   * the chips' box, which never shrinks below nothing: a month and arrows that already overflow
   * the row would otherwise read as no room at all, and say nothing about how much wider the card
   * must be. The same answer whichever layout is drawn. Negative while they overflow.
   *
   * @param lane - The chips' box
   * @param widthOf - Reads a width in the card's own pixels
   * @returns The room, or null without layout
   */
  private _legendChipsRoom(lane: HTMLElement, widthOf: (part: Element) => number): number | null {
    const row = lane.parentElement;
    const probe = row?.querySelector<HTMLElement>('.toolbar-month-probe');
    if (!row || !probe) return null;
    const rowWidth = widthOf(row);
    const month = widthOf(probe);
    if (rowWidth <= 0 || month <= 0) return null;

    const rowStyle = getComputedStyle(row);
    const laneStyle = getComputedStyle(lane);
    const px = (value: string): number => parseFloat(value) || 0;
    const navigation = row.querySelector<HTMLElement>('.date-navigation');
    // The month's own margin pulls it back over the row's padding, as drawn.
    const monthBox = row.querySelector<HTMLElement>('.toolbar-month');
    const monthMargin = monthBox ? px(getComputedStyle(monthBox).marginInlineStart) : 0;
    return (
      rowWidth -
      px(rowStyle.paddingLeft) -
      px(rowStyle.paddingRight) -
      (month + monthMargin) -
      (navigation ? widthOf(navigation) : 0) -
      2 * px(rowStyle.columnGap) -
      px(laneStyle.paddingLeft) -
      px(laneStyle.paddingRight) -
      // A strip's line in forced colors takes its width from the padding beside it, so the two
      // together read the same whether it is drawn or not.
      px(laneStyle.borderLeftWidth) -
      px(laneStyle.borderRightWidth) -
      px(laneStyle.marginLeft) -
      px(laneStyle.marginRight)
    );
  }

  /**
   * Runs `_syncLegendFit` in the next frame, once per frame, for a card whose width moved.
   */
  private _scheduleLegendFit(): void {
    if (!this._wantsLegendChips || this._legendFitRaf !== null) return;
    this._legendFitRaf = requestAnimationFrame(() => {
      this._legendFitRaf = null;
      this._syncLegendFit();
    });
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
    if (!unnamedButtonsReported.has(icon)) {
      unnamedButtonsReported.add(icon);
      Logger.debug(`Toolbar button ${icon} has no name; screen readers hear "${words}"`);
    }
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
   * through here wherever an update reads focus: before the render, and in `_syncMonthFocus`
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
   * The part of the dock that holds focus, where one does: `◧`, or the sidebar.
   *
   * @returns The part, or null
   */
  private _focusedDockPart(): 'button' | 'sidebar' | null {
    const active = this._focusedInCard();
    if (!(active instanceof HTMLElement)) return null;
    if (active.classList.contains('todos-button')) return 'button';
    return active.closest('.todo-sidebar') ? 'sidebar' : null;
  }

  /**
   * Hands focus on where the render just made took away the dock's part that held it (spec §6.2,
   * §9.1): the first start control left, else the switcher's pressed segment, else the collapsed
   * switcher's pill, else the card itself, so a keyboard is not dropped at the start of the page.
   * A handoff into the To-dos view has put focus on its pane's title already.
   */
  private _handFocusFromDock(): void {
    const before = this._dockFocusBefore;
    this._dockFocusBefore = null;
    if (before === null) return;
    const active = this._focusedInCard();
    if (active !== null && active !== this.renderRoot.querySelector('ha-card')) return;
    const root = this.renderRoot;
    const target =
      root.querySelector<HTMLElement>('.toolbar-start > button') ??
      root.querySelector<HTMLElement>('.view-switcher-segment[aria-pressed="true"]') ??
      root.querySelector<HTMLElement>('.view-switcher-pill') ??
      root.querySelector<HTMLElement>('ha-card');
    target?.focus({ preventScroll: true });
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

  /**
   * Forgets the chip the filter's button took focus from once focus moves on from the button, so
   * focus that comes back to it before a render unfolds the chips to the first chip. A button the
   * render removes moves focus nowhere, so it keeps the chip (backlog item 670).
   *
   * @param event - The focus leaving an element in the card
   */
  private readonly _forgetFoldedChip = (event: FocusEvent): void => {
    const from = event.composedPath()[0];
    if (
      event.relatedTarget !== null &&
      from instanceof HTMLElement &&
      from.classList.contains('legend-button')
    ) {
      this._chipFoldedFrom = null;
    }
  };

  /**
   * The part of the legend holding focus: a chip, by its calendar's id, or the filter's button.
   * Focus anywhere else forgets which chip the button took focus from.
   *
   * @returns The part, or null where focus is elsewhere
   */
  private _focusedLegendPart(): { chip: string } | 'button' | null {
    const active = this._focusedInCard();
    if (active instanceof HTMLElement && active.classList.contains('legend-chip')) {
      return { chip: active.dataset.calendar ?? '' };
    }
    if (active instanceof HTMLElement && active.classList.contains('legend-button')) {
      return 'button';
    }
    this._chipFoldedFrom = null;
    return null;
  }

  /**
   * Hands focus across where the render just made folded the legend's chips into the filter's
   * button, or unfolded them, while one held it: a chip's to the button, and the button's back to
   * the chip it came from, else the first chip, so a keyboard is not dropped at the start of the
   * page (backlog item 670); a button drawn again elsewhere takes it back. Focus that survived
   * the render is left alone.
   */
  private _handFocusFromChips(): void {
    const before = this._chipFocusBefore;
    this._chipFocusBefore = null;
    if (before === null) return;
    const root = this.renderRoot;
    const active = this._focusedInCard();
    if (active !== null && active !== root.querySelector('ha-card')) return;
    if (before === 'button') {
      // A button drawn again in another place, as the To-dos view's moves between the filter's
      // place and its room (backlog item 708), takes focus back.
      const redrawn = root.querySelector<HTMLElement>('.legend-button');
      if (redrawn !== null) {
        redrawn.focus({ preventScroll: true });
        return;
      }
      const chips = [
        ...root.querySelectorAll<HTMLElement>('.toolbar-legend:not([data-motion]) .legend-chip'),
      ];
      const target =
        chips.find((chip) => chip.dataset.calendar === this._chipFoldedFrom) ?? chips[0];
      this._chipFoldedFrom = null;
      target?.focus({ preventScroll: true });
      return;
    }
    if (root.querySelector('.toolbar-legend:not([data-motion]) .legend-chip') !== null) return;
    const button = root.querySelector<HTMLElement>('.legend-button');
    if (button === null) return;
    this._chipFoldedFrom = before.chip;
    button.focus({ preventScroll: true });
  }

  /**
   * The view switcher's form holding focus: one of its segments, or the button it collapses into.
   *
   * @returns The form, or null where focus is elsewhere
   */
  private _focusedSwitcherForm(): 'segment' | 'pill' | null {
    const active = this._focusedInCard();
    if (!(active instanceof HTMLElement)) return null;
    if (active.classList.contains('view-switcher-segment')) return 'segment';
    if (active.classList.contains('view-switcher-pill')) return 'pill';
    return null;
  }

  /**
   * Hands focus across where the render just made swapped the switcher's forms while one held
   * it: a segment's to the button it collapsed into, the button's to the selected segment, so a
   * keyboard is not dropped at the start of the page.
   */
  private _handFocusAcrossSwitcher(): void {
    const before = this._switcherFocusBefore;
    this._switcherFocusBefore = null;
    if (before === null || this._focusedSwitcherForm() !== null) return;
    const target =
      before === 'segment'
        ? this.renderRoot.querySelector<HTMLElement>('.view-switcher-pill')
        : this.renderRoot.querySelector<HTMLElement>('.view-switcher-segment.selected');
    target?.focus({ preventScroll: true });
  }

  /**
   * Whether an open menu of the collapsed switcher still has its button after the coming render.
   *
   * @returns False where the switcher draws its segments again or goes, the card is hidden or
   *   editing makes the switcher inert, and where the pill beside To-dos returns to the layout
   */
  private _layoutMenuMayStayOpen(): boolean {
    if (this.hidden || (this._isBeingEdited && !this._previewCanSwitch)) return false;
    const switcher = this._headerToolbar().viewSwitcher;
    return switcher?.collapsed === true && switcher.selected !== 'todos';
  }

  //-----------------------------------------------------------------------------
  // VIEW SWITCHER
  //-----------------------------------------------------------------------------

  /**
   * Whether the configuration asks for the view switcher, offering two layouts or more. The card
   * then draws it at every width (`_viewSwitcher`).
   */
  private get _wantsViewSwitcher(): boolean {
    return this._switcherEntries.length > 0;
  }

  /** What the switcher draws: its layouts, and To-dos on a card that offers them. */
  private get _switcherEntries(): ReadonlyArray<Types.SwitcherEntry> {
    return Config.switcherEntries(this.config, this._viewerSetup);
  }

  /**
   * The card's setup as this viewer meets it: its own, but with the To-dos view out of reach where
   * the viewer's conditions hide every list, as on a card that does not offer it (backlog item 671).
   * Read only for what the viewer can reach; what the card stores and filters reads its own setup.
   */
  private get _viewerSetup(): TodoConfig.TodoSetup {
    const setup = this._todoSetup;
    if (!setup.reachable || this._listsShown) return setup;
    if (this._unreachableSetup?.from !== setup) {
      this._unreachableSetup = { from: setup, setup: { ...setup, reachable: false } };
    }
    return this._unreachableSetup.setup;
  }

  /**
   * The views the switcher offers: `view` and those `view_switcher_layouts` names, in `VIEWS`
   * order (`Config.switcherOffers`). Empty without a switcher, and where that would offer one
   * layout alone.
   */
  private get _switcherViews(): ReadonlyArray<Types.EffectiveView> {
    return Config.switcherOffers(this.config);
  }

  /**
   * The view switcher, when the card asks for one.
   *
   * It offers `view` and the views `view_switcher_layouts` names (`_switcherViews`), every one of
   * them pressable at any width, and marks the layout drawn (`effectiveView`): where the card is
   * too narrow for the layout asked for and the list draws in its place, List is marked, so the
   * bar never says one layout while another draws (backlog item 663). The layout asked for stays
   * pressable, and comes back by itself once there is room. Where the switcher does not offer the
   * list, it marks the layout asked for, as it has no segment for what draws. The switcher never
   * hides a layout and never strands one that fits: a card offering Columns and Month alone still
   * reaches Month on a phone, and comes back to Columns from it. While the card is being edited it
   * marks the layout the preview draws.
   *
   * @returns Switcher description for the wrapper, or undefined for none
   */
  private _viewSwitcher(): Toolbar.ViewSwitcher | undefined {
    if (!this._wantsViewSwitcher) return undefined;

    const translations = Localize.getTranslations(this.effectiveLanguage);
    const views = this._switcherEntries.map((view) => ({
      view,
      label: translations[view === 'todos' ? 'viewTodos' : Toolbar.VIEW_LABEL_KEYS[view]],
    }));

    const asked = this._isBeingEdited ? this._previewLayout : this.requestedView;
    const drawn = this.effectiveView;
    const layout = drawn !== asked && this._switcherViews.includes(drawn) ? drawn : asked;
    const current = views.find((option) => option.view === layout)?.label ?? '';
    return {
      views,
      selected: this._showsTodos ? 'todos' : layout,
      layout,
      swipeFrom: !this._showsTodos && layout !== asked ? asked : undefined,
      name: translations.layout,
      currentName: translations.layoutCurrent.replace('{view}', () => current),
      inert: this._isBeingEdited && !this._previewCanSwitch,
      onSelect: (view, side) => this._chooseView(view, side),
      onReturn: (side) => this._chooseView(layout, side, true),
    };
  }

  /**
   * Shows another view on this device, and remembers it there.
   *
   * A pick is fitted by `resolveColumnFitIfPicked`, which draws the list where the card is too
   * narrow for the view; the switcher then marks List, which draws, and the pick is drawn once
   * there is room (backlog item 663). Pressing List there makes the list the choice, which on a
   * card whose `view` is List is the way back to it, from the To-dos view too. The collapsed
   * pill's press back from To-dos (`returning`) only returns to the calendar and keeps the pick,
   * since the pill shows the list without naming it as a choice.
   *
   * The date in view comes along (`_dateInView`, `_openOnDate`) whenever the drawn layout changes,
   * and from home with nothing selected the next view opens on its own home. Every view draws from
   * one load, as far as the longest view the card can show, and a page's load holds the weeks of
   * the month its day falls in, so a switch fetches nothing unless it carries a day to a page no
   * load has named yet, as a day selected on a narrow month at home does.
   *
   * @param view - The view picked
   * @param side - Where its horizontal segment sits, absent on a menu pick
   * @param returning - True for the collapsed pill's press back from To-dos, which picks nothing
   */
  private _chooseView(view: Types.SwitcherEntry, side?: SwitchSide, returning = false): void {
    if (this._isBeingEdited) {
      if (this._previewCanSwitch && this._switcherEntries.includes(view)) {
        this._setPreviewChoice(view);
        return;
      }
      Logger.debug('Not switching views while the card is being edited');
      return;
    }
    // To-dos, or a layout from the To-dos view, switches the body; a layout then goes on to be
    // chosen as ever, the one already asked for included. The body arrives once (`_showTodos`);
    // the layout does not animate on top of it.
    const fromTodos = this._todosShown;
    const dockWas = this._drawsSidebar;
    if (view === 'todos' || this._todosShown) {
      if (!this._switcherEntries.includes(view)) return;
      this._showTodos(view === 'todos', undefined, side);
      if (view === 'todos') return;
    }
    if (!this._switcherViews.includes(view)) return;
    // The collapsed pill's press back from To-dos onto the list standing in for the layout asked
    // for: the calendar is back, and the pick stays for when there is room (backlog item 663).
    // The pill shows the layout drawn, so its press names the list, not a new pick; the List
    // segment of a switcher that has room for one is a pick, from To-dos as anywhere.
    if (returning && view === this._effectiveView && view !== this.requestedView) return;

    const choice = view === this.config.view ? null : view;
    if (this._configFingerprint !== null) {
      ViewChoice.writeViewChoice(this._configFingerprint, choice ?? undefined);
    }
    if (choice === this._viewChoice && view === this._effectiveView) return;

    // Read before the view changes: each view names the date in view its own way.
    const now = new Date();
    const headingDay = this._canCarryHeadingDay()
      ? this._headingDayOnPage(this._pageRequested, now)
      : null;
    const carried = headingDay ?? this._dateInView(now);
    const before = this._effectiveView;
    const columnsBefore = this._columnCount;

    this._clearExpiredHeadingAnchor(now);
    this._viewChoice = choice;
    const fit = ViewConfig.resolveColumnFitIfPicked(
      this.requestedView,
      this._fitConfig,
      this._measuredWidthPx,
    );
    Logger.debug(`Switched to ${view}, drawn as ${fit.view}/${fit.columns}`);
    this._effectiveView = fit.view;
    this._columnCount = fit.columns;
    // The sidebar may change the fit. Open the carried date only in the layout that will draw it.
    this._reconcileDock(true);
    if (this._effectiveView !== before) {
      this._headingSelection = null;
      this._openOnDate(carried);
      if (headingDay !== null) this._keepHeadingDay(headingDay);
    } else if (this._columnCount !== columnsBefore) this._refitPage();
    if (this._effectiveView !== before && !fromTodos) this._queueBodyArrival(side, dockWas);
    this.requestUpdate();
  }

  /**
   * The date in view, which a view switch carries to the next view: on a month the day selected
   * on the page asked for, else that page's own (`_monthOwnDay`: today where its month holds it,
   * else its 1st); on any other view its page's first day, in time order whichever way a list
   * reads, so List, Columns and Grid switch among themselves on the same days. At home it is the
   * day selected, or the day a switch carried there (`_carriedDay`), and otherwise null, where the
   * next view opens on its own home. A page of the weekly windows that a switch or a change of
   * width opened around a day keeps that day too, so a round trip comes back to it.
   *
   * @param now - The current moment
   * @returns The day, at local midnight, or null
   */
  private _dateInView(now: Date = new Date()): Date | null {
    const page = this._pageRequested;
    if (this.effectiveView === 'month') {
      const selected = MonthDay.selectionOnPage(
        this._monthSelection,
        page,
        this._monthRowsStart(page, now),
        now,
        this._monthPageDays,
      );
      if (selected !== null) return selected;
      return page === null ? null : this._monthOwnDay(page, now);
    }
    if (
      this._carriedDay !== null &&
      (page !== null || !this._headingSelection || this._headingDayOnPage(page, now) !== null)
    ) {
      return Paging.pageStart(this._carriedDay);
    }
    return page === null ? null : Paging.pageStart(page);
  }

  /**
   * Opens the view on screen on a day another view carried (`_dateInView`), or on its own home
   * for none. A month opens on the weeks of the month holding the day, with the day selected,
   * listed where the month is narrow and kept where it is wide, and its cell the tab stop either
   * way. Any other view opens on the page starting that day, or on a layout that pages through
   * weeks on the page of its week's window that holds it. A page that draws what home does is
   * home (`_goToPage`), which keeps the day for the next switch (`_carriedDay`).
   *
   * The day is kept as a date, never as today's token, since the page it came from stays on its
   * dates at midnight.
   *
   * @param day - The day carried, or null
   */
  private _openOnDate(day: Date | null): void {
    this._monthSelection = null;
    this._monthFocusDay = null;
    this._carriedDay = null;
    this._goToPage(
      day !== null && this._pagesByWeek
        ? Paging.weekPageStart(day, this._weekWindow(), this._weekColumns, this._firstDayOfWeek)
        : day,
    );
    if (day === null) return;
    const key = Paging.pageKey(day);
    if (this.effectiveView === 'month') {
      // An ordinary layout switch carries its page's calendar date, not a Today selection.
      this._monthSelection = { page: this._pageRequested, day: key };
      this._monthFocusDay = key;
    } else if (this._pageRequested !== key) {
      this._carriedDay = key;
    }
  }

  private _keepHeadingDay(day: Date): void {
    this._headingSelection = MonthDay.monthSelectionOf(day, this._pageRequested);
    if (this._pageRequested === null && this._headingSelection.day === MonthDay.SELECTED_TODAY) {
      this._carriedDay = null;
    }
    if (this.effectiveView === 'month') {
      this._monthSelection = null;
      this._monthFocusDay = null;
    }
  }

  /** Before changing the fit, discard a heading anchor that already fell off the home page. */
  private _clearExpiredHeadingAnchor(now?: Date): void {
    if (
      this._pageRequested === null &&
      this._carriedDay !== null &&
      this._headingSelection &&
      this._headingDayOnPage(null, now ?? new Date()) === null
    ) {
      this._carriedDay = null;
      this._headingSelection = null;
    }
  }

  /** Choosing Today at home does not override the next layout's own home. */
  private _canCarryHeadingDay(): boolean {
    return !(
      this._pageRequested === null && this._headingSelection?.day === MonthDay.SELECTED_TODAY
    );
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
   * Whether the card has something a reset could ever undo: the date navigation, the view
   * switcher, the legend or an `expand` action. Decided by the configuration alone, never by
   * what the card shows, so neither the reset button nor a `reset` action comes and goes.
   */
  private get _hasResettable(): boolean {
    return (
      this._wantsNavigation ||
      this._wantsViewSwitcher ||
      this._wantsLegend ||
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
   * against how the configuration starts it (`_legendDiffersFromStart`), or a compact card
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
      this._pageRequested !== null ||
      this._viewChoiceShows ||
      this._legendDiffersFromStart ||
      this._onlyActive !== null ||
      this._todosDiffer ||
      (this._todosShown && !!this._todos?.chrome?.(this._todoHost).sortDiffers) ||
      // A held width can be cleared even while a narrow card has no divider.
      this._storedSidebarWidth !== undefined ||
      (this.isExpanded && this.hasCompactModeLimits()) ||
      this._monthSelectionAway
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
            this.effectiveView,
            width,
            undefined,
            true,
            (px) => this._layoutRoomy(this.effectiveView, px),
            this._configuredSidebarWidth(width, this.effectiveView),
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
   * Whether a layout picked with the switcher is held: one other than `view` (`_chooseView`
   * never stores `view` itself). It counts whatever it draws, since the pick is held, so a pick
   * the card is too narrow for, drawn as the same list the configuration draws there too, is
   * still something a reset undoes: the layout asked for goes back to `view`.
   */
  private get _viewChoiceShows(): boolean {
    return this._viewChoice !== null;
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
    // What the days were, to fade them in where Reset brings back another layout, page or body.
    const was = {
      view: this._effectiveView,
      page: this._pageRequested,
      todos: this._todosShown,
      dock: this._drawsSidebar,
      sidebar: this._drawsSidebar && this._todos?.chrome?.(this._todoHost).sidebarDiffers,
    };
    if (this._configFingerprint !== null) {
      this._hiddenMatchesStorage = ViewChoice.forgetChoice(this._configFingerprint);
      // The to-do choices go with it: the body, sidebar, hidden lists and list sort orders.
      if (this._todoSetup.kind !== 'none') {
        TodoChoice.writeTodoChoice(this._configFingerprint, null);
      }
    }
    if (this._todoSetup.kind !== 'none') {
      this._sidebarResize?.cancel();
      if (this._storedSidebarWidth !== undefined || this._sidebarWidthTimer !== undefined) {
        clearTimeout(this._sidebarWidthTimer);
        this._sidebarWidthTimer = this._storedSidebarWidth = undefined;
        this._saveSidebarWidth();
      }
      const shows = this._todoSetup.kind === 'todo-only' || this._todoSetup.startsOnTodos;
      // Reset switches the body as a press would, the height held or released with it (spec §7.9).
      if (shows && !this._todosShown) this._holdTodoHeight();
      if (!shows) {
        this._todoHold = null;
        this._todoCold = false;
      }
      this._todosShown = shows;
      this._storedSidebar = undefined;
      // The author's mode, held, so neither the opener's nor a write storage refused brings back
      // the one Reset took away.
      this._heldSidebarMode = this._todoSetup.sidebarMode;
      this._heldSidebarList = null;
      this._sidebarDecided = false;
      // The sidebar's mode starts over with it, the author's again (spec §6.3).
      this._todoSurfaces.get('sidebar')?.dispose();
      this._todoSurfaces.delete('sidebar');
      this._todoSurfaces.get('view')?.resetSorts?.();
    }

    if (this._viewChoice !== null) {
      this._viewChoice = null;
      const fit = ViewConfig.resolveColumnFitIfPicked(
        this.requestedView,
        this._fitConfig,
        this._measuredWidthPx,
      );
      this._effectiveView = fit.view;
      this._columnCount = fit.columns;
    }
    // After the pick goes, so the dock is decided for the layout Reset brings back, and that
    // layout fitted to the width the dock leaves it (spec §6.2).
    if (this._todoSetup.kind !== 'none') this._reconcileDock();

    const start = [...this._startHiddenCalendars(), ...this._startHiddenLists()];
    // Only goes with the chips' choices (backlog item 823), which `forgetChoice` forgot.
    const leftOnly = this._only !== null;
    this._only = null;
    this._onlyStatus = '';
    if (leftOnly || !sameCalendars(this._hiddenCalendars, start)) {
      this._hiddenCalendars = start.length > 0 ? new Set(start) : NO_HIDDEN_CALENDARS;
      this._announceHiddenCalendars(start, this._hiddenMatchesStorage);
    }
    if (leftOnly) this._search?.visibilityChanged();

    this.isExpanded = false;
    this._headingSelection = null;
    this._monthSelection = null;
    this._monthFocusDay = null;
    this._carriedDay = null;
    this._goToPage(null);
    // Reset switches the body without the motion a press makes, so the body it draws anew fades
    // in here: another body, or the calendar on another layout or page. The calendars it shows
    // again alone do not.
    if (
      this._todosShown !== was.todos ||
      (!this._todosShown &&
        (this._effectiveView !== was.view ||
          this._pageRequested !== was.page ||
          this._drawsSidebar !== was.dock ||
          was.sidebar))
    ) {
      this._queueBodyArrival(
        undefined,
        this._todosShown || was.todos || was.sidebar ? undefined : was.dock,
      );
    }
    // The check belongs to the button; a card reset by its action alone has none to show it.
    if (this._wantsReset) this._confirmReset();
    this.requestUpdate();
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
