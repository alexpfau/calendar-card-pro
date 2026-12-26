/**
 * Writing a single event at other times: a drop in Grid, and its Undo. Kept apart from the card that
 * draws it, since moves of one event may overlap, on one card or on two, as full size is another.
 */

import { updateEvent } from './calendar-writes';
import { type DetailEntry, buildDetailEntry } from './event-details';
import * as Times from './event-times';
import { moveWrite } from './grid-move';
import { EVENT_WAIT, eventWindow, findEvent, readEvents } from './read-events';
import type * as Types from '../config/types';

/** How long a move is remembered, in milliseconds: longer than its Undo is offered. */
const REMEMBERED = 60000;

/** What is known of an event moved a moment ago. */
interface Moved {
  /** The number of its newest move, which alone may write. */
  latest: number;
  /** Its write under way, which the next move waits for, landed or not. */
  writing?: Promise<unknown>;
  /** The times it was drawn at as it was last moved, where a card may still draw it. */
  drawn?: Times.EventTimes;
  /** The times last written, by which it is still the event drawn there. */
  sent?: Times.EventTimes;
  /** When a card first drew it anywhere else since. A move begun later trusts `sent` no more. */
  seen?: number;
  /** Whether it was found changed, so that nothing is written without an answer. */
  changed?: boolean;
  at: number;
}

/** The events moved a moment ago, by their calendar and `uid`. */
const moves = new Map<string, Moved>();
let count = 0;

const idOf = (entityId: string, uid: string) => `${entityId}\n${uid}`;

/** The times a write sends, which carries no fraction of a second. */
function asSent(times: Times.EventTimes): Times.EventTimes {
  const { dtstart, dtend } = Times.writeTimes(times);
  return Times.timesFromEntry(dtstart, dtend) ?? times;
}

/** A move to write. */
export interface EventMove {
  entityId: string;
  uid: string;
  /** The event as it was last read. */
  entry: DetailEntry;
  /** Its times then. */
  from: Times.EventTimes;
  to: Times.EventTimes;
  /** When it was taken hold of, at `from`. */
  began: number;
  /** For an Undo, the move it takes back, which has to be the event's newest. */
  undoes?: number;
  /** The card's own events of that calendar, which stand in for an answer that doesn't come. */
  shown: () => readonly Types.CalendarEventData[];
}

/** What came of it. Superseded by a newer move, or already there, it wrote nothing. */
export type MoveOutcome =
  | {
      kind: 'moved';
      number: number;
      entry: DetailEntry;
      was: Times.EventTimes;
      is: Times.EventTimes;
    }
  | { kind: 'superseded' | 'there' | 'changed' }
  | { kind: 'failed'; error: unknown };

/**
 * Write a single event at other times, and everything else of it as its calendar holds it now
 * (backlog item 983): it may have been changed elsewhere since the card last heard.
 *
 * The newest move of an event wins. An older one still waiting for its answer writes nothing, and
 * the next waits for a write under way. Nor is anything written where the event is gone, repeats
 * now, or stands neither where it was drawn nor where the card itself last put it. Where its
 * calendar doesn't answer, it is written as it was last read.
 *
 * @param hass - Home Assistant instance
 * @param move - The move
 * @returns What came of it; for a move written, the times the event had before
 */
export async function moveEvent(hass: Types.Hass, move: EventMove): Promise<MoveOutcome> {
  const { entityId, uid, from, to } = move;
  const id = idOf(entityId, uid);
  for (const [key, { at }] of moves) if (Date.now() - at > REMEMBERED) moves.delete(key);
  let known = moves.get(id);
  if (move.undoes !== undefined && known?.latest !== move.undoes) return { kind: 'superseded' };
  if (!known) moves.set(id, (known = { latest: 0, at: 0 }));
  const number = (known.latest = ++count);
  known.at = Date.now();
  if (known.writing) await known.writing;
  const rows = await readEvents(hass, entityId, eventWindow(from), EVENT_WAIT);
  if (known.latest !== number) return { kind: 'superseded' };

  const now = findEvent(rows ?? move.shown(), { uid }, from);
  const single = now && !now.entry.rrule;
  if (rows && single && Times.sameTimes(asSent(now.times), asSent(to))) {
    known.changed = false;
    return { kind: 'there' };
  }
  const stale = known.drawn && Times.sameTimes(known.drawn, from);
  const ours = stale && move.began < (known.seen ?? Infinity) && known.sent;
  const stands =
    single && (Times.sameTimes(now.times, from) || (ours && Times.sameTimes(now.times, ours)));
  if (now ? !stands : rows) {
    Object.assign(known, { drawn: from, sent: undefined, seen: undefined, changed: true });
    return { kind: 'changed' };
  }
  if (!rows && known.changed) return { kind: 'changed' };

  const entry = now?.entry ?? move.entry;
  const writing = updateEvent(hass, { entityId, uid }, moveWrite(entry, to));
  known.writing = writing.catch(() => undefined);
  try {
    await writing;
  } catch (error) {
    return { kind: 'failed', error };
  } finally {
    known.writing = undefined;
  }
  const is = asSent(to);
  Object.assign(known, { drawn: from, sent: is, seen: undefined, changed: false, at: Date.now() });
  return { kind: 'moved', number, entry, was: now?.times ?? from, is };
}

/**
 * Takes note of what a card shows now. An event drawn anywhere but where it was as it was last moved
 * came from its calendar since, so for a move begun from here on only what is drawn counts.
 *
 * @param events - The card's events
 */
export function noteShown(events: readonly Types.CalendarEventData[]): void {
  for (const [id, known] of moves) {
    const { drawn } = known;
    if (!drawn || known.seen !== undefined) continue;
    const at = events.flatMap((event) => {
      const entry = buildDetailEntry(event);
      const same = entry?.uid && idOf(event._entityId ?? '', entry.uid) === id;
      return (same && Times.timesFromEntry(entry.dtstart, entry.dtend)) || [];
    });
    if (at.length > 0 && !at.some((times) => Times.sameTimes(times, drawn))) {
      Object.assign(known, { seen: Date.now(), changed: false });
    }
  }
}

/** Forgets every move, for a test that begins anew. */
export function forgetMoves(): void {
  moves.clear();
}
