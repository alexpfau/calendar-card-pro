/**
 * Loads `dialogs.js`, which holds what the card opens over the page (`src/dialogs/index.ts`).
 *
 * The URL is computed beside the card's own at run time, as the editor's is (`editor-url.ts`), so no
 * emitted file imports another, and it takes the card's query along, so an update reaches both. One
 * load per page, however many cards ask: quietly once a card has drawn and the browser has nothing
 * better to do ({@link fetchWhenIdle}), or for a press that comes before that ({@link withDialogs}).
 */

import { LitElement, css, html, nothing, render, svg, unsafeCSS } from 'lit';
import { property, state } from 'lit/decorators.js';
import { Directive, directive } from 'lit/directive.js';
import { styleMap } from 'lit/directives/style-map.js';

import { addDaysKeepingTime, getCalendarDayDiff, getLocalDateKey, startOfDay } from './dates';
import { deepActiveElement } from './focus';
import { endsAtNextMidnight, formatNameList, formatTime, isolateClockReadings } from './format';
import { reserveScrollingLabelWidths } from './grid-title-fit';
import { linkPlainText, linkText } from './links';
import * as Logger from './logger';
import { dayInMonth, daysInMonth, monthGridDay, monthRows } from './month-day';
import {
  dayTime,
  monthChoiceLabel,
  monthHeading,
  monthHeadingMonth,
  monthHeadingYear,
  todayWord,
} from './paging';
import { isRingTarget, ringTargetOf } from './search';
import { inLanguageDirection, languageMark } from './text-direction';
import { TITLE_UNHYPHENATED, fitTitlesBesideTime, unhyphenateTitleCuts } from './title-fit';
import { connectionLost } from './websocket-errors';
import { getFirstDayOfWeek, isWeekendDate } from './week';
import * as Zone from './zone';
import { TIMING, UI } from '../config/constants';
import { dayRowsClasses } from '../config/day-line';
import { fieldStep } from '../config/minute-step';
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
import {
  dateValue,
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
} from '../interaction/event-times';
import { detailsBox } from '../interaction/feedback';
import { ROW_LINK_CLASS, findEventTap, tapTargetOn } from '../rendering/activation';
import { drawAvatarRun } from '../rendering/avatar';
import { choiceStyles, renderChoice } from '../rendering/choice-menu';
import { renderDateField } from '../rendering/date-field';
import { FADE, fadeEdges, speakEdges } from '../rendering/edge-fade';
import { syncIdentityStyles } from '../rendering/identity-styles';
import { closeMenus, repositionMenus } from '../rendering/menu';
import { weekdayName } from '../rendering/month';
import {
  selectedDayFill,
  selectedDayInk,
  todayTileFill,
  todayTileInk,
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
import { intlLocales } from '../translations/intl-locales';
import { languageDirection } from '../translations/language-codes';
import { LANGUAGE_FILE_TIMEOUT, siblingFileUrl } from '../translations/language-file';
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
  styleMap,
  addDaysKeepingTime,
  getCalendarDayDiff,
  getLocalDateKey,
  startOfDay,
  deepActiveElement,
  endsAtNextMidnight,
  formatNameList,
  formatTime,
  isolateClockReadings,
  reserveScrollingLabelWidths,
  linkPlainText,
  linkText,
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
  TITLE_UNHYPHENATED,
  fitTitlesBesideTime,
  unhyphenateTitleCuts,
  connectionLost,
  getFirstDayOfWeek,
  isWeekendDate,
  TIMING,
  UI,
  dayRowsClasses,
  fieldStep,
  DOCK_MIN_WIDTH,
  monthRowsStart,
  createEvent,
  deleteEvent,
  invalidDurationMessage,
  updateEvent,
  writeErrorMessage,
  dateValue,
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
  tapTargetOn,
  drawAvatarRun,
  choiceStyles,
  renderChoice,
  renderDateField,
  FADE,
  layWindow,
  fadeEdges,
  speakEdges,
  syncIdentityStyles,
  closeMenus,
  repositionMenus,
  weekdayName,
  selectedDayFill,
  selectedDayInk,
  todayTileFill,
  todayTileInk,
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
  month: Zone.month,
  onChange: Zone.onChange,
  setFullYear: Zone.setFullYear,
  year: Zone.year,
});

/** What the file gives back once it is handed the kit. */
export type Dialogs = Pick<typeof DialogsFile, 'openDateFieldPicker'>;

/** The file as the build writes it: its modules run once `install` is called, which defines them. */
interface BuiltFile {
  readonly STAMP: string;
  install(kit: ReturnType<typeof cardKit>): Dialogs;
}

/** The dialogs the card was built with (`src/dialogs/index.ts` › `STAMP`). */
const STAMP = 'DIALOGS_STAMP';

/** The file, by the name the card looks for beside itself. */
const DIALOGS_URL = './dialogs-dev.js';
/** The same, as a notice names it. */
export const DIALOGS_FILE = DIALOGS_URL.slice(2);

/** How long a press waits for the file before it is said that it could not be loaded. */
const PRESS_WAITS = LANGUAGE_FILE_TIMEOUT;

/** The dialogs, once the page has them. */
let installed: Dialogs | undefined;
/** The attempt that counts: the last one, until it failed or took too long. */
let loading: Promise<Dialogs> | undefined;
let failures = 0;

type Importer = (href: string) => Promise<BuiltFile>;

let importer: Importer = (href) => import(/* @vite-ignore */ href) as Promise<BuiltFile>;

/** Has the file come from somewhere else than its URL, for a test. */
export const setDialogsImporter = (use: Importer): void => void (importer = use);

/** Says why there are no dialogs, and leaves the next press to ask anew. */
function giveUp(reason: unknown): void {
  loading = undefined;
  failures += 1;
  const why = reason instanceof Error ? reason.message : String(reason);
  Logger.error(`${DIALOGS_FILE} could not be loaded: ${why}`);
}

/**
 * The page's dialogs, asked for once however many cards want them. An attempt that failed, or that
 * a press gave up on, is forgotten, so the next press tries again, under a URL of its own
 * (`dialogs_retry=N` after the card's query): WebKit keeps a failed module for the page's life and
 * refuses its URL from then on. A file that comes after all is taken, whichever attempt it was.
 *
 * @param cardUrl - The card's own URL (`import.meta.url`)
 * @returns The dialogs
 */
export function loadDialogs(cardUrl: string): Promise<Dialogs> {
  if (!loading) {
    const url = siblingFileUrl(DIALOGS_URL, cardUrl);
    const href = failures ? `${url}${url.includes('?') ? '&' : '?'}dialogs_retry=${failures}` : url;
    const asked = importer(href).then((file) => {
      if (file.STAMP !== STAMP) throw new Error('it is of another build');
      // Its elements can be defined once.
      return (installed ??= file.install(cardKit()));
    });
    loading = asked;
    asked.then(
      (dialogs) => settle((press) => press.open(dialogs)),
      (error) => {
        if (loading !== asked || installed) return;
        giveUp(error);
        settle((press) => press.failed());
      },
    );
  }
  return loading;
}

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
  if (installed) {
    press.open(installed);
    return undefined;
  }
  const timer = setTimeout(() => {
    giveUp(`nothing came in ${PRESS_WAITS / 1000} seconds`);
    settle(() => press.failed());
  }, PRESS_WAITS);
  waiting = { press, timer };
  void loadDialogs(cardUrl).catch(() => undefined);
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
  if (fetched || loading) return;
  fetched = true;
  // A failure is in the log, and a press says it where somebody can see it.
  const fetch = () => void loadDialogs(cardUrl).catch(() => undefined);
  // Safari has no `requestIdleCallback`.
  if ('requestIdleCallback' in window) requestIdleCallback(fetch, { timeout: 2000 });
  else setTimeout(fetch, 200);
}
