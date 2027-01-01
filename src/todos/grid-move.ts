/**
 * A to-do a press drags on Grid (backlog item 1129): which ones can be picked up, and the one write a
 * drop sends, its due date alone. The press itself is the card's, which recognizes it, paints it and
 * says where it went as it does for an event; `grid.ts` draws the to-do it carries.
 */

import type { Due } from './due';
import type { RowModel } from './model';
import type { Operation } from './ops';
import { reasonText } from './popover';
import type { DayTodo } from './project';
import { inFlight } from './row';
import type { Session } from './session';
import { fill } from './text';
import { FEATURE, editWrite, sameDue } from './writes';
import { Zone } from './zone';

/** What a drop came to: the to-do is where it was put, or is back where it was, and why. */
export type MoveResult = 'moved' | { readonly failed: string };

/**
 * Whether a press may drag a to-do to another due date: wherever its details could change it, an
 * open one no other write is under way for. Its due keeps its kind, so its list must keep that.
 *
 * @param session - The host's session
 * @param todo - The to-do as Grid draws it
 * @returns Whether it may
 */
export function canDrag(session: Session, { row, list }: DayTodo): boolean {
  const { due, uid, identity } = row.item;
  const kept = due.kind === 'datetime' ? FEATURE.datetime : FEATURE.date;
  return (
    !session.host.inert() &&
    list.can.edit &&
    (list.mask & kept) !== 0 &&
    identity &&
    !!uid &&
    !row.done &&
    !row.adding &&
    !row.moving &&
    !inFlight(row) &&
    !session.consumer.ops?.busy(list.id, uid)
  );
}

/**
 * A due's day or time as the card's drag reads it.
 *
 * @param due - A dated due
 * @returns Whether it has no time, and its instant or its day's first moment
 */
export function dueStart(due: Due): { allDay: boolean; start: Date } | undefined {
  if (due.kind === 'none') return undefined;
  return due.kind === 'date'
    ? { allDay: true, start: Zone.at(due.y, due.m - 1, due.d) }
    : { allDay: false, start: new Date(due.at) };
}

/**
 * The due a drop gives a to-do: the day alone where it has no time, else the instant.
 *
 * @param allDay - Whether it has no time
 * @param at - Where it was let go, as {@link dueStart} reads one
 * @returns The due
 */
export function dueAt(allDay: boolean, at: Date): Due {
  return allDay
    ? { kind: 'date', y: Zone.year(at), m: Zone.month(at) + 1, d: Zone.date(at) }
    : // To the second, which is all a list is sent.
      { kind: 'datetime', at: Math.floor(at.getTime() / 1000) * 1000 };
}

/**
 * Sends a to-do's new due date and nothing else, so a title or notes changed elsewhere meanwhile
 * are kept, and nothing at all where its due date was, or where it was checked off: those move no
 * more (`canDrag`). What else may have changed, the list's features and the card's lock, every write
 * asks again before it goes. Every surface shows the new one until Home
 * Assistant has answered (`WriteRequest.due`).
 *
 * @param session - The host's session
 * @param row - The to-do
 * @param from - The due it was dragged from
 * @param to - Where it was let go
 * @param told - Told once it is saved, and once it is not, which can follow: a write Home Assistant
 *   took and its list then never showed
 * @returns The write, or undefined where none could start
 */
export function sendDue(
  session: Session,
  { listId, item }: RowModel,
  from: Due,
  to: Due,
  told: (result: MoveResult) => void,
): Operation | undefined {
  const { ops } = session.consumer;
  const uid = item.uid;
  const list = session.model().lists.find((each) => each.id === listId);
  const failed = (why: string) => told({ failed: `${item.summary}: ${why}` });
  if (!ops || !uid || !list) {
    const strings = session.strings();
    failed(fill(strings.saveFailed, { reason: reasonText('connection', strings) }));
    return undefined;
  }
  const gate = session.gate(listId, 'allow_edit');
  const asFound = () => {
    const now = session.consumer.list(listId)?.items.find((each) => each.uid === uid);
    return !now || (now.state === 'open' && sameDue(now.due, from));
  };
  let saved = false;
  return ops.start({
    ...editWrite(
      listId,
      uid,
      { due: to },
      list.mask,
      () => gate() ?? (asFound() ? null : 'changed'),
    ),
    due: to,
    onChange: ({ outcome, reason }) => {
      if (outcome === 'waiting' || outcome === 'sending') return;
      if (outcome === 'acknowledged' || outcome === 'confirmed') {
        if (!saved) told('moved');
        saved = true;
        return;
      }
      const strings = session.strings();
      failed(
        outcome === 'unknown' || outcome === 'unconfirmed'
          ? strings.notConfirmed
          : fill(strings.saveFailed, { reason: reasonText(reason, strings) }),
      );
    },
  });
}
