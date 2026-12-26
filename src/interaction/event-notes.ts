/**
 * An event's notes while its details are open: the raw notes as one list of pieces, which lives as
 * long as the draft, words and markers in the order they are stored (`event-age.ts` › `splitNotes`).
 *
 * The notes' field and the year's row are two views of that list, and every change is one splice on
 * it. What is typed changes the words where it is typed ({@link typeNotes}). A year is a state of
 * its marker, its digits or taken out ({@link setYear}), and the marker keeps its place in the list
 * either way, so the same year back is the same bytes back. Nothing is ever worked out again from
 * what is shown, so nothing that isn't shown can go missing: {@link storedNotes} only puts the
 * pieces together.
 *
 * No DOM and no Lit.
 */

import { type Marker, digitsOf, splitNotes } from '../utils/event-age';

/** What the list looked like when the field held a text: an undo leads back to it. */
interface Seen {
  readonly shown: string;
  readonly pieces: ReadonlyArray<string | number>;
}

/** The notes of a draft. */
export interface Notes {
  /** Every marker the draft has held, those taken out included; a piece names one by its place. */
  readonly markers: readonly Marker[];
  /** Each marker's digits now, or null once taken out. */
  readonly years: ReadonlyArray<string | null>;
  /** The markers taken out, in the order they were, each with the digits it had. */
  readonly out: ReadonlyArray<readonly [marker: number, digits: string]>;
  /** The raw words, and between them the markers, by their place in `markers`. */
  readonly pieces: ReadonlyArray<string | number>;
  /** How many markers the words alone read as at the start: none, but where taking one out joins some. */
  readonly native: number;
  /** How new lines are written. */
  readonly eol: string;
  /** The states the field went through, the last one last. */
  readonly seen: readonly Seen[];
}

/** How many states of the field are kept for an undo. */
const SEEN = 100;

/** Text as a text field holds it: a `<textarea>` turns every line ending into `\n`. */
const inField = (text: string): string => text.replace(/\r\n?/g, '\n');

/**
 * Opens notes for editing.
 *
 * @param raw The notes as stored
 * @returns The notes; {@link storedNotes} gives back `raw`
 */
export function openNotes(raw: string): Notes {
  const markers: Marker[] = [];
  const pieces = splitNotes(raw).pieces.map((piece) =>
    typeof piece === 'string' ? piece : markers.push(piece) - 1,
  );
  const notes: Notes = {
    markers,
    years: markers.map(({ text }) => digitsOf(text)),
    out: [],
    pieces,
    native: splitNotes(words(pieces)).markers.length,
    eol: raw.includes('\r\n') ? '\r\n' : '\n',
    seen: [],
  };
  return { ...notes, seen: [{ shown: shownNotes(notes), pieces }] };
}

/** The raw words alone. */
const words = (pieces: Notes['pieces']): string =>
  pieces.filter((piece) => typeof piece === 'string').join('');

/**
 * What the notes' field holds: the words, without the markers.
 *
 * @param notes The notes
 * @returns The text, its line endings as a text field has them
 */
export const shownNotes = (notes: Notes): string => inField(words(notes.pieces));

/** One change to what the field holds: what goes, from where to where, and what comes. */
type Splice = readonly [from: number, to: number, put: string];

/** The most a change is compared piece by piece for; past it, all between its ends is replaced. */
const COMPARED = 250_000;

/**
 * What an input changed in the field. One input changes one place, which ends at the caret; a tool
 * that rewrites several at once is compared word by word, so what it left alone stays untouched.
 *
 * @param was What the field held
 * @param now What it holds
 * @param caret Where the caret stands now
 * @returns The changes, first to last
 */
function changes(was: string, now: string, caret: number | null): Splice[] {
  const most = Math.min(was.length, now.length);
  let tail = 0;
  const after = caret === null ? -1 : now.length - caret;
  if (after >= 0 && after <= most && was.endsWith(now.slice(now.length - after))) tail = after;
  let head = 0;
  while (head < most - tail && was[head] === now[head]) head++;
  while (tail < most - head && was[was.length - 1 - tail] === now[now.length - 1 - tail]) tail++;

  const old = was.slice(head, was.length - tail);
  const put = now.slice(head, now.length - tail);
  const from = old.match(/[^\s\w]|\w+|\s/g) ?? [];
  const to = put.match(/[^\s\w]|\w+|\s/g) ?? [];
  if (from.length * to.length === 0 || from.length * to.length > COMPARED) {
    return [[head, head + old.length, put]];
  }
  // The longest run of words both have, in order.
  const width = to.length + 1;
  const common = new Uint32Array((from.length + 1) * width);
  for (let i = from.length - 1; i >= 0; i--) {
    for (let j = to.length - 1; j >= 0; j--) {
      common[i * width + j] =
        from[i] === to[j]
          ? common[(i + 1) * width + j + 1] + 1
          : Math.max(common[(i + 1) * width + j], common[i * width + j + 1]);
    }
  }
  const splices: Splice[] = [];
  let at = head;
  let open: [number, number, string] | undefined;
  for (let i = 0, j = 0; i < from.length || j < to.length;) {
    if (i < from.length && j < to.length && from[i] === to[j]) {
      if (open) splices.push(open);
      open = undefined;
      at += from[i].length;
      i++;
      j++;
      continue;
    }
    open ??= [at, at, ''];
    const drops =
      j >= to.length ||
      (i < from.length && common[(i + 1) * width + j] >= common[i * width + j + 1]);
    if (drops) {
      at += from[i].length;
      open[1] = at;
      i++;
    } else {
      open[2] += to[j];
      j++;
    }
  }
  if (open) splices.push(open);
  return splices;
}

/** Where a place in what the field shows of a raw text stands in that text. */
function rawPlace(text: string, place: number): number {
  let at = 0;
  for (let shown = 0; shown < place; shown++) at += text.startsWith('\r\n', at) ? 2 : 1;
  return at;
}

/**
 * Applies one change to the list. The words change; every marker stays, between the words it stood
 * between. Typed right where a marker stands, words go on the side its space or line break is on.
 */
function splice(notes: Notes, pieces: Notes['pieces'], [from, to, put]: Splice): Notes['pieces'] {
  const typed = put.replace(/\n/g, notes.eol);
  let start = 0;
  let placed = false;
  return pieces.map((piece, index) => {
    if (typeof piece === 'number') return piece;
    const end = start + inField(piece).length;
    const cutFrom = Math.max(from, start);
    const cutTo = Math.min(to, end);
    const next = pieces[index + 1];
    // At its end, only where the marker that follows has what parts it on this side.
    const here =
      !placed &&
      from >= start &&
      (from < end ||
        (from === end &&
          (typeof next !== 'number' || notes.markers[next].lead !== '' || lone(notes, next))));
    const text =
      cutTo > cutFrom || here
        ? piece.slice(0, rawPlace(piece, Math.min(cutFrom, end) - start)) +
          (here ? typed : '') +
          piece.slice(rawPlace(piece, Math.max(cutTo, Math.min(cutFrom, end)) - start))
        : piece;
    placed ||= here;
    start = end;
    return text;
  });
}

/** Whether a marker has nothing that parts it from the words, as one alone in a paragraph. */
const lone = ({ markers }: Notes, marker: number): boolean =>
  markers[marker].lead === '' && markers[marker].trail === '' && !markers[marker].first;

/**
 * Takes what was typed into the notes' field.
 *
 * @param notes The notes
 * @param now What the field holds now
 * @param caret Where the caret stands in it
 * @returns The notes
 */
export function typeNotes(notes: Notes, now: string, caret: number | null): Notes {
  const was = shownNotes(notes);
  if (now === was) return notes;
  // Back to what the field held before, by an undo or by hand: the pieces it stood for, exactly.
  const before = [...notes.seen].reverse().find(({ shown }) => shown === now);
  const pieces = before
    ? [
        ...before.pieces,
        // A marker the list has gained since stays at its end.
        ...notes.pieces.filter(
          (piece) => typeof piece === 'number' && !before.pieces.includes(piece),
        ),
      ]
    : changes(was, now, caret).reduceRight<Notes['pieces']>(
        (list, change) => splice(notes, list, change),
        notes.pieces,
      );
  const seen = [...notes.seen, { shown: now, pieces }];
  // The first is what the details opened with, and stays.
  if (seen.length > SEEN) seen.splice(1, seen.length - SEEN);
  return { ...notes, pieces, seen };
}

/** Whether the words hold a marker themselves, one typed since: it takes the place of the others. */
const typedMarker = ({ pieces, native }: Notes): boolean =>
  splitNotes(words(pieces)).markers.length > native;

/**
 * The notes once their field is left: a marker typed into them is told apart from the words, as the
 * ones they opened with are.
 *
 * @param notes The notes
 * @returns The notes
 */
export const leaveNotes = (notes: Notes): Notes =>
  typedMarker(notes) ? openNotes(storedNotes(notes)) : notes;

/** A marker's raw text with the digits it has now. */
function written({ text, raw, digits }: Marker, year: string): string {
  if (year === digitsOf(text)) return raw;
  return digits.reduceRight(
    (marker, [at, end], index) => marker.slice(0, at) + year[index] + marker.slice(end),
    raw,
  );
}

/** What may stand right before a marker, so that it is a word of its own. */
const PARTED = /(?:^|\s|>|&nbsp;|&#160;|&#xa0;)$/i;

/**
 * The notes to store.
 *
 * A marker is a word of its own, or it counts for nothing. Where the words around one were joined,
 * so that it can't stand between them any longer, it goes to a line at the end, and any after it
 * too, so that the same one still counts. The list keeps its place, should the words part again.
 *
 * @param notes The notes
 * @returns The raw notes
 */
export function storedNotes(notes: Notes): string {
  const { markers, years, pieces, eol } = notes;
  const typed = typedMarker(notes);
  const live = (piece: string | number): piece is number =>
    typeof piece === 'number' && !typed && years[piece] !== null;
  const order = pieces.filter(live);
  const names = (marker: number) => markers[marker].text.slice(0, -4) + years[marker];

  /** The pieces together, the markers from one on moved to a line at the end; parted anew if asked. */
  const build = (moved: number, mend: boolean): { raw: string; bad: number } => {
    let raw = '';
    let bad = moved;
    pieces.forEach((piece, index) => {
      if (typeof piece === 'string') {
        raw += piece;
        return;
      }
      const marker = markers[piece];
      const place = order.indexOf(piece);
      if (!live(piece) || place >= moved) {
        raw += marker.tags;
        return;
      }
      const rest = pieces.slice(index + 1);
      const parted = raw !== '' || marker.first ? marker.lead : '';
      const follows = rest.some((each) => each !== '' && (typeof each === 'string' || live(each)));
      raw += parted;
      if (mend && !PARTED.test(raw)) {
        if (marker.trail) bad = Math.min(bad, place);
        raw += ' ';
      }
      raw += written(marker, years[piece]!) + (follows || marker.last ? marker.trail : '');
      const next = rest.find((each) => each !== '');
      if (!marker.trail && typeof next === 'string' && /^\w/.test(next)) bad = Math.min(bad, place);
    });
    if (moved < order.length) {
      const line = order.slice(moved).map(names).join(' ');
      raw = raw.trim() === '' ? line : raw + eol + line;
    }
    return { raw, bad };
  };

  // Read back as the card will read it. Markup typed around a marker may swallow it even once it is
  // parted from the words, and then a line at the end is left for all of them.
  const wanted = order.map(names).join(' ');
  const reads = (raw: string) => typed || splitNotes(raw).markers.join(' ') === wanted;
  const { raw } = build(order.length, false);
  if (reads(raw)) return raw;
  const mended = build(order.length, true);
  const moved = mended.bad < order.length ? build(mended.bad, true) : mended;
  return reads(moved.raw) ? moved.raw : build(0, true).raw;
}

/** The place of the marker that counts, or undefined for none. */
const counting = ({ pieces, years }: Notes): number | undefined =>
  pieces.find((piece): piece is number => typeof piece === 'number' && years[piece] !== null);

/**
 * Sets the year the event counts from, or takes its marker out.
 *
 * A year replaces the digits of the marker that counts. One that was taken out comes back in its
 * place, as it was where the year is the same; only notes that never held one gain a line.
 *
 * @param notes The notes, their field left
 * @param year The year, four digits, or null to take the marker out
 * @returns The notes
 */
export function setYear(notes: Notes, year: string | null): Notes {
  const at = counting(notes);
  const put = (marker: number, digits: string | null): Notes => ({
    ...notes,
    years: notes.years.map((each, index) => (index === marker ? digits : each)),
    out: [
      ...notes.out.filter(([each]) => each !== marker),
      ...(digits === null ? [[marker, notes.years[marker]!] as const] : []),
    ],
  });
  if (year === null) return at === undefined ? notes : put(at, null);
  const last = [...notes.out].reverse();
  const back =
    last.find(([, digits]) => digits === year) ??
    last.find(([marker]) => digitsOf(notes.markers[marker].text) === year) ??
    (at === undefined ? last[0] : undefined);
  if (back !== undefined) return put(back[0], year);
  if (at !== undefined && notes.years[at] === year) return notes;
  if (at !== undefined) return put(at, year);
  const raw = 'YEAR=' + year;
  const marker: Marker = {
    text: raw,
    raw,
    digits: [5, 6, 7, 8].map((from) => [from, from + 1] as const),
    tags: '',
    lead: notes.eol,
    trail: '',
    first: false,
    last: true,
  };
  return {
    ...notes,
    markers: [...notes.markers, marker],
    years: [...notes.years, year],
    pieces: [...notes.pieces, notes.markers.length, ''],
  };
}

/** The digits of the marker that counts, or undefined for none. */
export function yearOf(notes: Notes): string | undefined {
  const at = counting(notes);
  return at === undefined ? undefined : notes.years[at]!;
}

/** Whether a year is one the notes held when their details opened, which may come back as it was. */
export const heldYear = (notes: Notes, year: string): boolean =>
  notes.markers.some(({ text }) => digitsOf(text) === year);

/** The zero of each script a keyboard types digits in: Arabic, Persian, Hindi, Bengali, Thai, wide. */
const ZEROS = [0x660, 0x6f0, 0x966, 0x9e6, 0xe50, 0xff10];

/**
 * A year as typed: four digits, in any script a keyboard types them in, from 1000 to a year that
 * can still count something, or one the notes held already.
 *
 * @param notes The notes
 * @param typed What was typed
 * @param latest The latest year there is anything to count from, the event's own
 * @returns The year; null for an empty field, undefined for anything that is no such year
 */
export function typedYear(notes: Notes, typed: string, latest: number): string | null | undefined {
  if (typed === '') return null;
  const plain = typed.trim().replace(/[\u0660-\uff19]/g, (unit) => {
    const zero = ZEROS.find((each) => unit.charCodeAt(0) >= each && unit.charCodeAt(0) < each + 10);
    return zero === undefined ? unit : String(unit.charCodeAt(0) - zero);
  });
  if (!/^\d{4}$/.test(plain)) return undefined;
  const year = Number(plain);
  return (year >= 1000 && year <= latest) || heldYear(notes, plain) ? plain : undefined;
}
