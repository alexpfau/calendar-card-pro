/**
 * Loads `todos.js`, the card's third bundle, for a card with a to-do list (spec §20.1).
 *
 * The URL is computed beside the card's own at run time, as the editor's is (`editor-url.ts`), so
 * no emitted file imports another and HACS's `?hacstag=` cannot make the card evaluate twice; the
 * card's query is copied on, so the file is fetched afresh whenever the card is. One load per
 * module URL and kit version: a dev and a production card on one page never share an install. A
 * module of another card version or kit version is refused, not warned about. A card without lists
 * never calls this.
 */

import { type TemplateResult, css, html, nothing, svg } from 'lit';
import { Directive, directive } from 'lit/directive.js';
import { classMap } from 'lit/directives/class-map.js';
import { repeat } from 'lit/directives/repeat.js';
import { styleMap } from 'lit/directives/style-map.js';

import { supportsColorMix } from './color-mix';
import { entityColors } from './entity-colors';
import * as EventUtils from './events';
import { formatTime, isolateClockReadings } from './format';
import * as Helpers from './helpers';
import { linkPlainText, linkText } from './links';
import * as Logger from './logger';
import { dayTime, monthHeading } from './paging';
import { foldText } from './search';
import { arriveFrom, switchSide } from './switch-motion';
import { dashboardDirection, languageMark } from './text-direction';
import { titleDirection } from './title-words';
import * as Zone from './zone';
import { UI, VERSION } from '../config/constants';
import type * as Types from '../config/types';
import { resolveAvatar } from '../rendering/avatar-shape';
import { ChipStrip } from '../rendering/chip-strip';
import { choiceStyles, renderChoice } from '../rendering/choice-menu';
import { renderDateField, renderTimeField } from '../rendering/date-field';
import { fadeEdges, measureEdges } from '../rendering/edge-fade';
import * as Leaves from '../rendering/leaves';
import { closeMenu, closeMenus, closeOnPressOutside, pressMenuButton } from '../rendering/menu';
import { holdPicture, renderPicture } from '../rendering/picture';
import {
  KIT_VERSION,
  type LaneLabel,
  type TodoKit,
  type TodoListLabel,
  type TodoModule,
  type TodoRuntime,
} from '../todos/kit';
import { keyFingerprint, todoLanguageTable } from '../translations/card-language-files';
import { intlLocales } from '../translations/intl-locales';
import { getTranslations } from '../translations/localize';

/**
 * The URL of `todos.js` beside the card, with the card's query.
 *
 * @param cardUrl - The card module's own URL (`import.meta.url`)
 * @returns The URL
 */
export function todosModuleUrl(cardUrl: string): string {
  const url = new URL('./todos-dev.js', cardUrl);
  url.search = new URL(cardUrl).search;
  return url.href;
}

/**
 * A to-do list's label, as the card draws a calendar's before an event's title.
 *
 * Resolved by `EventUtils.resolveLabelParts` itself, the list standing in as the entry: every
 * reader there takes the matched entry before the card's `entities`, so the list's own members
 * answer and nothing else is consulted. One resolver means a list's `home-assistant` follows the
 * list's icon, a `person.…` id that person's picture, and `label_type` overrides the shape, exactly
 * as on a calendar. Rendered at the caller's render, never cached, so a new picture or icon in
 * Home Assistant shows on the next update, as an event's does.
 *
 * @param list - The list's label members
 * @param entityId - The list
 * @param hass - Home Assistant, which holds the icon and the picture
 * @param omit - The label a lane's header draws alone, which an item in that lane leaves out
 * @returns The parts in a `.todo-label`, or `nothing`
 */
export function todoListLabel(
  list: TodoListLabel,
  entityId: string,
  hass: Types.Hass | undefined,
  omit?: LaneLabel,
): TemplateResult | typeof nothing {
  const parts = todoListLabelParts(list, entityId, hass);
  if (parts.length === 0) return nothing;
  // The lane rule events follow (`Presentation.withoutLaneLabel`): only a single label drawn the
  // way the header draws it is left out, so a list labeled otherwise than its lane still says so.
  if (
    omit !== undefined &&
    parts.length === 1 &&
    parts[0].value === omit.value &&
    Helpers.resolveLabelType(parts[0].value, parts[0].type) === omit.type
  ) {
    return nothing;
  }
  // Words that read against the dashboard say so, for a box that cuts them to cut their own end.
  const own = parts.length === 1 ? titleDirection(drawnWords(parts[0])) : undefined;
  const reads = own !== undefined && own !== (dashboardDirection(hass) ?? own) ? own : nothing;
  return html`<span class="todo-label" aria-hidden="true" data-reads=${reads}
    >${parts.map((part) =>
      Leaves.renderLabel(part.value, part.iconColor, part.type, part.alt ?? '', part.person),
    )}</span
  >`;
}

/** What a label part draws as words, a tag's among them; empty for an icon or a picture. */
const drawnWords = ({ value, type }: Types.ResolvedLabel): string =>
  ['icon', 'image'].includes(Helpers.resolveLabelType(value, type)) ? '' : value;

/**
 * A list's label parts as the card resolves a calendar's, those that draw nothing left out: what
 * {@link todoListLabel} draws, and what a lane of the list's own heads itself with
 * (`rendering/lanes.ts` › `laneHeads`).
 *
 * @param list - The list's label members
 * @param entityId - The entity `home-assistant` reads its icon from: the list, or its linked calendar
 * @param hass - Home Assistant, which holds the icon and the picture
 * @returns The parts, none where the list has no label to draw
 */
export function todoListLabelParts(
  list: TodoListLabel,
  entityId: string,
  hass: Types.Hass | null | undefined,
): Types.ResolvedLabel[] {
  if (list.label === undefined) return [];
  const entry = { entity: entityId, ...list } as Types.EntityConfig;
  const event = { _matchedConfig: entry } as Types.CalendarEventData;
  return EventUtils.resolveLabelParts(entityId, NO_CALENDARS, event, hass).filter(
    (part) => Helpers.resolveLabelType(part.value, part.type) !== 'none',
  );
}

/** The configuration the resolver is handed: never read, since the matched entry answers first. */
const NO_CALENDARS = { entities: [] } as unknown as Types.Config;

/**
 * The card's kit: its own Lit, logger, menu controller, text direction, strings and locale rule, which
 * `todos.js` draws and reports with. Only what the card already bundles, so the kit itself adds
 * no code to it but the references.
 */
const cardKit = (): TodoKit => ({
  lit: { html, svg, css, nothing, repeat, classMap, styleMap, directive, Directive },
  Logger,
  menu: {
    press: pressMenuButton,
    closeOnPressOutside,
    closeMenu,
    closeMenus,
    choice: renderChoice,
    choiceStyles,
  },
  dateField: renderDateField,
  timeField: renderTimeField,
  arriveFrom,
  switchSide,
  swipe: {
    distance: UI.SWIPE_MIN_DISTANCE,
    ratio: UI.SWIPE_MIN_SLOPE_RATIO,
    edge: UI.SWIPE_EDGE_GUARD,
  },
  strip: { make: (itemClass) => new ChipStrip(itemClass) },
  fade: { edges: fadeEdges, measure: measureEdges },
  avatarShape: resolveAvatar,
  languageMark,
  dashboardDirection,
  titleDirection,
  translations: getTranslations,
  todoLanguage: todoLanguageTable,
  keyFingerprint,
  linkText,
  linkPlainText,
  intlLocales,
  zone: Zone,
  formatTime,
  isolateClockReadings,
  dayTime,
  supportsColorMix,
  entityColors,
  label: todoListLabel,
  picture: renderPicture,
  holdPicture,
  search: { fold: foldText, monthHeading },
});

const loads = new Map<string, Promise<TodoRuntime>>();
/** How many loads of each URL and kit version have failed, which a retry's URL counts. */
const failures = new Map<string, number>();

/**
 * The runtime `todos.js` builds, loaded once per URL and kit version, however many cards ask.
 * A failed or refused load is forgotten, so the next card to ask tries again, under a URL of its
 * own (`todos_retry=N` after the card's query): WebKit, and older Chromium, keep a failed module
 * fetch for the page's life and refuse the same URL again without fetching it.
 *
 * @param url - From {@link todosModuleUrl}
 * @param load - How a module is fetched; a test passes its own
 * @param kit - What the module is installed with
 * @returns The runtime
 */
export function loadTodos(
  url: string,
  load = (href: string) => import(/* @vite-ignore */ href) as Promise<TodoModule>,
  kit = cardKit,
): Promise<TodoRuntime> {
  const key = `${url} ${KIT_VERSION}`;
  let runtime = loads.get(key);
  if (!runtime) {
    const tries = failures.get(key) ?? 0;
    const href = tries ? `${url}${url.includes('?') ? '&' : '?'}todos_retry=${tries}` : url;
    runtime = load(href).then((module) => {
      if (module.VERSION !== VERSION.CURRENT || module.KIT_VERSION !== KIT_VERSION) {
        throw new Error(`todos.js ${module.VERSION}/${module.KIT_VERSION} refused`);
      }
      return module.install(kit());
    });
    runtime.catch(() => {
      loads.delete(key);
      failures.set(key, tries + 1);
    });
    loads.set(key, runtime);
  }
  return runtime;
}
