/** Times as somebody types them, in the minutes of a day. */

import { intlLocales } from '../translations/intl-locales';

const HALF_DAY = 12;

/** What may stand between or beside the numbers of a time and says nothing about the half of the day. */
const CLOCK_WORDS = [
  'h',
  'hr',
  'hrs',
  'min',
  'uhr',
  'kl',
  'klo',
  'oclock',
  'hod',
  'godz',
  'ч',
].concat([...'時时点點分시분น']);

/** Words as they compare: their letters alone, however they are cased, spaced and abbreviated. */
const letters = (words: string): string =>
  words
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}]/gu, '');

/** A digit of any script as the number it stands for: each script has its ten in a row, from zero. */
function digitValue(digit: string): string {
  const code = digit.codePointAt(0)!;
  let value = 0;
  while (value < 9 && /\p{Nd}/u.test(String.fromCodePoint(code - value - 1))) value++;
  return String(value);
}

/** What a language calls the parts of a day, and the words its clock writes beside the numbers. */
interface DayWords {
  /** The hours of the day each word covers. */
  hours: ReadonlyMap<string, ReadonlySet<number>>;
  clock: readonly string[];
}

const known = new Map<string, DayWords>();

/** A language's words, as the browser writes every half hour of a day in each of its styles. */
function dayWords(language: string): DayWords {
  const before = known.get(language);
  if (before) return before;
  const hours = new Map<string, Set<number>>();
  const clock = new Set(CLOCK_WORDS);
  const add = (word: string, hour: number) =>
    hours.set(word, (hours.get(word) ?? new Set<number>()).add(hour));
  for (const dayPeriod of [undefined, 'long', 'short', 'narrow'] as const) {
    const format = new Intl.DateTimeFormat(intlLocales(language), {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZone: 'UTC',
      dayPeriod,
    });
    for (let half = 0; half < 48; half++) {
      for (const { type, value } of format.formatToParts(half * 1_800_000)) {
        const word = letters(value);
        if (!word) continue;
        if (type === 'dayPeriod') add(word, half >> 1);
        else if (type === 'literal') clock.add(word);
      }
    }
  }
  // English ones are typed in every language, where its own words don't say something else.
  for (const [half, words] of [
    ['am', 'a'],
    ['pm', 'p'],
  ].entries()) {
    for (const word of words) {
      if (hours.has(word)) continue;
      for (let hour = 0; hour < HALF_DAY; hour++) add(word, half * HALF_DAY + hour);
    }
  }
  const words = { hours, clock: [...clock].sort((a, b) => b.length - a.length) };
  known.set(language, words);
  return words;
}

/**
 * The hours the words beside a time say it is in.
 *
 * @param said - The words, as `letters` gives them
 * @param words - The language's
 * @returns The hours, `null` where nothing is said of them, or undefined for a word it doesn't know
 */
function hoursSaid(
  said: string,
  { hours, clock }: DayWords,
): ReadonlySet<number> | null | undefined {
  if (!said || clock.includes(said)) return null;
  const exact = hours.get(said);
  if (exact) return exact;
  for (const word of clock) {
    const rest = said.startsWith(word)
      ? said.slice(word.length)
      : said.endsWith(word)
        ? said.slice(0, -word.length)
        : '';
    const found = rest && hours.get(rest);
    if (found) return found;
  }
  return undefined;
}

/** An hour in the part of the day its words say, or undefined where the two contradict each other. */
function hourIn(hour: number, hours: ReadonlySet<number>): number | undefined {
  if (hour > HALF_DAY) return [...hours].some((each) => each >= HALF_DAY) ? hour : undefined;
  // The nearer of the two, as a language gives its words fewer hours than people do: 2 at night.
  const away = (from: number) =>
    Math.min(...[...hours].map((of) => Math.min((from - of + 24) % 24, (of - from + 24) % 24)));
  const early = hour % HALF_DAY;
  return away(early) < away(early + HALF_DAY) ? early : early + HALF_DAY;
}

/**
 * The time a text says: `930`, `9:30`, `14.30`, `1430`, `9`, `2:30 pm`, `2p` or `晚上9:30`, in the
 * digits of any script. Any minute is read, whatever `minute_step` says. A word the language doesn't
 * know makes it no time, rather than one in the wrong half of the day.
 *
 * @param text - What was typed
 * @param language - The card's language, whose words for the parts of a day are read beside AM and PM
 * @param afternoon - On a 12-hour clock, the half an hour from 1 to 12 stands in where none is typed
 * @returns The minute of the day, or undefined for no time
 */
export function readTypedTime(
  text: string,
  language: string,
  afternoon?: boolean,
): number | undefined {
  const typed = text
    .normalize('NFKC')
    .replace(/\p{Cf}/gu, '')
    .replace(/\p{Nd}/gu, digitValue);
  const match = /^(\D*)(?:(\d\d?)(\D+)(\d\d?)|(\d{1,4}))(\D*)$/.exec(typed);
  // A sign, a dash or a slash makes a number, a span or a date of it.
  if (!match || /[\p{Pd}\p{S}/\\]/u.test(typed)) return undefined;
  const [, lead, before, between = '', after, run = '', trail] = match;
  const cut = run.length > 2 ? run.length - 2 : run.length;
  let hours = Number(before ?? run.slice(0, cut));
  const minutes = Number(after ?? run.slice(cut));
  if (hours > 23 || minutes > 59) return undefined;

  const words = dayWords(language);
  const said = [lead, trail].map((part) => hoursSaid(letters(part), words));
  if (said.includes(undefined) || hoursSaid(letters(between), words) !== null) return undefined;
  const periods = said.filter((each) => !!each);
  if (periods.length > 1) return undefined;
  if (periods.length) {
    const hour = hourIn(hours, periods[0]!);
    if (hour === undefined) return undefined;
    hours = hour;
  } else if (afternoon !== undefined && hours >= 1 && hours <= HALF_DAY) {
    hours = (hours % HALF_DAY) + (afternoon ? HALF_DAY : 0);
  }
  return hours * 60 + minutes;
}
