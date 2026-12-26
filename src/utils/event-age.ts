/**
 * The `YEAR=` marker: an age or anniversary count read out of an event's description.
 *
 * A yearly recurring birthday event carries its own year in every occurrence, so the
 * arithmetic is a subtraction and nothing else — `age = eventYear - markerYear`. There is
 * no need for the full birth date and no "has it happened yet this year" branch, because
 * the event *is* the birthday. That is also what makes the result self-updating: nothing
 * has to be reconfigured as the years pass.
 *
 * The count is rendered as a bracketed number appended to the title, which is deliberately
 * language-neutral. `Anna's Birthday (50)` needs no date formatting, no
 * pluralization and no translated string, so all 35 languages get it on the day it ships.
 * It is also why one implementation serves anniversaries as well as birthdays: a bracketed
 * number does not claim to be an age, so the card never has to know which it is looking at.
 *
 * What reads and counts is pure, with no DOM and no Lit, in the same spirit as `start-date.ts`:
 * HTML stripping happens in the caller, which already does it for the displayed description. The
 * last part, for the event's details, works on the notes as stored, markup and all: they are shown
 * and edited without the marker, and written back with it.
 */

import { stripHtmlTags } from './format';
import { LINE_ENDING_MARKUP } from './links';
import * as Logger from './logger';
import * as Types from '../config/types';

/**
 * The marker, and every boundary in it is load-bearing.
 *
 * - **No whitespace around the separator.** This is the discriminator that makes the
 *   false-positive claim actually true, and the reason is `Academic Year: 2025` — a
 *   plausible timetable description that a `\s*` grammar reads as a marker and turns into
 *   `(1)` on every event in the calendar half of the year. Prose puts a space after a
 *   colon; a marker does not. The cost is that a tidy `YEAR = 1976` is not recognized,
 *   which is a self-correctable miss against an unexplained corruption a subscribed-feed
 *   user cannot fix at all.
 * - **Start-of-string or whitespace on the left**, so the marker stands as its own token.
 *   This is what rejects `FISCALYEAR=2024` and, more usefully, the query string in a
 *   ticketing link — `https://example.com/?year=2024&…` is otherwise a clean match.
 * - **Exactly four digits, not followed by a word character**, so `YEAR=19766` does not
 *   quietly yield 1976.
 * - **Case-insensitive, and both separators.** `YEAR:1996` and `YEAR=1976` each have a
 *   real proponent on #124, and supporting both costs one character.
 */
const MARKER = /(?:^|\s)year[:=](\d{4})(?!\w)/i;

/** The same pattern, global, for removing every occurrence rather than reading the first. */
const MARKER_GLOBAL = new RegExp(MARKER.source, 'gi');

/**
 * Compiled `year_pattern` values, including ones that failed validation.
 *
 * Mirrors `patternCache` in `text-replace.ts`: `year_pattern` runs on the render path once
 * per event per render, so caching both valid patterns and `null` outcomes avoids compiling
 * on every row and avoids repeating a console warning on every frame.
 */
const patternCache = new Map<string, RegExp | null>();

/**
 * Compiles a user-supplied `year_pattern`, requiring valid regex syntax and at least one
 * capturing group around the four-digit year.
 *
 * Compiled with `i` (never `g`): case-insensitive to agree with `blocklist`, `allowlist`,
 * `replace_pattern` and `remove_location_country`, and non-global so `.exec()` never leaves
 * stateful `lastIndex` on the cached expression.
 *
 * @param pattern - Configured `year_pattern`
 * @returns The compiled expression, or `null` when invalid or missing a capturing group
 */
function compileYearPattern(pattern: string): RegExp | null {
  if (patternCache.has(pattern)) return patternCache.get(pattern) ?? null;

  let compiled: RegExp | null = null;

  try {
    const candidate = new RegExp(pattern, 'i');
    // `(?:<pattern>)|` always matches '' and reports `1 + capturingGroupCount` entries in
    // `exec('')`, catching both bare patterns and non-capturing `(?:...)` groups at compile
    // time before any event text is scanned.
    if ((new RegExp(`(?:${pattern})|`).exec('')?.length ?? 0) < 2) {
      Logger.warn(
        `Ignoring "year_pattern": ${JSON.stringify(pattern)} has no capturing group ` +
          `around the four-digit year. Wrap the year in parentheses, e.g. "(\\d{4})".`,
      );
    } else {
      compiled = candidate;
    }
  } catch {
    Logger.warn(
      `Ignoring "year_pattern": ${JSON.stringify(pattern)} is not a valid regular ` +
        `expression. Birth years are read only from YEAR= markers.`,
    );
  }

  patternCache.set(pattern, compiled);

  return compiled;
}

/**
 * Resolve the configured `year_field` to its effective field.
 *
 * Unset or unrecognized values fall back to `description`, matching the default when a
 * calendar omits `year_field`.
 *
 * @param field - Configured `year_field`
 * @returns `'title'` when explicitly set to `'title'`, otherwise `'description'`
 */
export function resolveYearField(field: Types.YearField | undefined): Types.YearField {
  return field === 'title' ? 'title' : 'description';
}

/**
 * Read a four-digit year from `text` using a calendar's configured `year_pattern`.
 *
 * The first capturing group must match exactly four ASCII digits, matching `YEAR=`'s own
 * four-digit rule so partial numbers (`76`) or longer digit runs (`19766`) are ignored.
 *
 * @param text - Plain description (HTML already stripped) or raw event summary
 * @param pattern - Configured `year_pattern`
 * @returns The four-digit year, or `null` when unset, invalid, unmatched, or not four digits
 */
export function readPatternYear(text: string, pattern: string | undefined): number | null {
  if (typeof pattern !== 'string' || pattern.length === 0) return null;

  const compiled = compileYearPattern(pattern);
  if (!compiled) return null;

  const match = compiled.exec(text);
  const captured = match?.[1];
  if (typeof captured !== 'string' || !/^\d{4}$/.test(captured)) return null;

  return Number(captured);
}

/**
 * The cheapest test that can rule a description out, used to avoid stripping HTML from
 * every event's description on every render when almost none carries a marker.
 *
 * 🚨 This must not be able to produce a false negative, which holds only because HTML
 * stripping cannot *introduce* the letters `year` — tags and entities surround text, they
 * do not spell it. The two inputs that would defeat it are a description entity-encoding
 * the letters themselves (`&#89;EAR=1976`) or a tag inside the word (`Y<b>EAR</b>=1976`).
 * Neither is something a calendar produces.
 *
 * @param rawDescription Description exactly as the calendar delivered it
 * @returns Whether the description is worth stripping and scanning
 */
export function mayCarryAgeMarker(rawDescription: string): boolean {
  return rawDescription.length > 0 && /year/i.test(rawDescription);
}

/**
 * Read the year out of a marker.
 *
 * Expects text with HTML already stripped, because that is what the user typed and sees.
 * Google Calendar's description editor emits `&nbsp;`, so `Born&nbsp;YEAR=1996` has no
 * ordinary space in front of the marker until entities are decoded — and `\s` does match
 * U+00A0 once they are.
 *
 * @param plainDescription Description with tags removed and entities decoded
 * @returns The four-digit year, or null when the description carries no marker
 */
export function readMarkerYear(plainDescription: string): number | null {
  const match = MARKER.exec(plainDescription);
  if (!match) return null;

  return Number(match[1]);
}

/**
 * Remove every marker from a description, and tidy what removing it leaves behind.
 *
 * The leading whitespace is part of the match, so `Born YEAR=1996 in Bristol` closes up
 * to `Born in Bristol` rather than leaving a double space. A marker on its own line
 * leaves an empty line, which the newline collapse removes; a marker that was the *whole*
 * description leaves nothing at all, and the description block is rendered behind a
 * truthiness guard, so that row simply loses its description rather than showing an empty
 * one.
 *
 * Applied whenever the marker is recognized, whether or not a count is shown. The marker
 * is card syntax rather than content, and showing the raw syntax with no number beside it
 * is the worst of the available outcomes.
 *
 * The horizontal-whitespace collapse is what stops `Born  YEAR=1996  in Bristol` from
 * closing up to three spaces: the left boundary consumes exactly one whitespace character
 * and the right side none, so a doubled separator loses one space of four rather than two.
 * It is a post-pass rather than a wider match because consuming the trailing run would
 * eat the boundary the *next* marker needs, and `a YEAR=1900 YEAR=1901 b` would then strip
 * only the first. It deliberately runs over the whole description rather than the seam,
 * which needs a lookbehind to locate — nothing in `src/` uses one, and a lookbehind is a
 * parse-time syntax error on an engine that lacks it, so the whole bundle would fail to
 * load rather than this one feature. The over-reach costs nothing either way: `.description`
 * sets no `white-space`, so the browser already collapses these runs before anyone sees
 * them, and the pass only runs on a description that carried a marker at all.
 *
 * @param plainDescription Description with tags removed and entities decoded
 * @returns The description without its marker
 */
export function stripAgeMarker(plainDescription: string): string {
  return plainDescription
    .replace(MARKER_GLOBAL, '')
    .replace(/[^\S\n]{2,}/g, ' ')
    .replace(/[^\S\n]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * The count to show for one occurrence, or null when there is nothing to show.
 *
 * Suppressing anything below 1 is the guard that earns its place, and it does more work
 * than a plausibility range on the year would. The false positives that actually occur
 * cluster at *recent* years — a feed stamping the current year into every description —
 * which any plausible range admits and which this reduces to a no-op. A future-dated
 * marker likewise vanishes rather than rendering a negative number.
 *
 * There is no upper bound. An age above 150 is implausible for a person and perfectly
 * ordinary for an anniversary, and the four-digit rule already rejects the malformed input
 * an upper bound would be aimed at.
 *
 * @param eventYear Calendar year of this occurrence, in the viewer's own time zone
 * @param markerYear Year read from the marker
 * @returns The count, or null when it would be zero or negative
 */
export function resolveAgeCount(eventYear: number, markerYear: number): number | null {
  const count = eventYear - markerYear;

  return count >= 1 ? count : null;
}

/**
 * Append the count to a title.
 *
 * Appending rather than prefixing is not a matter of taste. `groupEventsByDay` sorts
 * same-time all-day events by `summary.localeCompare`, and that sort runs *after* the
 * display copies are built — so it reads whatever this writes. A suffix sits past the
 * character two titles differ at and leaves the order untouched; a prefix would silently
 * reorder every birthday list on the card. The summary comparison is the last link of a
 * chain that tries entity index first, so it only ever fires within one calendar at one
 * all-day start; two genuinely identical titles then order by count, which is harmless.
 *
 * 🚨 **Two constraints this function does not enforce and cannot, both now live.** They
 * were written here conditionally, against a `title_replace` option that had not been
 * built; #153 and #212 shipped it in v4.1 as `replace_pattern` / `replace_with`, and both
 * requirements are implemented in `groupEventsByDay`:
 *
 * 1. **The rewrite runs before this.** `applyTextReplacement` is applied to the raw
 *    `summary` and it is that result — not the calendar's own title — that arrives here.
 *    A user's pattern therefore sees the title the calendar delivered rather than one the
 *    card has already decorated, so an end-anchored pattern does not have to tolerate a
 *    suffix its author never wrote.
 * 2. **A withheld title suppresses the count entirely**, rather than having one appended.
 *    `groupEventsByDay`'s `titleWithheld` decides that, and calls this only when it is
 *    false. `Busy (50)` announces that the hidden event is a birthday, which is exactly
 *    what #212 asked to be spared.
 *
 * The second is why the empty-title branch below is narrower than it looks. Drawing a bare
 * `(50)` is right for an event that never had a title and a **louder** leak than `Busy (50)`
 * after a deliberate deletion, since a lone bracketed number is nothing else. `titleWithheld`
 * is what tells those apart, and it has to ask the same question this function asks — it
 * tests `.trim()` on both sides for that reason. Testing the replaced title for exact
 * emptiness instead let a blank-but-not-empty result through: `Bin Day` minus
 * `[A-Za-z]+` is whitespace rather than an empty string, which passed the guard, failed the branch below, and rendered
 * the bare count. Keep the two tests spelled the same way.
 *
 * @param summary Title to append to — the calendar's own, or what a rewrite left of it
 * @param count Count to show
 * @returns The title with the count appended
 */
export function appendAgeCount(summary: string, count: number): string {
  const trimmed = summary.trim();

  return trimmed.length > 0 ? `${summary} (${count})` : `(${count})`;
}

/**
 * Whether a title's count is left off because the title itself is: replaced outright, or emptied by
 * a pattern (see `appendAgeCount`).
 *
 * @param summary The calendar's own title
 * @param replaced What the calendar's text replacement made of it
 * @returns Whether no count may be drawn
 */
export function withholdsCount(
  summary: string,
  replaced: { readonly text: string; readonly replacedWholeField: boolean },
): boolean {
  return replaced.replacedWholeField || (summary.trim() !== '' && replaced.text.trim() === '');
}

//-----------------------------------------------------------------------------
// THE NOTES AS STORED
//-----------------------------------------------------------------------------

/**
 * A tag, skipped whole, or a marker as notes hold it before their markup is stripped, with the
 * space before it. A tag's text stops at the next `<`, so notes full of `<` stay cheap to read.
 */
const STORED = /<[^<>]*>|(\r\n|\s|&nbsp;|&#160;|&#xa0;)?(year[:=])(\d{4})(?!\w)/gi;

/** An event's notes, its marker told apart from its words. */
export interface MarkedNotes {
  /** The notes as the details show them: the words, their markup kept, without any marker. */
  readonly body: string;
  /** The year the card counts from, or null where the notes hold no marker. */
  readonly year: number | null;
  /** Every marker as written, the one that counts first. */
  readonly markers: readonly string[];
  /** Set where markup runs through a marker, so `body` is the notes' plain text. */
  readonly plain?: true;
}

/**
 * Rewrites the markers of stored notes and leaves the rest as it is, byte for byte.
 *
 * @param raw The notes as stored
 * @param write What to put in a marker's place, given the space before it and the marker's two parts
 * @returns The notes
 */
function rewriteMarkers(
  raw: string,
  write: (space: string, key: string, digits: string) => string,
): string {
  return raw.replace(
    STORED,
    (
      all: string,
      space: string | undefined,
      key: string | undefined,
      digits: string,
      at: number,
    ) =>
      key === undefined || (!space && at > 0 && raw[at - 1] !== '>')
        ? all
        : write(space ?? '', key, digits),
  );
}

/**
 * Tells an event's notes apart from their marker: the one reading of a marker, which the rows count
 * by and the details show and edit by.
 *
 * It is what `readMarkerYear` finds in the notes' plain text, a line of markup read as a line: the
 * rows run `Cake<br>YEAR=1971` together, where the marker would be no word of its own.
 *
 * @param raw The notes as stored
 * @returns The words, the year and the markers
 */
export function splitNotes(raw: string): MarkedNotes {
  const none: MarkedNotes = { body: raw, year: null, markers: [] };
  if (!mayCarryAgeMarker(raw)) return none;
  const plain = stripHtmlTags(raw.replace(LINE_ENDING_MARKUP, '\n'));
  const year = readMarkerYear(plain);
  if (year === null) return none;

  const markers: string[] = [];
  const body = rewriteMarkers(raw, (_space, key, digits) => {
    markers.push(key + digits);
    return '';
  }).replace(/^(?:[^\S\n]*\r?\n)+/, '');
  const words = (text: string) => text.replace(/\s+/g, '');
  if (words(stripHtmlTags(body)) === words(plain.replace(MARKER_GLOBAL, ''))) {
    return { body: body.trim() === '' ? '' : body, year, markers };
  }
  return { body: stripAgeMarker(plain), year, markers: [`YEAR=${year}`], plain: true };
}

/**
 * The notes to store once their words were edited: the words as written, then the markers the
 * edit did not show, on a line of their own. A marker typed among the words takes their place.
 *
 * @param raw The notes as they were stored
 * @param body The words as edited
 * @returns The notes to store; as they were, byte for byte, where the words did not change
 */
export function editNotes(raw: string, body: string): string {
  const was = splitNotes(raw);
  if (body === was.body) return raw;
  if (was.year === null || splitNotes(body).year !== null) return body;
  const markers = was.markers.join(' ');
  if (body.trim() === '') return markers;
  return `${body}${raw.includes('\r\n') ? '\r\n' : '\n'}${markers}`;
}

/**
 * The notes to store with another year in their marker, or with none.
 *
 * Only the marker that counts changes its year, in its place. Without a year every marker goes, as
 * the next one would count in its place otherwise.
 *
 * @param raw The notes as stored
 * @param year The year to count from, or null for none
 * @returns The notes to store
 */
export function writeYear(raw: string, year: number | null): string {
  const was = splitNotes(raw);
  if (year === was.year) return raw;
  if (year === null) return was.body;
  const digits = String(year).padStart(4, '0');
  if (was.year === null || was.plain) {
    return was.body.trim() === '' ? `YEAR=${digits}` : `${was.body}\nYEAR=${digits}`;
  }
  let first = true;
  return rewriteMarkers(raw, (space, key, old) => {
    const marker = space + key + (first ? digits : old);
    first = false;
    return marker;
  });
}
