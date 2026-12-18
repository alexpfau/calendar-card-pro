/**
 * The words the to-do surfaces draw that are not looked up whole: counts in the language's plural
 * forms, a due as words ("Overdue, Mon 23", "Tomorrow", "Fri 17:30"), and day and month names, all
 * from `Intl` in the card's language, through the card's own locale rule (spec §6.4, §7.4, §19.2),
 * and a time as the card writes an event's, through its own `formatTime`. Nothing here reads the
 * card: the kit's translator and Home Assistant's strings reach the surfaces another way.
 */

import { cardReadings, cardTime } from './card-time';
import { type Due, type DueState } from './due';
import { intlLocales } from './intl-locales';
import type { TodoStrings } from './strings';

/** A count string as `todos/<code>.json` holds it: one text, or a set keyed by plural category. */
export type CountText = string | Readonly<Record<string, string>>;

/**
 * What a surface formats with: the card's language, its hour cycle, whether the layout on screen
 * writes hours with two digits, the moment, and the card's separator, which joins a day and a
 * time as it joins two parts of an event's time (", " in English, "، " in Arabic, "，" in
 * Chinese).
 */
export interface Clock {
  readonly language: string;
  readonly hour24: boolean;
  readonly twoDigitHours: boolean;
  readonly now: number;
  readonly separator: string;
}

const pluralRules = new Map<string, Intl.PluralRules>();
const formats = new Map<string, Intl.DateTimeFormat>();
const relatives = new Map<string, Intl.RelativeTimeFormat>();

/**
 * The plural category of a count in a language, from a cache of its own: `month.ts` keeps one
 * for the card, which `todos.js` cannot reach (spec §19.2).
 *
 * @param language - The card's language
 * @param count - The count
 * @returns Its category, `other` where the language is unknown to `Intl`
 */
export function plural(language: string, count: number): Intl.LDMLPluralRule {
  let rules = pluralRules.get(language);
  if (!rules) {
    try {
      rules = new Intl.PluralRules(intlLocales(language));
    } catch {
      rules = new Intl.PluralRules(intlLocales('en'));
    }
    pluralRules.set(language, rules);
  }
  return rules.select(count);
}

/**
 * Fills a text's `{name}` placeholders.
 *
 * @param text - The text
 * @param values - What each placeholder becomes
 * @returns The text, filled
 */
export function fill(text: string, values: Readonly<Record<string, string | number>>): string {
  return text.replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in values ? String(values[name]) : whole,
  );
}

/** Formats a count in the card's language, for a badge or a count written in words. */
export function countNumber(language: string, count: number): string {
  return count.toLocaleString(intlLocales(language));
}

/**
 * A count in words, in the form its language uses for that count, `other` where the set has
 * none for it.
 *
 * @param text - The string or plural set
 * @param language - The card's language
 * @param count - The count
 * @returns "3 overdue"
 */
export function countText(text: CountText, language: string, count: number): string {
  const form = typeof text === 'string' ? text : (text[plural(language, count)] ?? text.other);
  return fill(form ?? '', { count: countNumber(language, count) });
}

/**
 * A word that stands alone with its first letter in capitals, as the language capitalizes it:
 * German "morgen" reads "Morgen", a Turkish "i" becomes "İ" (spec §6.4).
 *
 * @param text - The word
 * @param language - The card's language
 * @returns The word
 */
export function upperFirst(text: string, language: string): string {
  const [first = ''] = Array.from(text);
  try {
    return first.toLocaleUpperCase(language) + text.slice(first.length);
  } catch {
    return first.toUpperCase() + text.slice(first.length);
  }
}

/**
 * A date format independent of the device's current zone, made once per language and options.
 *
 * @param language - The card's language
 * @param options - The format's options
 * @returns The format
 */
function format(language: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${language}\n${JSON.stringify(options)}`;
  let made = formats.get(key);
  if (!made) {
    try {
      made = new Intl.DateTimeFormat(intlLocales(language), { ...options, timeZone: 'UTC' });
    } catch {
      made = new Intl.DateTimeFormat(intlLocales('en'), { ...options, timeZone: 'UTC' });
    }
    formats.set(key, made);
  }
  return made;
}

/** Reads the local calendar day afresh without rebuilding its formatter after a zone change. */
function calendarDay(day: Date): number {
  return Date.UTC(day.getFullYear(), day.getMonth(), day.getDate(), 12);
}

/**
 * A day named in full, as the card names a day's "+N more": "Thursday, November 26".
 *
 * @param day - The day
 * @param language - The card's language
 * @returns The name
 */
export function dayName(day: Date, language: string): string {
  return format(language, { weekday: 'long', month: 'long', day: 'numeric' }).format(
    calendarDay(day),
  );
}

/**
 * A day as a date menu's row names it beside its word, and as the add row's date button shows a
 * day it has no word for: "Sat, Dec 5", the year as well beyond this one.
 *
 * @param day - The day
 * @param language - The card's language
 * @param now - The moment, whose year needs no saying
 * @returns The text
 */
export function shortDate(day: Date, language: string, now: number): string {
  return upperFirst(
    format(language, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      ...(day.getFullYear() !== new Date(now).getFullYear() && { year: 'numeric' }),
    }).format(calendarDay(day)),
    language,
  );
}

/**
 * "Yesterday", "Today" or "Tomorrow" in the card's language, capitalized as it stands alone.
 *
 * @param language - The card's language
 * @param days - −1 for yesterday, 0 for today, 1 for tomorrow
 * @returns The word
 */
export function relativeDay(language: string, days: -1 | 0 | 1): string {
  return upperFirst(relativeWord(language, days), language);
}

/** "today", "yesterday" or "tomorrow" in the language's own case, as it reads inside a sentence. */
function relativeWord(language: string, days: -1 | 0 | 1): string {
  let made = relatives.get(language);
  if (!made) {
    try {
      made = new Intl.RelativeTimeFormat(intlLocales(language), { numeric: 'auto' });
    } catch {
      made = new Intl.RelativeTimeFormat(intlLocales('en'), { numeric: 'auto' });
    }
    relatives.set(language, made);
  }
  return made.format(days, 'day');
}

/**
 * A time of day as the card writes an event's (backlog item 594): its hour cycle, and two-digit
 * hours where the layout on screen asks for them.
 *
 * @param at - Epoch milliseconds
 * @param clock - The card's language and clock
 * @returns "8:00" or "08:00", or "8:00 AM"
 */
export function timeText(at: number, clock: Clock): string {
  return cardTime(new Date(at), clock.hour24, clock.twoDigitHours, clock.language);
}

/**
 * Drawn text with its 12-hour readings laid out as an event row's are (`isolateClockReadings` in
 * the card's `utils/format.ts`): each reads as one unit, "9:00 AM" or "9:00 م", where beside
 * right-to-left words it read "AM 9:00". For what is drawn only, as the card's own rule is; what
 * is announced or compared stays as the functions here write it.
 *
 * @param text - A line as drawn, whole, since where a reading stands decides its layout
 * @returns The line, unchanged where it holds no 12-hour reading
 */
export function laidOut(text: string): string {
  return cardReadings(text);
}

/**
 * A due's local calendar date.
 *
 * @param due - A dated due
 * @returns Its date at local noon, which every format reads as that day
 */
export function dueDay(due: Due): Date | null {
  if (due.kind === 'date') return new Date(due.y, due.m - 1, due.d, 12);
  if (due.kind === 'datetime') {
    const at = new Date(due.at);
    return new Date(at.getFullYear(), at.getMonth(), at.getDate(), 12);
  }
  return null;
}

/**
 * Days from today's date to a date, as a calendar counts them, a clock change between them
 * included.
 *
 * @param day - The date
 * @param now - The moment
 * @returns 0 today, 1 tomorrow, −1 yesterday
 */
export function daysFrom(day: Date, now: number): number {
  const today = new Date(now);
  const civil = (y: number, m: number, d: number) => Math.round(Date.UTC(y, m, d) / 86_400_000);
  return (
    civil(day.getFullYear(), day.getMonth(), day.getDate()) -
    civil(today.getFullYear(), today.getMonth(), today.getDate())
  );
}

/**
 * A weekday and day of the month, short, in the language's order and marks: "Mon 23", "Mo., 23.",
 * "23日(月)". `Intl`'s weekday-and-day form is the language's, except where it puts the day first
 * while the language's short date, as the card's toolbar writes it, leads with the weekday:
 * English's "23 Mon" beside "Mon, Nov 23". There the weekday leads, as the spec writes it (§6.5).
 *
 * Given the moment it is read at, a day in another month names its month instead, as a due ahead
 * of the week does ("Nov 25", and "Nov 25, 2025" in another year): read under a December page,
 * "Wed 25" is the 25th of December.
 *
 * @param day - The date
 * @param language - The card's language
 * @param now - The moment it is read at; without it, the weekday and day alone
 * @returns The text
 */
export function weekdayDay(day: Date, language: string, now?: number): string {
  if (now !== undefined) {
    const today = new Date(now);
    if (day.getFullYear() !== today.getFullYear() || day.getMonth() !== today.getMonth()) {
      return format(language, {
        month: 'short',
        day: 'numeric',
        ...(day.getFullYear() !== today.getFullYear() && { year: 'numeric' }),
      }).format(calendarDay(day));
    }
  }
  const date = calendarDay(day);
  const parts = format(language, { weekday: 'short', day: 'numeric' }).formatToParts(date);
  const leads =
    format(language, { weekday: 'short', month: 'short', day: 'numeric' }).formatToParts(date)[0]
      .type === 'weekday';
  return leads && parts[0].type === 'day'
    ? `${parts.find((part) => part.type === 'weekday')!.value} ${parts[0].value}`
    : parts.map((part) => part.value).join('');
}

/**
 * A timed due today as a row says it once the time passes, or empty otherwise.
 */
export function timePassedText(due: Due, state: DueState, clock: Clock, template: string): string {
  return state.timePassed && due.kind === 'datetime'
    ? fill(template, { when: timeText(due.at, clock) })
    : '';
}

type DueWords = Pick<TodoStrings, 'overdue' | 'timePassed'>;

/**
 * A due as a row says it (spec §6.4, §7.5): "Overdue, Mon 23" or "08:00 has passed" earlier today,
 * "Overdue, Nov 25" from another month,
 * "Today" or the time today, "Tomorrow", a short weekday within the week, a month and day this
 * year, and the year as well beyond it; a time follows a timed due's day. Empty when undated.
 *
 * @param due - The due
 * @param state - What it means now
 * @param clock - The card's language, hour cycle and moment
 * @param words - The localized status words
 * @returns The words
 */
export function dueText(due: Due, state: DueState, clock: Clock, words: DueWords): string {
  const day = dueDay(due);
  if (!day) return '';
  const { language, now } = clock;
  const time = due.kind === 'datetime' ? timeText(due.at, clock) : '';
  const days = daysFrom(day, now);
  if (state.overdue) {
    return `${words.overdue}${clock.separator}${weekdayDay(day, language, now)}`;
  }
  if (days === 0)
    return timePassedText(due, state, clock, words.timePassed) || time || relativeDay(language, 0);
  const date =
    days === 1
      ? relativeDay(language, 1)
      : days > 1 && days < 7
        ? upperFirst(format(language, { weekday: 'short' }).format(calendarDay(day)), language)
        : format(language, {
            month: 'short',
            day: 'numeric',
            ...(day.getFullYear() !== new Date(now).getFullYear() && { year: 'numeric' }),
          }).format(calendarDay(day));
  return time ? `${date}${days === 1 ? clock.separator : ' '}${time}` : date;
}

/**
 * A due as a sidebar row says it in Lists mode (spec §6.4): "Overdue", "Today" or the time today,
 * "Tomorrow", a short weekday within the week, each with its time where it has one, as Today
 * mode's rows say them ("Tomorrow, 15:00", "Fri 17:30"; backlog item 559); then a month and day
 * this year, and the year as well beyond it, numeric in a narrow sidebar; an earlier day that is
 * not overdue, a checked row's, by its date. Empty when undated.
 *
 * @param due - The due
 * @param state - What it means now
 * @param clock - The card's language, hour cycle and moment
 * @param words - The localized status words
 * @param compact - Whether another year's date is written numerically, under 280 px
 * @param withDate - Whether an overdue one keeps its day beside the word, "Overdue, Wed 2" as the
 *   peek says it, where the row has room under its title for the longer words
 * @returns The word
 */
export function shortDue(
  due: Due,
  state: DueState,
  clock: Clock,
  words: DueWords,
  compact: boolean,
  withDate = false,
): string {
  const day = dueDay(due);
  if (!day) return '';
  if (state.overdue) return withDate ? dueText(due, state, clock, words) : words.overdue;
  const { language, now } = clock;
  const days = daysFrom(day, now);
  if (days === 0) return dueText(due, state, clock, words);
  const time = due.kind === 'datetime' ? timeText(due.at, clock) : '';
  if (days === 1) {
    return time ? `${relativeDay(language, 1)}${clock.separator}${time}` : relativeDay(language, 1);
  }
  // An earlier day that is not overdue is a checked row's, held in its slot: its date.
  if (days > 1 && days < 7) {
    const weekday = upperFirst(
      format(language, { weekday: 'short' }).format(calendarDay(day)),
      language,
    );
    return time ? `${weekday} ${time}` : weekday;
  }
  if (day.getFullYear() === new Date(now).getFullYear()) {
    return format(language, { month: 'short', day: 'numeric' }).format(calendarDay(day));
  }
  return format(
    language,
    compact
      ? { year: '2-digit', month: 'numeric', day: 'numeric' }
      : { year: 'numeric', month: 'short', day: 'numeric' },
  ).format(calendarDay(day));
}

/**
 * A due as the popover says it: "Today, 18:00", "Wed, Nov 25", or none.
 *
 * @param due - The due
 * @param clock - The card's language, hour cycle and moment
 * @returns The words, empty when undated
 */
export function dueLong(due: Due, clock: Clock): string {
  const day = dueDay(due);
  if (!day) return '';
  const days = daysFrom(day, clock.now);
  const date =
    days === 0 || days === 1
      ? relativeDay(clock.language, days)
      : format(clock.language, {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          ...(day.getFullYear() !== new Date(clock.now).getFullYear() && { year: 'numeric' }),
        }).format(calendarDay(day));
  return due.kind === 'datetime' ? `${date}${clock.separator}${timeText(due.at, clock)}` : date;
}

/**
 * A completion time: "Wed, Nov 25, 08:04".
 *
 * @param at - Epoch milliseconds
 * @param clock - The card's language, hour cycle and moment
 * @returns The words
 */
export function completedText(at: number, clock: Clock): string {
  const day = new Date(at);
  return `${format(clock.language, { weekday: 'short', month: 'short', day: 'numeric' }).format(calendarDay(day))}${clock.separator}${timeText(at, clock)}`;
}

/**
 * When a to-do was completed, as the line under its details' title says it: "today, 9:12" or
 * "yesterday, 18:40" in the language's own words and case, else the day as `completedText`
 * writes it, "Wed, Nov 25, 08:04".
 *
 * @param at - Epoch milliseconds
 * @param clock - The card's language, hour cycle and moment
 * @returns The words
 */
export function completedWhen(at: number, clock: Clock): string {
  const key = dayKey(new Date(at));
  const today = new Date(clock.now);
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1, 12);
  const days = key === dayKey(today) ? 0 : key === dayKey(yesterday) ? -1 : undefined;
  return days === undefined
    ? completedText(at, clock)
    : `${relativeWord(clock.language, days)}${clock.separator}${timeText(at, clock)}`;
}

/**
 * A day's key in Scheduled's and Completed's groups: `day:YYYY-MM-DD`.
 *
 * @param day - The day
 * @returns The key
 */
export function dayKey(day: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `day:${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
}

/** The day a `day:YYYY-MM-DD` key names, at noon. */
function keyDay(key: string): Date {
  const [y, m, d] = key.slice(4).split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

/**
 * The section a day falls in, seen from today, ahead for Scheduled or back for Completed beyond its
 * thirty days (backlog item 720): a section of its own through six days away; then the rest of this month, where the
 * week has not left it; then a section per month, through next year ahead or since last year
 * back; and a section per year beyond. A week that runs into the next month leaves no "rest":
 * its later days go under that month.
 *
 * @param day - The day
 * @param now - The moment
 * @param back - Whether it is counted back from today, as a completion is
 * @returns `day:YYYY-MM-DD`, `rest:YYYY-MM`, `month:YYYY-MM` or `year:YYYY`
 */
function sectionOf(day: Date, now: number, back: boolean): string {
  const away = Math.max(0, back ? -daysFrom(day, now) : daysFrom(day, now));
  if (away <= 6) return dayKey(day);
  const today = new Date(now);
  const month = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}`;
  if (day.getFullYear() === today.getFullYear() && day.getMonth() === today.getMonth()) {
    return `rest:${month}`;
  }
  const years = Math.abs(day.getFullYear() - today.getFullYear());
  return years <= 1 ? `month:${month}` : `year:${day.getFullYear()}`;
}

/**
 * The section of Scheduled a dated due falls in (spec §7.4, backlog item 720): Overdue for an
 * earlier day, as the To-dos view's Today heads them (backlog item 559), a time passed today
 * staying in today's; then {@link sectionOf}'s, looking ahead.
 *
 * @param due - A dated due
 * @param now - The moment
 * @returns `overdue`, or a section's key
 */
export function scheduledSection(due: Due, now: number): string {
  const day = dueDay(due)!;
  return daysFrom(day, now) < 0 ? 'overdue' : sectionOf(day, now, false);
}

/**
 * The section of Completed a completion time falls in (backlog item 720), as Reminders sections
 * its Completed: today's own; Previous 7 Days, one to seven days back; Previous 30 Days, eight to
 * thirty, so the two never share a day; then {@link sectionOf}'s months and years, looking back.
 * A time ahead of the device's clock counts as today.
 *
 * @param at - When it was completed, epoch milliseconds
 * @param now - The moment
 * @returns `day:YYYY-MM-DD` for today, `previous7`, `previous30`, `month:YYYY-MM` or `year:YYYY`
 */
export function completedSection(at: number, now: number): string {
  const when = new Date(Math.min(at, now));
  const day = new Date(when.getFullYear(), when.getMonth(), when.getDate(), 12);
  const back = -daysFrom(day, now);
  if (back <= 0) return dayKey(day);
  if (back <= 7) return 'previous7';
  if (back <= 30) return 'previous30';
  return sectionOf(day, now, true);
}

/**
 * A completion time's day key, a time ahead of the device's clock read as today's.
 *
 * @param at - Epoch milliseconds
 * @param now - The moment
 * @returns `day:YYYY-MM-DD`
 */
export function completedDay(at: number, now: number): string {
  return dayKey(new Date(Math.min(at, now)));
}

/**
 * A section's heading, but a "rest" section's, whose words are the caller's: a day's name, Today,
 * Tomorrow or Yesterday where Intl has one, else its weekday; a month's, with its year outside the
 * current one; a year's.
 *
 * @param key - `day:YYYY-MM-DD`, `month:YYYY-MM` or `year:YYYY`
 * @param clock - The card's language and moment
 * @returns The heading
 */
export function sectionHeading(key: string, clock: Clock): string {
  const { language, now } = clock;
  if (key.startsWith('year:')) {
    return format(language, { year: 'numeric' }).format(Date.UTC(Number(key.slice(5)), 0, 1, 12));
  }
  if (key.startsWith('month:')) {
    const [y, m] = key.slice(6).split('-').map(Number);
    const thisYear = y === new Date(now).getFullYear();
    return upperFirst(
      format(language, { month: 'long', ...(!thisYear && { year: 'numeric' }) }).format(
        calendarDay(new Date(y, m - 1, 1, 12)),
      ),
      language,
    );
  }
  const day = keyDay(key);
  const days = daysFrom(day, now);
  if (days >= -1 && days <= 1) return relativeDay(language, days as -1 | 0 | 1);
  return upperFirst(format(language, { weekday: 'long' }).format(calendarDay(day)), language);
}

/**
 * The date beside a near day's heading, in quieter type: "Dec 7", "7. Dez.".
 *
 * @param key - `day:YYYY-MM-DD`
 * @param language - The card's language
 * @returns The date
 */
export function headingDate(key: string, language: string): string {
  return format(language, { month: 'short', day: 'numeric' }).format(calendarDay(keyDay(key)));
}

/**
 * A day's small heading inside a longer section: "Wed, Dec 16", "Mi., 16. Dez.", its year left to
 * the section's heading.
 *
 * @param key - `day:YYYY-MM-DD`
 * @param language - The card's language
 * @returns The heading
 */
export function dayHeading(key: string, language: string): string {
  return upperFirst(
    format(language, { weekday: 'short', month: 'short', day: 'numeric' }).format(
      calendarDay(keyDay(key)),
    ),
    language,
  );
}

/** A day's small heading in three parts, its weekday apart from what comes before and after it. */
export interface DayHeadingParts {
  readonly before: string;
  readonly weekday: string;
  readonly after: string;
}

/** The comma, and the spaces around it, that join a weekday to the date after it: ", ", "، ". */
const COMMA_AFTER_WEEKDAY = /^\s*[,،，]\s*/u;

/** The comma, and the spaces around it, that join a date to the weekday after it: "., ", ", ". */
const COMMA_BEFORE_WEEKDAY = /\s*[,،，]\s*$/u;

/**
 * A day's small heading as Completed draws it, its weekday set apart so it can be drawn bold:
 * "Wed" and "Dec 16", "Mi." and "16. Dez.", "dec. 16." and "Sze", in each language's own order.
 * The comma that joins the weekday to its date becomes a space; any other mark stays, as the
 * brackets round Japanese and Korean weekdays do.
 *
 * @param key - `day:YYYY-MM-DD`
 * @param language - The card's language
 * @returns The heading's parts, the whole in `after` where its format names no weekday
 */
export function dayHeadingParts(key: string, language: string): DayHeadingParts {
  const parts = format(language, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).formatToParts(calendarDay(keyDay(key)));
  const at = parts.findIndex((part) => part.type === 'weekday');
  if (at < 0) return { before: '', weekday: '', after: dayHeading(key, language) };
  const join = (each: readonly Intl.DateTimeFormatPart[]) =>
    each.map((part) => part.value).join('');
  const before = join(parts.slice(0, at)).replace(COMMA_BEFORE_WEEKDAY, ' ');
  const after = join(parts.slice(at + 1)).replace(COMMA_AFTER_WEEKDAY, ' ');
  const weekday = parts[at].value;
  return before
    ? { before: upperFirst(before, language), weekday, after }
    : { before, weekday: upperFirst(weekday, language), after };
}

/**
 * A date as a Scheduled month group's row says it: "Dec 5".
 *
 * @param due - A dated due
 * @param language - The card's language
 * @returns The text
 */
export function monthDay(due: Due, language: string): string {
  const day = dueDay(due);
  return day ? format(language, { month: 'short', day: 'numeric' }).format(calendarDay(day)) : '';
}
