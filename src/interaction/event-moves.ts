/**
 * Writing a single event at other times: a drop in Grid, and its Undo. Kept apart from the card that
 * draws it, since moves of one event may overlap, on one card or on two, as full size is another.
 */

import { updateEvent } from './calendar-writes';
import { buildDetailEntry } from './event-details';
import * as Times from './event-times';
import { moveWrite } from './grid-move';
import { eventWindow, findEvent, readEvents } from './read-events';
import type * as Types from '../config/types';

/** How long a move waits to read its event as it stands now, in milliseconds. */
const EVENT_WAIT = 5000;

/** How long a move is remembered, in milliseconds. */
const REMEMBERED = 60000;

/** What is known of an event moved a moment ago. */
interface Moved {
  /** The number of its newest move, which alone may write. */
  latest: number;
  /** How many of its moves are under way, during which it is not forgotten. */
  busy: number;
  /** Its write under way, which the next move waits for, landed or not. */
  writing?: Promise<unknown>;
  /** The times it was drawn at as it was last moved, where a card may still draw it. */
  drawn?: Times.EventTimes;
  /** The times last written, by which it is still the event drawn there. */
  sent?: Times.EventTimes;
  /** When a card first drew it anywhere else since. A move begun later trusts `sent` no more. */
  seen?: number;
  /** Whether a write landed that no card was told of, since a newer move was waiting. */
  untold?: boolean;
  at: number;
}

/** The events moved a moment ago, by their calendar and `uid`. */
const moves = new Map<string, Moved>();
let count = 0;

const idOf = (entityId: string, uid: string) => `${entityId}\n${uid}`;

/**
 * What a message about an event is about (`Notice.about`): the event, whatever its times.
 *
 * @param event - Its calendar and `uid`
 * @returns A key for it
 */
export const aboutEvent = ({ entityId, uid }: { entityId: string; uid: string }): string =>
  idOf(entityId, uid);

/** The times a write sends, which carries no fraction of a second. */
function asSent(times: Times.EventTimes): Times.EventTimes {
  const { dtstart, dtend } = Times.writeTimes(times);
  return Times.timesFromEntry(dtstart, dtend) ?? times;
}

/** A move to write. */
export interface EventMove {
  entityId: string;
  uid: string;
  /** Its times as it was taken hold of. */
  from: Times.EventTimes;
  to: Times.EventTimes;
  /** When it was taken hold of. */
  began: number;
  /** For an Undo, the move it takes back, which has to be the event's newest. */
  undoes?: number;
}

/**
 * What came of a move: written, or why not. `untold` where an older move's write landed meanwhile,
 * which the calendar has to be read again for. Superseded by a newer move, nothing is to be said,
 * and `untold` says whether it was written before that one.
 */
export type MoveOutcome = { untold?: boolean } & (
  | { kind: 'moved'; number: number; was: Times.EventTimes; is: Times.EventTimes }
  | { kind: 'superseded' | 'there' | 'changed' | 'unchecked' }
  | { kind: 'failed'; error: unknown }
);

/**
 * Write a single event at other times, and everything else of it as its calendar holds it now
 * (backlog item 983): it may have been changed elsewhere since the card last heard.
 *
 * The newest move of an event wins. An older one still waiting writes nothing, and the next waits
 * for a write under way. Nor is anything written where the calendar doesn't answer, or where the
 * event is gone, repeats now, or stands neither where it was drawn nor where the card itself last
 * put it.
 *
 * @param hass - Home Assistant instance
 * @param move - The move
 * @returns What came of it; for a move written, the times the event had before
 */
export async function moveEvent(hass: Types.Hass, move: EventMove): Promise<MoveOutcome> {
  const id = idOf(move.entityId, move.uid);
  for (const [key, { at, busy }] of moves) {
    if (busy === 0 && Date.now() - at > REMEMBERED) moves.delete(key);
  }
  let known = moves.get(id);
  // Its Undo may be pressed long after, as focus holds the message: a newer move would have taken it
  // away, and the calendar is asked where the event stands all the same.
  if (move.undoes !== undefined && known && known.latest !== move.undoes) {
    return { kind: 'superseded' };
  }
  if (!known) moves.set(id, (known = { latest: 0, busy: 0, at: 0 }));
  const number = (known.latest = ++count);
  known.busy++;
  try {
    const outcome = await write(hass, move, known, number);
    if (outcome.kind === 'superseded') return outcome;
    // Nothing was written, so the move it takes back is the newest still.
    if (outcome.kind === 'unchecked' && move.undoes !== undefined) known.latest = move.undoes;
    const { untold } = known;
    known.untold = false;
    return { ...outcome, untold };
  } finally {
    known.busy--;
    known.at = Date.now();
  }
}

/** A move's read and write (`moveEvent`), given up as soon as a newer one of the event began. */
async function write(
  hass: Types.Hass,
  { entityId, uid, from, to, began }: EventMove,
  known: Moved,
  number: number,
): Promise<MoveOutcome> {
  const superseded = () => known.latest !== number;
  if (known.writing) await known.writing;
  if (superseded()) return { kind: 'superseded' };
  const { rows } = await readEvents(hass, entityId, eventWindow(from), EVENT_WAIT, { uid });
  if (superseded()) return { kind: 'superseded' };
  if (!rows) return { kind: 'unchecked' };

  const now = findEvent(rows, { uid }, from);
  if (!now || now.entry.rrule) return { kind: 'changed' };
  if (Times.sameTimes(asSent(now.times), asSent(to))) return { kind: 'there' };
  const stale = known.drawn && Times.sameTimes(known.drawn, from);
  const ours = stale && began < (known.seen ?? Infinity) && known.sent;
  if (!Times.sameTimes(now.times, from) && !(ours && Times.sameTimes(now.times, ours))) {
    return { kind: 'changed' };
  }

  const writing = updateEvent(hass, { entityId, uid }, moveWrite(now.entry, to));
  known.writing = writing.catch(() => undefined);
  try {
    await writing;
  } catch (error) {
    return superseded() ? { kind: 'superseded' } : { kind: 'failed', error };
  } finally {
    known.writing = undefined;
  }
  const is = asSent(to);
  Object.assign(known, { drawn: from, sent: is, seen: undefined });
  if (superseded()) {
    known.untold = true;
    return { kind: 'superseded', untold: true };
  }
  return { kind: 'moved', number, was: now.times, is };
}

/**
 * Whether an event stands where the card itself last put it while a newer move of it waits: on its
 * way, then, and not moved by somebody else.
 *
 * @param entityId - Its calendar
 * @param uid - Its identifier
 * @param times - Where it stands
 */
export function onItsWay(entityId: string, uid: string, times: Times.EventTimes): boolean {
  const known = moves.get(idOf(entityId, uid));
  return Boolean(known?.busy && known.sent && Times.sameTimes(known.sent, times));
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
      known.seen = Date.now();
    }
  }
}

/** Forgets every move, for a test that begins anew. */
export function forgetMoves(): void {
  moves.clear();
}
