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

import { decodeReferences, removeMarkup } from './format';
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
 * description holding any is read without it, and one that holds a character by its number, which
 * may be a letter of the word (`&#89;EAR=1976`), is always read.
 *
 * @param rawDescription Description exactly as the calendar delivered it
 * @returns Whether the description is worth stripping and scanning
 */
export function mayCarryAgeMarker(rawDescription: string): boolean {
  if (rawDescription.length === 0) return false;
  return (
    /year/i.test(rawDescription) ||
    rawDescription.includes('&#') ||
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
 * One marker where it stands in the notes as stored: its raw text, and the space or line break that
 * parts it from the words around it, which goes unshown with it.
 */
export interface Marker {
  /** The marker as read, `YEAR=1976`, whatever markup runs through it. */
  readonly text: string;
  /** Its raw text, with any markup that runs through it. */
  readonly raw: string;
  /** Its four digits in `raw`, each from where to where: one may be a character reference. */
  readonly digits: ReadonlyArray<readonly [at: number, end: number]>;
  /** The markup in `raw` alone, which stays when the marker is taken out. */
  readonly tags: string;
  /** What parts it from the words before it, and from those after it. */
  readonly lead: string;
  readonly trail: string;
  /** Whether nothing stands before `lead`, or after `trail`. */
  readonly first: boolean;
  readonly last: boolean;
}

/** An event's notes taken apart: put together again in order, the pieces are the notes as stored. */
export interface MarkedNotes {
  /** The words as stored, markup and all, and the markers between them, words first and last. */
  readonly pieces: ReadonlyArray<string | Marker>;
  /** The words as the details show them: every piece but the markers. */
  readonly body: string;
  /** The year the card counts from, or null where the notes hold no marker. */
  readonly year: number | null;
  /** Every marker as written, the one that counts first. */
  readonly markers: readonly string[];
}

/** The four digits of a marker as written, `0089` as such. */
export const digitsOf = (marker: string): string => marker.slice(-4);

/** A character reference, or what a browser may read as one. */
const REFERENCE = /&(?:#\d+|#x[\da-f]+|[a-z][a-z\d]*);?/iy;

/** What may follow a `<` that opens markup, as `removeMarkup` reads it. */
const OPENS_MARKUP = /[a-z/!?]/i;

/** Tags a browser parts text at: a line of its own, a cell, a paragraph. */
const PARTS =
  /^<\/?(?:address|article|aside|blockquote|br|caption|center|dd|details|div|dl|dt|figure|footer|form|h[1-6]|header|hr|li|main|nav|ol|p|pre|section|summary|table|tbody|td|tfoot|th|thead|tr|ul)(?![\w-])/i;

/**
 * Where the markup that opens at a `<` ends, a quoted attribute read whole: its `>` ends nothing.
 *
 * @param raw The notes as stored
 * @param at Where the `<` stands
 * @param last Where the last `>` and each last quote stand, past which nothing need be looked for
 * @returns The place after it, or -1 where the `<` opens nothing
 */
function markupEnd(raw: string, at: number, last: Readonly<Record<'>' | '"' | "'", number>>) {
  const next = raw.charAt(at + 1);
  if (!OPENS_MARKUP.test(next) || last['>'] <= at) return -1;
  if (raw.startsWith('<!--', at)) {
    const close = raw.indexOf('-->', at + 4);
    if (close !== -1) return close + 3;
  }
  const plain = raw.indexOf('>', at + 2) + 1 || -1;
  if (next === '!' || next === '?') return plain;
  // A quote opens a value only after its `=`; one that never closes is no quote.
  let value = false;
  for (let index = at + 2; index <= last['>']; index++) {
    const unit = raw[index];
    if (unit === '>') return index + 1;
    if (value && (unit === '"' || unit === "'")) {
      if (last[unit] <= index) return plain;
      index = raw.indexOf(unit, index + 1);
      value = false;
    } else if (!/\s/.test(unit)) {
      value = unit === '=';
    }
  }
  return plain;
}

/** A marker's characters, each from where to where in the raw notes. */
type Found = ReadonlyArray<readonly [at: number, end: number]>;

/**
 * The markers in stored notes, found in the text a reader sees and led back to the raw one.
 *
 * What a reader sees is the notes with their markup removed and their references decoded, parted
 * where a browser parts them: the rows run `Cake<br>YEAR=1971` together, where the marker would be
 * no word of its own.
 *
 * @param raw The notes as stored
 * @returns The markers, in order: each as read, and where its characters stand
 */
function findMarkers(raw: string): Array<{ text: string; chars: Found }> {
  if (!mayCarryAgeMarker(raw)) return [];
  let text = '';
  const chars: Array<readonly [at: number, end: number]> = [];
  const put = (shown: string, at: number, end: number) => {
    text += shown;
    for (let unit = 0; unit < shown.length; unit++) chars.push([at, end]);
  };
  const last = {
    '>': raw.lastIndexOf('>'),
    '"': raw.lastIndexOf('"'),
    "'": raw.lastIndexOf("'"),
  };
  for (let at = 0; at < raw.length;) {
    const end = raw[at] === '<' ? markupEnd(raw, at, last) : -1;
    if (end !== -1) {
      if (PARTS.test(raw.slice(at, Math.min(end, at + 20)))) put('\n', at, end);
      at = end;
      continue;
    }
    REFERENCE.lastIndex = at;
    const reference = raw[at] === '&' ? REFERENCE.exec(raw)?.[0] : undefined;
    const next = at + (reference?.length ?? 1);
    put(reference ? decodeReferences(reference) : raw[at], at, next);
    at = next;
  }
  return Array.from(text.matchAll(MARKER_GLOBAL), (match) => {
    const end = match.index! + match[0].length;
    const at = end - match[0].trimStart().length;
    return { text: text.slice(at, end), chars: chars.slice(at, end) };
  });
}

/** What ends a line right before a place, and right after one. */
const BREAK_BEFORE = /(?:\r\n|\n|\r|<br\b[^<>]*>)$/i;
const BREAK_AFTER = /^(?:\r\n|\n|\r|<br\b[^<>]*>)/i;
/** The spaces right before a place, and the last of them, which HTML may write as a reference. */
const SPACES_BEFORE = /[^\S\r\n]*$/;
const SPACES_AFTER = /^[^\S\r\n]*/;
const SPACE_BEFORE = /(?:[^\S\r\n]|&nbsp;|&#160;|&#xa0;)$/i;
/** A tag that opens or closes right beside a place. */
const OPENS_BEFORE = /<([a-z][\w-]*)(?:\s[^<>]*)?>$/i;
const CLOSES_AFTER = /^<\/([a-z][\w-]*)\s*>/i;

/** How far from a marker what parts it is looked for. */
const AROUND = 500;

/** Notes read once: the same few are read again on every draw, by each row and by the details. */
const readNotes = new Map<string, MarkedNotes>();

/**
 * Takes an event's notes apart: the one reading of a marker, which the rows count by and the details
 * show and edit by.
 *
 * What parts a marker from the words goes with it. One alone on its line takes the line break, one
 * among words a space, so the words close up where it stood.
 *
 * @param raw The notes as stored
 * @returns The notes, their words and their markers
 */
export function splitNotes(raw: string): MarkedNotes {
  const known = readNotes.get(raw);
  if (known) return known;
  const found = findMarkers(raw);
  if (found.length === 0) return { pieces: [raw], body: raw, year: null, markers: [] };

  const pieces: Array<string | Marker> = [];
  let done = 0;
  found.forEach(({ text, chars }, index) => {
    let at = chars[0][0];
    let end = chars[chars.length - 1][1];
    const limit = found[index + 1]?.chars[0][0] ?? raw.length;
    let tags = '';
    const open: string[] = [];
    chars.forEach(([from], unit) => {
      if (unit === 0 || chars[unit - 1][1] === from) return;
      const between = raw.slice(chars[unit - 1][1], from);
      tags += between;
      for (const [, close, name] of between.matchAll(/<(\/?)([a-z][\w-]*)/gi)) {
        if (!close) open.push(name.toLowerCase());
        else if (open[open.length - 1] === name.toLowerCase()) open.pop();
        else {
          // Opened right before the marker, so it goes with it.
          const opener = OPENS_BEFORE.exec(raw.slice(Math.max(done, at - AROUND), at));
          if (opener?.[1].toLowerCase() !== name.toLowerCase()) continue;
          at -= opener[0].length;
          tags = opener[0] + tags;
        }
      }
    });
    while (open.length > 0) {
      const closer = CLOSES_AFTER.exec(raw.slice(end, Math.min(limit, end + AROUND)));
      if (closer?.[1].toLowerCase() !== open.pop()) break;
      end += closer![0].length;
      tags += closer![0];
    }

    // What stands before it on its line, and after it, as far as another marker.
    const left = raw.slice(Math.max(done, at - AROUND), at);
    const right = raw.slice(end, Math.min(limit, end + AROUND));
    const indent = SPACES_BEFORE.exec(left)![0];
    const spaces = SPACES_AFTER.exec(right)![0];
    const near = left.slice(0, left.length - indent.length);
    const far = right.slice(spaces.length);
    const breakBefore = BREAK_BEFORE.exec(near)?.[0] ?? '';
    const breakAfter = BREAK_AFTER.exec(far)?.[0] ?? '';
    const startsLine = near === '' ? done === 0 || lineOver(pieces) : breakBefore !== '';
    const endsLine = far === '' ? limit === raw.length : breakAfter !== '';
    let lead = '';
    let trail = '';
    if (startsLine && endsLine) {
      lead = breakBefore + indent;
      trail = spaces + (breakBefore ? '' : breakAfter);
    } else {
      lead = SPACE_BEFORE.exec(left)?.[0] ?? '';
      // Its markup would stand there in its place, so the space after it stays.
      if (!lead && startsLine && !tags) trail = spaces.slice(0, 1);
    }

    const from = at;
    pieces.push(raw.slice(done, at - lead.length), {
      text,
      raw: raw.slice(at, end),
      digits: chars.slice(-4).map(([start, stop]) => [start - from, stop - from] as const),
      tags,
      lead,
      trail,
      first: at === lead.length,
      last: end + trail.length === raw.length,
    });
    done = end + trail.length;
  });
  pieces.push(raw.slice(done));

  const markers = found.map(({ text }) => text);
  const notes: MarkedNotes = {
    pieces,
    body: pieces.filter((piece) => typeof piece === 'string').join(''),
    year: Number(digitsOf(markers[0])),
    markers,
  };
  if (readNotes.size >= 200) readNotes.clear();
  if (raw.length < 10_000) readNotes.set(raw, notes);
  return notes;
}

/** Whether nothing but markers stands on the line that the pieces so far end on. */
function lineOver(pieces: ReadonlyArray<string | Marker>): boolean {
  for (let index = pieces.length - 1; index >= 0; index--) {
    const piece = pieces[index];
    if (typeof piece !== 'string') {
      if (BREAK_BEFORE.test(piece.trail) || BREAK_AFTER.test(piece.lead)) return true;
      continue;
    }
    const line = piece.slice(piece.length - SPACES_BEFORE.exec(piece)![0].length);
    if (line !== piece) return BREAK_BEFORE.test(piece.slice(0, piece.length - line.length));
  }
  return true;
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
