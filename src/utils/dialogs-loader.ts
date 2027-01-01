/**
 * Loads `dialogs.js`, which holds what the card opens over the page (`src/dialogs/index.ts`).
 *
 * One load per page, however many cards ask (`kit-file.ts`): quietly once a card has drawn and the
 * browser has nothing better to do ({@link fetchWhenIdle}), or for a press that comes before that
 * ({@link withDialogs}).
 */

import { LitElement, css, html, nothing, render, svg, unsafeCSS } from 'lit';
import { property, state } from 'lit/decorators.js';
import { Directive, directive } from 'lit/directive.js';
import { keyed } from 'lit/directives/keyed.js';
import { styleMap } from 'lit/directives/style-map.js';

import { computedPx, ownSize } from './content-box';
import { addDaysKeepingTime, getCalendarDayDiff, getLocalDateKey, startOfDay } from './dates';
import { appendAgeCount, cutMarker, digitsOf, resolveAgeCount, splitNotes } from './event-age';
import { deepActiveElement } from './focus';
import {
  endsAtNextMidnight,
  formatNameList,
  formatSpan,
  formatTime,
  isolateClockReadings,
} from './format';
import { reserveScrollingLabelWidths } from './grid-title-fit';
import { followKey } from './held-key';
import { KitFile } from './kit-file';
import { linkPlainText, linkText } from './links';
import * as Logger from './logger';
import { dayInMonth, daysInMonth, monthGridDay, monthRows } from './month-day';
import { noticeTime } from './notice-time';
import { noteDialog } from './open-dialogs';
import {
  dayTime,
  monthChoiceLabel,
  monthHeading,
  monthHeadingMonth,
  monthHeadingYear,
  todayWord,
} from './paging';
import { isRingTarget, ringTargetOf } from './search';
import { inLanguageDirection, languageMark, markLanguage } from './text-direction';
import { TITLE_UNHYPHENATED, fitTitlesBesideTime, unhyphenateTitleCuts } from './title-fit';
import { titleDirection } from './title-words';
import { connectionLost } from './websocket-errors';
import { getFirstDayOfWeek, isWeekendDate } from './week';
import * as Zone from './zone';
import { TIMING, UI } from '../config/constants';
import { dayRowsClasses } from '../config/day-line';
import { toMinuteStep } from '../config/minute-step';
import { DOCK_MIN_WIDTH } from '../config/todo-config';
import { monthRowsStart } from '../config/view';
import type * as DialogsFile from '../dialogs/index';
import {
  createEvent,
  deleteEvent,
  invalidDurationMessage,
  updateEvent,
  writeErrorMessage,
} from '../interaction/calendar-writes';
import { dayHistory } from '../interaction/day-history';
import {
  dateValue,
  endAt,
  moveStart,
  parseDate,
  restoreTimes,
  sameTimes,
  setAllDay,
  timeValue,
  timesFromEntry,
  validTimes,
  withDate,
  withTime,
  writeTimes,
} from '../interaction/event-times';
import { detailsBox } from '../interaction/feedback';
import { eventWindow, findEvent, readEvents } from '../interaction/read-events';
import { ROW_LINK_CLASS, findEventTap, sayHoldKeys, tapTargetOn } from '../rendering/activation';
import { drawAvatarRun } from '../rendering/avatar';
import { choiceStyles, renderChoice } from '../rendering/choice-menu';
import { renderDateField, renderTimeField } from '../rendering/date-field';
import { FADE, fadeEdges, measureEdges, speakEdges } from '../rendering/edge-fade';
import { syncIdentityStyles } from '../rendering/identity-styles';
import { closeMenus, repositionMenus } from '../rendering/menu';
import { weekdayName } from '../rendering/month';
import {
  selectedDayFill,
  selectedDayInk,
  todayTileFill,
  todayTileInk,
  todayTileWhite,
} from '../rendering/month-marks';
import { PICTURE_DECODE_WAIT_MS, picturesDecoded, renderPicture } from '../rendering/picture';
import { inLayout, layoutNarrowerThan, readViewport } from '../rendering/pinch-zoom';
import {
  FULL_FEEDBACK,
  applyPointerFeedback,
  noteSources,
  originalOf,
} from '../rendering/pointer-feedback';
import { renderInlineLock } from '../rendering/private-lock';
import { cardStyles } from '../rendering/styles';
import { DAY_LINK_INK } from '../rendering/styles/opened-day';
import {
  EVENT_WASH_HOVER,
  EVENT_WASH_HOVER_WITHOUT_COLOR_MIX,
  EVENT_WASH_PRESSED,
  EVENT_WASH_PRESSED_WITHOUT_COLOR_MIX,
} from '../rendering/styles/wash';
import { layWindow } from '../rendering/surface';
import { SWITCH_KNOB, SWITCH_ON, SWITCH_TRACK } from '../rendering/switch-look';
import { CLOSE_BUTTON_CLASS } from '../rendering/toolbar';
import { graphemes } from '../todos/avatar';
import { intlLocales } from '../translations/intl-locales';
import { languageDirection } from '../translations/language-codes';
import { LANGUAGE_FILE_TIMEOUT } from '../translations/language-file';
import { getTranslations } from '../translations/localize';

/**
 * What the dialogs are handed: each import of theirs from a module the card runs, by its own name.
 * The build fails on one that is missing here, that nothing asks for, or that comes from another
 * module than the dialogs name (`rollup.config.mjs` › `installWithKit`).
 */
const cardKit = () => ({
  LitElement,
  css,
  html,
  nothing,
  render,
  svg,
  unsafeCSS,
  property,
  state,
  Directive,
  directive,
  keyed,
  styleMap,
  computedPx,
  addDaysKeepingTime,
  getCalendarDayDiff,
  getLocalDateKey,
  startOfDay,
  ownSize,
  deepActiveElement,
  followKey,
  appendAgeCount,
  cutMarker,
  digitsOf,
  resolveAgeCount,
  splitNotes,
  endsAtNextMidnight,
  formatNameList,
  formatSpan,
  formatTime,
  isolateClockReadings,
  reserveScrollingLabelWidths,
  linkPlainText,
  linkText,
  noteDialog,
  noticeTime,
  dayInMonth,
  daysInMonth,
  monthGridDay,
  monthRows,
  dayTime,
  monthChoiceLabel,
  monthHeading,
  monthHeadingMonth,
  monthHeadingYear,
  todayWord,
  isRingTarget,
  ringTargetOf,
  inLanguageDirection,
  languageMark,
  markLanguage,
  TITLE_UNHYPHENATED,
  fitTitlesBesideTime,
  unhyphenateTitleCuts,
  titleDirection,
  graphemes,
  connectionLost,
  getFirstDayOfWeek,
  isWeekendDate,
  TIMING,
  UI,
  dayRowsClasses,
  toMinuteStep,
  DOCK_MIN_WIDTH,
  monthRowsStart,
  createEvent,
  deleteEvent,
  invalidDurationMessage,
  sameTimes,
  eventWindow,
  findEvent,
  readEvents,
  updateEvent,
  writeErrorMessage,
  dayHistory,
  dateValue,
  endAt,
  moveStart,
  parseDate,
  restoreTimes,
  setAllDay,
  timeValue,
  timesFromEntry,
  validTimes,
  withDate,
  withTime,
  writeTimes,
  detailsBox,
  ROW_LINK_CLASS,
  findEventTap,
  sayHoldKeys,
  tapTargetOn,
  drawAvatarRun,
  choiceStyles,
  renderChoice,
  renderDateField,
  renderTimeField,
  FADE,
  layWindow,
  fadeEdges,
  measureEdges,
  speakEdges,
  syncIdentityStyles,
  closeMenus,
  repositionMenus,
  weekdayName,
  selectedDayFill,
  selectedDayInk,
  todayTileFill,
  todayTileInk,
  todayTileWhite,
  PICTURE_DECODE_WAIT_MS,
  picturesDecoded,
  renderPicture,
  inLayout,
  layoutNarrowerThan,
  readViewport,
  FULL_FEEDBACK,
  applyPointerFeedback,
  noteSources,
  originalOf,
  renderInlineLock,
  cardStyles,
  DAY_LINK_INK,
  EVENT_WASH_HOVER,
  EVENT_WASH_HOVER_WITHOUT_COLOR_MIX,
  EVENT_WASH_PRESSED,
  EVENT_WASH_PRESSED_WITHOUT_COLOR_MIX,
  SWITCH_KNOB,
  SWITCH_ON,
  SWITCH_TRACK,
  CLOSE_BUTTON_CLASS,
  intlLocales,
  languageDirection,
  getTranslations,
  warn: Logger.warn,
  at: Zone.at,
  currentRevision: Zone.currentRevision,
  date: Zone.date,
  day: Zone.day,
  hours: Zone.hours,
  intl: Zone.intl,
  minutes: Zone.minutes,
  month: Zone.month,
  onChange: Zone.onChange,
  parse: Zone.parse,
  setFullYear: Zone.setFullYear,
  year: Zone.year,
});

/** What the file gives back once it is handed the kit. */
export type Dialogs = Pick<
  typeof DialogsFile,
  'openDateFieldPicker' | 'openTimeFieldPicker' | 'showNotice'
>;

const file = new KitFile<ReturnType<typeof cardKit>, Dialogs>({
  url: './dialogs-dev.js',
  retry: 'dialogs_retry',
  stamp: 'DIALOGS_STAMP',
  kit: cardKit,
  settled: (dialogs) => settle((press) => (dialogs ? press.open(dialogs) : press.failed())),
});

/** The file, as a notice names it. */
export const DIALOGS_FILE = file.name;

/** How long a press waits for the file before it is said that it could not be loaded. */
const PRESS_WAITS = LANGUAGE_FILE_TIMEOUT;

/** Has the file come from somewhere else than its URL, for a test. */
export const setDialogsImporter: typeof file.importFrom = (use) => file.importFrom(use);

/**
 * The page's dialogs (`KitFile.load`).
 *
 * @param cardUrl - The card's own URL (`import.meta.url`)
 * @returns The dialogs
 */
export const loadDialogs = (cardUrl: string): Promise<Dialogs> => file.load(cardUrl);

/** The page's dialogs where they are in already, for what waits for nothing. */
export const dialogsNow = (): Dialogs | undefined => file.given;

/** What a press wants of the dialogs. */
export interface Press {
  /** Opens what was pressed for. */
  open(dialogs: Dialogs): void;
  /** Another press took its place, or it was let go. */
  dropped(): void;
  /** The file could not be loaded, or not in time. */
  failed(): void;
}

/** The press that waits for the file: the page's last. */
let waiting: { readonly press: Press; readonly timer: ReturnType<typeof setTimeout> } | undefined;

/** Ends the wait of the press that waits, if any. */
function settle(then: (press: Press) => void): void {
  if (!waiting) return;
  const { press, timer } = waiting;
  waiting = undefined;
  clearTimeout(timer);
  then(press);
}

/**
 * Runs a press at once where the page has the dialogs, else once they are in.
 *
 * @param cardUrl - The card's own URL (`import.meta.url`)
 * @param press - The press
 * @returns Lets go of the press, where it waits
 */
export function withDialogs(cardUrl: string, press: Press): (() => void) | undefined {
  settle((before) => before.dropped());
  if (file.given) {
    press.open(file.given);
    return undefined;
  }
  const attempt = loadDialogs(cardUrl);
  attempt.catch(() => undefined);
  const timer = setTimeout(() => {
    file.giveUp(attempt, `nothing came in ${PRESS_WAITS / 1000} seconds`);
    settle(() => press.failed());
  }, PRESS_WAITS);
  waiting = { press, timer };
  return () => {
    if (waiting?.press === press) settle(() => press.dropped());
  };
}

let fetched = false;

/**
 * Fetches the dialogs once the browser is idle, once per page. For a card that has drawn, so that
 * hardly any press waits.
 *
 * @param cardUrl - The card's own URL (`import.meta.url`)
 */
export function fetchWhenIdle(cardUrl: string): void {
  if (fetched || file.asked) return;
  fetched = true;
  // A failure is in the log, and a press says it where somebody can see it.
  const fetch = () => void loadDialogs(cardUrl).catch(() => undefined);
  // Safari has no `requestIdleCallback`.
  if ('requestIdleCallback' in window) requestIdleCallback(fetch, { timeout: 2000 });
  else setTimeout(fetch, 200);
}
