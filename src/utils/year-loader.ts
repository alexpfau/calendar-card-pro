/**
 * Loads `year.js`, which holds the layout Year (`src/year/index.ts`), when a card first shows it:
 * once per page (`kit-file.ts`), and never before.
 */

import { css, html, nothing } from 'lit';
import { guard } from 'lit/directives/guard.js';
import { repeat } from 'lit/directives/repeat.js';
import { styleMap } from 'lit/directives/style-map.js';

import { calendarName } from './calendar-names';
import { ownSize } from './content-box';
import { addDays, fullDaySpan, getCalendarDayDiff, getLocalDateKey, reachesFullDay } from './dates';
import { entityColors, isAccentTextSentinel } from './entity-colors';
import {
  allDayOverAt,
  calendarEntityIds,
  dayPassesWeekFilter,
  entryOf,
  getCacheDuration,
  getEntityAccentColorWithOpacity,
  groupEventsByDay,
  keepWellFormedEvents,
  processEvents,
  resolveDaysOfWeek,
  resolveEntityLabel,
  retiresAllDay,
} from './events';
import { withoutPadding } from './events-room';
import { deepActiveElement } from './focus';
import { formatLasts } from './format';
import { resolveBannerRuns } from './grid';
import { PINNED_HEAD_HEIGHT_PROPERTY } from './head-pin';
import { isGlyphLabel, resolveLabelType } from './helpers';
import { KitFile } from './kit-file';
import { heldBy, sayHeld } from './label-names';
import { daysInMonth } from './month-day';
import { compareBars } from './month-layout';
import { isTint, weekTints } from './month-tints';
import { verticalScrollerOf } from './page-scroll';
import {
  monthChoiceLabel,
  monthHeading,
  monthHeadingMonth,
  monthHeadingParts,
  monthHeadingYear,
  rangeLabel,
  todayWord,
} from './paging';
import { focusOn } from './press-focus';
import { isRingTarget, ringTargetOf } from './search';
import { inLanguageDirection, languageMark } from './text-direction';
import { configEntryHidden, entryHidden } from './visibility';
import { getFirstDayOfWeek, getWeekendDays } from './week';
import { weekdayForms } from './weekday-forms';
import { WideForm } from './wide-line';
import * as Zone from './zone';
import { entryFiltered } from '../config/profiles';
import { WideEvents } from '../interaction/wide-events';
import * as Activation from '../rendering/activation';
import { drawAvatar, profileAvatar, profileById, resolveAvatar } from '../rendering/avatar';
import { FADE, fadeEdges } from '../rendering/edge-fade';
import { LANDING } from '../rendering/landing';
import { renderHiddenLabelNames, renderLabelRun } from '../rendering/leaves';
import { monthCellName, monthDayTitle } from '../rendering/month';
import { todayTileFill, todayTileInk } from '../rendering/month-marks';
import {
  buildEventPresentation,
  eventCountdown,
  lineNames,
  repeatedCountdowns,
} from '../rendering/presentation';
import { renderRowLock } from '../rendering/private-lock';
import { renderCalendarsHidden, renderCardContent } from '../rendering/render';
import { StepScroll, spansIn } from '../rendering/step-scroll';
import { PINNED_GROUND } from '../rendering/styles/pinned';
import { EVENT_WASH_HOVER, WASH_GROUND } from '../rendering/styles/wash';
import { keepsMouse, stopCardGesture } from '../rendering/toolbar';
import { graphemes } from '../todos/avatar';
import { LANGUAGE_FILE_TIMEOUT } from '../translations/language-file';
import { getTranslations } from '../translations/localize';
import type * as YearFile from '../year/index';

/**
 * What Year is handed: each import of its modules from a module the card runs, by its own name. The
 * build fails on one that is missing here, that nothing asks for, or that comes from another module
 * than Year names (`scripts/file-kits.mjs`).
 */
const cardKit = () => ({
  css,
  guard,
  html,
  nothing,
  styleMap,
  repeat,
  COVERED: Activation.COVERED,
  addDays,
  allDayOverAt,
  buildEventPresentation,
  calendarName,
  daySlot: Activation.daySlot,
  monthCellName,
  monthCellOn: Activation.monthCellOn,
  stopCardGesture,
  deepActiveElement,
  drawAvatar,
  eventCountdown,
  eventTapTarget: Activation.eventTapTarget,
  formatLasts,
  getCalendarDayDiff,
  isAccentTextSentinel,
  keepsMouse,
  keepWellFormedEvents,
  lineNames,
  profileAvatar,
  profileById,
  rangeLabel,
  renderCardContent,
  renderHiddenLabelNames,
  renderLabelRun,
  renderRowLock,
  repeatedCountdowns,
  resolveAvatar,
  todayWord,
  verticalScrollerOf,
  FADE,
  LANDING,
  StepScroll,
  spansIn,
  fadeEdges,
  PINNED_GROUND,
  EVENT_WASH_HOVER,
  WASH_GROUND,
  PINNED_HEAD_HEIGHT_PROPERTY,
  WideEvents,
  WideForm,
  calendarEntityIds,
  compareBars,
  configEntryHidden,
  dayPassesWeekFilter,
  daysInMonth,
  entityColors,
  entryFiltered,
  entryHidden,
  entryOf,
  focusOn,
  fullDaySpan,
  getCacheDuration,
  getEntityAccentColorWithOpacity,
  getFirstDayOfWeek,
  getLocalDateKey,
  getTranslations,
  getWeekendDays,
  graphemes,
  groupEventsByDay,
  heldBy,
  inLanguageDirection,
  isGlyphLabel,
  isRingTarget,
  isTint,
  languageMark,
  monthChoiceLabel,
  monthDayTitle,
  monthHeading,
  monthHeadingMonth,
  monthHeadingParts,
  monthHeadingYear,
  ownSize,
  processEvents,
  reachesFullDay,
  renderCalendarsHidden,
  resolveBannerRuns,
  resolveDaysOfWeek,
  resolveEntityLabel,
  resolveLabelType,
  retiresAllDay,
  ringTargetOf,
  sayHeld,
  todayTileFill,
  todayTileInk,
  weekTints,
  weekdayForms,
  withoutPadding,
  at: Zone.at,
  date: Zone.date,
  day: Zone.day,
  key: Zone.key,
  month: Zone.month,
  parse: Zone.parse,
  year: Zone.year,
});

/** What the file gives back once it is handed the kit. */
export type Year = Pick<typeof YearFile, 'YearView'>;

const file = new KitFile<ReturnType<typeof cardKit>, Year>({
  url: './year-dev.js',
  retry: 'year_retry',
  stamp: 'YEAR_STAMP',
  kit: cardKit,
});

/** The file, as a card names it that can't load it. */
export const YEAR_FILE = file.name;

/** Has the file come from somewhere else than its URL, for a test. */
export const setYearImporter: typeof file.importFrom = (use) => file.importFrom(use);

/**
 * The page's Year, once it is loaded.
 *
 * @returns Year, or undefined until then
 */
export const loadedYear = (): Year | undefined => file.given;

/**
 * Loads Year, for a card that shows it. An attempt that brings nothing in time is given up, and the
 * next call makes a new one.
 *
 * @param cardUrl - The card's own URL (`import.meta.url`)
 * @returns Year; rejected where the file can't be loaded
 */
export async function loadYear(cardUrl: string): Promise<Year> {
  const attempt = file.load(cardUrl);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const why = `nothing came in ${LANGUAGE_FILE_TIMEOUT / 1000} seconds`;
      file.giveUp(attempt, why);
      reject(new Error(why));
    }, LANGUAGE_FILE_TIMEOUT);
  });
  try {
    return await Promise.race([attempt, late]);
  } finally {
    clearTimeout(timer);
  }
}
