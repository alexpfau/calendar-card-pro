/**
 * Localization module for Calendar Card Pro.
 */

import { DEFAULT_LANGUAGE } from './language-codes';
import enTranslations from './languages/en.json';
import type { StarterName } from '../config/config';
import * as Types from '../config/types';

/**
 * Includes the notice drawn before the card starts, the label before the calendars a load still
 * waits for (backlog item 837), the event popover's names for its title and notes fields,
 * where Home Assistant's dialog says Summary and Description, "Add event" where a new event's
 * title is empty, the names of the starters Home Assistant offers under By entity (backlog
 * item 897), what to do on a card holding no calendar and no list yet (backlog item 896), and where
 * more waits in what scrolls (`rendering/edge-fade.ts`).
 * The to-do kit uses `Types.Translations`, whose shape is part of its contract, so
 * strings only the card reads stay here.
 */
export type CardTranslations = Types.Translations &
  Record<StarterName, string> & {
    futureConfig: string;
    stillLoading: string;
    eventTitle: string;
    eventNotes: string;
    /** Before the year an event's count of years is taken from: a birth, a wedding, a start. */
    eventSince: string;
    /** What that field takes, once it was left with anything else in it. */
    eventSinceRange: string;
    addEvent: string;
    /** Said in place of saving a series that was changed elsewhere while its details were open. */
    eventSeriesChanged: string;
    /** Said in place of saving a series that Home Assistant didn't answer for. */
    eventSeriesUnchecked: string;
    /** Said in place of saving all future events of a series from a day that would lose others; `{choice}` is the answer for one event, as the question words it. */
    eventSeriesBound: string;
    /** Said in place of moving them to another calendar, where that would double a date changed alone. */
    eventSeriesMoveBound: string;
    /** Said before a series moves to another calendar. True for one nobody deleted a date from as well: "Dates you deleted", never "The dates". */
    eventSeriesReturns: string;
    /** Said in place of saving an event its calendar no longer holds as it was opened. */
    eventGone: string;
    /** Said in place of writing an event whose calendar gave no answer that could be relied on. */
    eventUnchecked: string;
    /** Asked before saving over what was changed elsewhere too: `{fields}` names it. */
    eventBothChanged: string;
    /** The answer that does. */
    eventSaveMine: string;
    /** An event's times as one of those fields. */
    eventDateTime: string;
    setup: string;
    datePickerTitle: string;
    datePickerMonth: string;
    datePickerYear: string;
    datePickerWeek: string;
    datePickerPrevious: string;
    datePickerNext: string;
    datePickerCancel: string;
    moreAbove: string;
    moreBelow: string;
    moreLeft: string;
    moreRight: string;
    dayContinues: string;
    modeColumnList: string;
    /**
     * Now & Next (backlog item 785). `comingNext` leads what comes next, before its time and title,
     * where "Now" stands before it, and `upNext` where nothing is on and it stands alone: a language
     * whose word says "after that" needs another there. `moreNow` counts the events in progress no
     * name is given of. `calendarUnavailable` names a calendar that didn't load, or several: a
     * language whose word would agree with them writes it as a label before the name.
     */
    comingNext: string;
    upNext: string;
    moreNow: string;
    calendarUnavailable: string;
    /** What a lane whose calendar failed says beside its name, and spoken after it. */
    laneUnavailable: string;
    laneUnavailableSpoken: string;
    timePickerHour: string;
    timePickerMinute: string;
    timePickerDone: string;
  };

/**
 * The card's strings in each language it holds right now, by lowercase language code.
 *
 * English is built in, and British English with it: the two tables are identical, which
 * `check:i18n` holds them to. Every other card language arrives from a file of its own when the
 * card is drawn in it (`card-language-files.ts`), and is added here whole, English filling any
 * value the file leaves out. `getTranslations` reads only this table, so a language whose file
 * never arrives is drawn in English.
 *
 * Every language's table, for the tests and the gates, is in `registry.ts`; the card does not
 * import it.
 */
export const TRANSLATIONS: Record<string, CardTranslations> = {
  en: enTranslations,
  'en-gb': enTranslations,
};

export { DEFAULT_LANGUAGE, getEffectiveLanguage } from './language-codes';

//-----------------------------------------------------------------------------
// HIGH-LEVEL API FUNCTIONS
//-----------------------------------------------------------------------------

/**
 * Get translations for the specified language
 * Falls back to English if the language is not available
 *
 * @param language - Language code to get translations for
 * @returns Translations object for the requested language
 */
export function getTranslations(language: string): CardTranslations {
  const lang = language?.toLowerCase() || DEFAULT_LANGUAGE;
  return TRANSLATIONS[lang] || TRANSLATIONS[DEFAULT_LANGUAGE];
}

//-----------------------------------------------------------------------------
// TEXT FORMATTING FUNCTIONS
//-----------------------------------------------------------------------------

/**
 * Determine the date format style for a given language, for an end phrase's date where the
 * browser has no data for the language. Everywhere else the browser orders that date itself.
 *
 * @param language - Language code
 * @returns Date format style identifier ('day-dot-month', 'month-day', or 'day-month')
 */
export function getDateFormatStyle(language: string): 'day-dot-month' | 'month-day' | 'day-month' {
  const lang = language?.toLowerCase() || '';

  // German, Croatian, and Serbian use day with dot, then month (e.g., "17. Mar")
  if (lang === 'de' || lang === 'hr' || lang === 'sr' || lang === 'sr-latn') {
    return 'day-dot-month';
  }

  // English and Hungarian use month then day (e.g., "Mar 17")
  if (lang === 'en' || lang === 'hu') {
    return 'month-day';
  }

  // Default for most other languages: day then month without dot (e.g., "17 Mar")
  return 'day-month';
}
