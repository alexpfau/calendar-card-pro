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

import { decodeReferences, eachMarkup, removeMarkup } from './format';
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
 * It must not produce a false negative. Markup can hide the word (`Y<b>EAR</b>=1976`), so a
 * description holding any is read without it. One that spells the letters as entities
 * (`&#89;EAR=1976`) is missed; no calendar produces that.
 *
 * @param rawDescription Description exactly as the calendar delivered it
 * @returns Whether the description is worth stripping and scanning
 */
export function mayCarryAgeMarker(rawDescription: string): boolean {
  if (rawDescription.length === 0) return false;
  return (
    /year/i.test(rawDescription) ||
    (rawDescription.includes('<') && /year/i.test(removeMarkup(rawDescription)))
  );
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
 * The stored notes are the truth. The event's details show them without their markers, and an edit
 * there is one small operation on the raw text: {@link editNotes} puts the words changed in their
 * place, {@link writeYear} replaces four digits, or takes the first marker out. Whatever an
 * operation doesn't name stays byte for byte, markup, line endings and further markers included.
 */

/** Where one marker stands in the notes as stored. */
interface Marker {
  /** The marker as read, `YEAR=1976`, whatever markup runs through it. */
  readonly text: string;
  /** Its characters, each from where to where in the raw notes. The last four are its digits. */
  readonly chars: ReadonlyArray<readonly [at: number, end: number]>;
}

/** An event's notes, told apart from their markers. */
export interface MarkedNotes {
  /** The notes as the details show them: the words, their markup kept, without any marker. */
  readonly body: string;
  /** The year the card counts from, or null where the notes hold no marker. */
  readonly year: number | null;
  /** Every marker as written, the one that counts first. */
  readonly markers: readonly string[];
}

/** The four digits of a marker as written, `0089` as such. */
export const digitsOf = (marker: string): string => marker.slice(-4);

/** A character reference, or what a browser may read as one. */
const REFERENCE = /&(?:#\d+|#x[\da-f]+|[a-z][a-z\d]*);?/giy;

/** Whether a tag ends a line, `LINE_ENDING_MARKUP` as a test of one piece. */
const endsLine = (tag: string): boolean => tag.replace(LINE_ENDING_MARKUP, '') === '';

/**
 * The markers in stored notes, found in the text a reader sees and led back to the raw one.
 *
 * What a reader sees is the notes with their markup removed and their references decoded, a line of
 * markup read as a line: the rows run `Cake<br>YEAR=1971` together, where the marker would be no
 * word of its own.
 *
 * @param raw The notes as stored
 * @returns The markers, in order
 */
function markersIn(raw: string): Marker[] {
  if (!mayCarryAgeMarker(raw)) return [];
  let text = '';
  const at: number[] = [];
  const end: number[] = [];
  const put = (shown: string, from: number, to: number) => {
    for (const unit of shown.split('')) {
      text += unit;
      at.push(from);
      end.push(to);
    }
  };
  const read = (from: number, to: number) => {
    for (let index = from; index < to;) {
      REFERENCE.lastIndex = index;
      const reference = raw[index] === '&' ? REFERENCE.exec(raw)?.[0] : undefined;
      const next = index + (reference && index + reference.length <= to ? reference.length : 1);
      put(next > index + 1 ? decodeReferences(raw.slice(index, next)) : raw[index], index, next);
      index = next;
    }
  };
  let done = 0;
  eachMarkup(raw, (from, to) => {
    read(done, from);
    if (endsLine(raw.slice(from, to))) put('\n', from, to);
    done = to;
  });
  read(done, raw.length);

  const markers: Marker[] = [];
  for (const match of text.matchAll(MARKER_GLOBAL)) {
    const last = match.index! + match[0].length;
    const first = last - match[0].trimStart().length;
    markers.push({
      text: text.slice(first, last),
      chars: at.slice(first, last).map((from, index) => [from, end[first + index]] as const),
    });
  }
  return markers;
}

/** Horizontal space, a non-breaking one included. */
const SPACE = /[^\S\r\n]/;
/** What ends a line right before a place, and right after one. */
const BREAK_BEFORE = /(?:\r\n|\n|\r|<br\s*\/?>)$/i;
const BREAK_AFTER = /^(?:\r\n|\n|\r|<br\s*\/?>)/i;
/** A space right before a place: one character, or the reference HTML writes for it. */
const SPACE_BEFORE = /(?:[^\S\r\n]|&nbsp;|&#160;|&#xa0;)$/i;
/** An element opened right before a place. */
const OPENED = /<(p|div|li)(?:\s[^<>]*)?>$/i;

/** How far around a marker its seam is looked for: past the longest tag that opens a paragraph. */
const AROUND = 500;

/**
 * Marks what goes with a marker taken out: its characters, and the seam it leaves. One alone on its
 * line takes its line along, one alone in its paragraph the paragraph, and one among words the
 * space that parted it from them. Nothing else is touched.
 *
 * @param raw The notes as stored
 * @param marker The marker
 * @param gone What is taken out so far, a flag for every character; marked here
 */
function takeOut(raw: string, marker: Marker, gone: Uint8Array): void {
  for (const [from, to] of marker.chars) gone.fill(1, from, to);
  const from = marker.chars[0][0];
  const to = marker.chars[marker.chars.length - 1][1];
  // What still stands on either side, and where each of its characters is.
  const before: number[] = [];
  for (let at = from - 1; at >= 0 && before.length < AROUND; at--) if (!gone[at]) before.push(at);
  before.reverse();
  const after: number[] = [];
  for (let at = to; at < raw.length && after.length < AROUND; at++) if (!gone[at]) after.push(at);
  const left = before.map((at) => raw[at]).join('');
  const right = after.map((at) => raw[at]).join('');
  const drop = (places: number[]) => places.forEach((at) => (gone[at] = 1));
  const dropLeft = (count: number) => count && drop(before.slice(-count));

  // Markup inside the marker stays, so what is around it stays its neighbor too.
  const whole = marker.chars.every(([at], index, all) => index === 0 || at === all[index - 1][1]);
  let indent = 0;
  while (indent < left.length && SPACE.test(left[left.length - 1 - indent])) indent++;
  let trail = 0;
  while (trail < right.length && SPACE.test(right[trail])) trail++;
  const start = left.slice(0, left.length - indent);
  const rest = right.slice(trail);
  const breakBefore = BREAK_BEFORE.exec(start)?.[0] ?? '';
  const breakAfter = BREAK_AFTER.exec(rest)?.[0] ?? '';

  const element = whole ? OPENED.exec(start) : null;
  const close = element && new RegExp(`^</${element[1]}\\s*>`, 'i').exec(rest);
  if (element && close) {
    dropLeft(indent + element[0].length);
    drop(after.slice(0, trail + close[0].length));
  } else if (whole && (breakBefore || start === '') && (breakAfter || rest === '')) {
    dropLeft(indent + breakBefore.length);
    drop(after.slice(0, trail + (breakBefore ? 0 : breakAfter.length)));
  } else {
    const space = SPACE_BEFORE.exec(left)?.[0].length ?? 0;
    if (space) dropLeft(space);
    else if (trail && (breakBefore || start === '')) drop(after.slice(0, 1));
  }
}

/** Notes read once: the same few are read again on every draw, by each row and by the details. */
const readNotes = new Map<string, MarkedNotes & { readonly gone: Uint8Array | null }>();

/**
 * Tells an event's notes apart from their markers: the one reading of a marker, which the rows count
 * by and the details show and edit by.
 *
 * @param raw The notes as stored
 * @returns The words, the year and the markers
 */
export function splitNotes(raw: string): MarkedNotes {
  return read(raw);
}

/** {@link splitNotes}, with a flag for every character the words leave out. */
function read(raw: string): MarkedNotes & { readonly gone: Uint8Array | null } {
  const known = readNotes.get(raw);
  if (known) return known;
  const markers = markersIn(raw);
  if (markers.length === 0) return { body: raw, year: null, markers: [], gone: null };
  const gone = new Uint8Array(raw.length);
  // From the last, so a marker's neighbor is what stays once those after it are out.
  for (let index = markers.length - 1; index >= 0; index--) takeOut(raw, markers[index], gone);
  const body = keep(raw, gone);
  const texts = markers.map((marker) => marker.text);
  const notes = {
    body: body.trim() === '' ? '' : body,
    year: Number(digitsOf(texts[0])),
    markers: texts,
    gone,
  };
  if (readNotes.size >= 200) readNotes.clear();
  if (raw.length < 10_000) readNotes.set(raw, notes);
  return notes;
}

/** Raw text without the characters flagged. */
function keep(raw: string, gone: Uint8Array): string {
  let kept = '';
  let from = 0;
  for (let at = 0; at <= raw.length; at++) {
    if (at < raw.length && !gone[at]) continue;
    kept += raw.slice(from, at);
    from = at + 1;
  }
  return kept;
}

/** Text with the line breaks a text field gives back: a `<textarea>` turns every one into `\n`. */
export const fieldText = (text: string): string => text.replace(/\r\n?/g, '\n');

/** Whether two notes say the same to who edits them: the same words, and the same markers. */
const sameNotes = (one: MarkedNotes, other: MarkedNotes): boolean =>
  fieldText(one.body) === fieldText(other.body) &&
  one.markers.length === other.markers.length &&
  one.markers.every((marker, index) => marker === other.markers[index]);

/**
 * The notes to store after an edit: as they were when the details opened, byte for byte, once words
 * and markers are what they were then, however the edit got back there.
 *
 * @param edited The notes after the edit
 * @param opened The notes as they were when the details opened
 * @returns The notes to store
 */
export function settleNotes(edited: string, opened: string): string {
  return sameNotes(splitNotes(edited), splitNotes(opened)) ? opened : edited;
}

/**
 * The notes to store once their words were edited. Only what changed between the old words and the
 * new changes in the raw notes, so the markers keep their places and their spelling. Where an edit
 * leaves a marker no place to stand as a word of its own, the markers go to a line at the end. A
 * marker typed among the words takes the place of all of them.
 *
 * @param raw The notes as they were stored
 * @param words The words as edited, their line breaks `\n`
 * @returns The notes to store; as they were, byte for byte, where the words did not change
 */
export function editNotes(raw: string, words: string): string {
  const { body, markers, gone } = read(raw);
  const old = fieldText(body);
  if (words === old) return raw;
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  const typed = words.replace(/\n/g, eol);

  // Where each of the old words' characters stands in the raw notes; a line break is one of them.
  const at: number[] = [];
  const end: number[] = [];
  if (body !== '') {
    for (let index = 0; index < raw.length; index++) {
      if (gone?.[index]) continue;
      const pair = raw[index] === '\r' && raw[index + 1] === '\n' && !gone?.[index + 1];
      at.push(index);
      end.push(index + (pair ? 2 : 1));
      if (pair) index++;
    }
  }
  let same = 0;
  const shorter = Math.min(old.length, words.length);
  while (same < shorter && old[same] === words[same]) same++;
  let tail = 0;
  while (tail < shorter - same && old[old.length - 1 - tail] === words[words.length - 1 - tail])
    tail++;
  const from = same ? end[same - 1] : 0;
  const to = tail ? at[old.length - tail] : raw.length;
  const put = words.slice(same, words.length - tail).replace(/\n/g, eol);
  // What stood between without being shown stays: before what was typed there, or after it.
  let unseen = '';
  for (let index = from; index < to; index++) if (gone?.[index]) unseen += raw[index];
  const head = raw.slice(0, from);
  const foot = raw.slice(to);

  if (markers.length === 0) return head + put + foot;
  if (splitNotes(typed).year !== null) return typed;
  if (words.trim() === '') return markers.join(' ');
  const wanted: MarkedNotes = { body: words, year: null, markers };
  for (const edited of [head + put + unseen + foot, head + unseen + put + foot]) {
    if (sameNotes(splitNotes(edited), wanted)) return edited;
  }
  return withLine(typed, markers.join(' '), eol);
}

/** Notes with a line at their end. */
const withLine = (notes: string, line: string, eol: string): string =>
  notes.trim() === '' ? line : notes + eol + line;

/**
 * The notes to store with another year in the marker that counts, or with that marker taken out.
 *
 * A year replaces four digits and nothing else. Taken out, a marker goes with its own line where it
 * stood alone; a further one stays, and the card counts from it then.
 *
 * @param raw The notes as stored
 * @param year The year to count from, or null to take the marker out
 * @returns The notes to store
 */
export function writeYear(raw: string, year: number | null): string {
  const [marker] = markersIn(raw);
  if (year === null) {
    if (!marker) return raw;
    const gone = new Uint8Array(raw.length);
    takeOut(raw, marker, gone);
    return keep(raw, gone);
  }
  const digits = String(year).padStart(4, '0');
  if (!marker) return withLine(raw, `YEAR=${digits}`, raw.includes('\r\n') ? '\r\n' : '\n');
  if (digitsOf(marker.text) === digits) return raw;
  return marker.chars
    .slice(-4)
    .reduceRight(
      (text, [at, end], index) => text.slice(0, at) + digits[index] + text.slice(end),
      raw,
    );
}

/** The zero of each script a keyboard types digits in: Arabic, Persian, Hindi, Bengali, Thai, wide. */
const ZEROS = [0x660, 0x6f0, 0x966, 0x9e6, 0xe50, 0xff10];

/**
 * A year as typed: four digits, in any script a keyboard types them in, from 1000 to a year that
 * can still count something.
 *
 * @param typed What was typed
 * @param latest The latest year there is anything to count from, the event's own
 * @returns The year; null for an empty field, undefined for anything that is no such year
 */
export function typedYear(typed: string, latest: number): number | null | undefined {
  if (typed === '') return null;
  const plain = typed.trim().replace(/[\u0660-\uff19]/g, (unit) => {
    const zero = ZEROS.find((each) => unit.charCodeAt(0) >= each && unit.charCodeAt(0) < each + 10);
    return zero === undefined ? unit : String(unit.charCodeAt(0) - zero);
  });
  if (!/^\d{4}$/.test(plain)) return undefined;
  const year = Number(plain);
  return year >= 1000 && year <= latest ? year : undefined;
}

/**
 * The year an event counts from: the one its calendar's `year_pattern` finds, else its marker's.
 *
 * @param event The event's own title and notes, as stored
 * @param plain Its notes without markup, read only for a pattern that looks there
 * @param entry The calendar's options
 * @returns The year, or null for none
 */
export function countedFrom(
  event: { readonly summary?: string | null; readonly description?: string | null },
  plain: () => string,
  entry: { readonly year_pattern?: string; readonly year_field?: Types.YearField } | undefined,
): number | null {
  const pattern = entry?.year_pattern;
  const found =
    typeof pattern === 'string' && pattern.length > 0
      ? readPatternYear(
          resolveYearField(entry?.year_field) === 'title' ? (event.summary ?? '') : plain(),
          pattern,
        )
      : null;
  return found ?? splitNotes(event.description ?? '').year;
}
