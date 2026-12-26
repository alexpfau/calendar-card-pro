/**
 * What a search of the card finds of its to-dos (backlog item 530): every to-do on its lists, as
 * the search panel draws it beside the events, folded and headed by the card's own rules (the
 * kit's `search`). The card matches them with its events (`interaction/search-session.ts`); a pick
 * reveals the to-do in its list or on its calendar day (`index.ts` › `revealSearchTodo`).
 */

import type { TodoSearch } from './kit';
import { listAvatarData } from './list-avatar';
import { type ListModel, type Model, type RowModel, notesOf } from './model';
import { saysName } from './names';
import { namesOf, ownerNames, slotPeople, whoseRow } from './people';
import type { Session } from './session';
import type { TodoStrings } from './strings';
import { type Clock, dueText } from './text';
import { Zone } from './zone';
import type { FoldedText, SearchRow } from '../utils/search';

/** Every session's last answer: what it was built from, and what the panel would draw of it. */
const answers = new WeakMap<
  Session,
  { key: readonly unknown[]; drawn: string; search: TodoSearch }
>();

/** Words found nowhere: a to-do's list's name is drawn where an event's location is, unsearched. */
const UNSEARCHED: FoldedText = { text: '' };

/**
 * The to-dos a search finds: every to-do on the lists that are available but those the filter
 * hides, the same in either body (backlog items 670, 673), and checked ones only where the card
 * shows them, which a To-dos view it offers always does in its Completed, and its calendar days do
 * with `show_completed`. An answer that would draw as the last one did is the last one, so the card
 * tells a change from a redraw.
 *
 * @param session - The host's session
 * @returns What it finds
 */
export function searchTodos(session: Session): TodoSearch {
  // The rows the people filter shows (backlog item 823), as the display draws them.
  const model = session.filtered();
  const host = session.host;
  // A list `hide_when_empty` takes off is found as one the filter hides (#1365): a checked to-do
  // found there would point at a list nothing draws.
  const hidden = [...session.screened(), ...(host.lanesHide?.() ?? [])].join('\n');
  const checked = host.setup().reachable || session.todos().show_completed;
  // The clock is the layout's on screen, which a switch changes and the model does not see.
  // The strings too, not only the language: a card that drew before its language file came in
  // reads that language in English until then, and must not keep those words after.
  const key = [
    model,
    hidden,
    checked,
    host.language(),
    session.strings(),
    host.hour24(),
    host.twoDigitHours(),
    // Who a result is for, as its calendar day's row draws them in the layout on screen (A43).
    host.profiles?.(),
    host.config(),
    labelsShown(session),
  ];
  const memo = answers.get(session);
  if (memo && memo.key.every((part, index) => part === key[index])) return memo.search;

  const search = describe(session, model, new Set(hidden ? hidden.split('\n') : []), checked);
  const drawn = JSON.stringify([
    search.loading,
    search.rows.map((row) => [
      ...drawnOf(row),
      row.people?.map((person) => [person.color, person.shape, person.person]),
    ]),
  ]);
  const kept = memo && memo.drawn === drawn ? memo.search : search;
  answers.set(session, { key, drawn, search: kept });
  return kept;
}

/**
 * Whether the layout on screen leads titles with labels and avatars, which its rows' list avatar
 * follows there (`show_labels`).
 *
 * @param session - The host's session
 * @returns True where it does
 */
function labelsShown(session: Session): boolean {
  const host = session.host;
  return host.showLabels?.() ?? host.config().show_labels !== false;
}

/**
 * What the panel draws of a found to-do, and where among the others: what tells a to-do without a
 * uid from the next one (`stillThere`), so who it is for by name, but not their pictures or colors,
 * which can change meanwhile.
 *
 * @param row - The row
 * @returns Its parts
 */
function drawnOf(row: SearchRow): unknown[] {
  return [
    row.id,
    row.start,
    row.title,
    row.folded.unmarked,
    row.dayText,
    row.month,
    row.location,
    row.calendar,
    row.color,
    row.todo?.done,
    row.todo?.overdue,
    row.people?.map((person) => person.name),
  ];
}

/**
 * Whether the to-do a search picked is still there to open: the row its key names, and for one
 * without a uid, known by its place alone, which the next one takes when it goes, one that would
 * be drawn exactly as the pick was, its title, notes, due and state alike.
 *
 * @param session - The host's session
 * @param picked - The row picked
 * @returns The list and the row, or undefined where it is gone
 */
export function stillThere(
  session: Session,
  picked: SearchRow,
): { list: ListModel; row: RowModel } | undefined {
  const todo = picked.todo;
  const list = session.model().lists.find((each) => each.id === todo?.listId);
  const row = list?.rows.find((each) => each.key === todo?.key);
  if (!list || !row) return undefined;
  if (row.item.identity) return { list, row };
  const now = rowOf(session, list, row, session.strings(), session.clock(), session.filtered());
  return JSON.stringify(drawnOf(now)) === JSON.stringify(drawnOf(picked))
    ? { list, row }
    : undefined;
}

/**
 * Describes the to-dos a search finds as the panel draws them: the title, marked where a term is
 * found; the notes, found unmarked; the list's name where an event's location is drawn; the due
 * as a row says it; and the group it falls in, a month for an open dated one, "No date" for an
 * open undated one, "Completed" for a checked one, whose `start` is when it was completed, or 0
 * where Home Assistant does not say.
 *
 * @param session - The host's session
 * @param model - Its model now
 * @param hidden - The lists left out
 * @param checked - Whether checked to-dos are found
 * @returns What it finds
 */
function describe(
  session: Session,
  model: Model,
  hidden: ReadonlySet<string>,
  checked: boolean,
): TodoSearch {
  const strings = session.strings();
  const clock = session.clock();
  const rows: SearchRow[] = [];
  let loading = false;
  for (const list of model.lists) {
    if (hidden.has(list.id)) continue;
    if (list.status === 'loading') loading = true;
    if (!list.available) continue;
    for (const row of list.rows) {
      if (row.done && !checked) continue;
      rows.push(rowOf(session, list, row, strings, clock, model));
    }
  }
  return { rows, loading };
}

/**
 * One to-do as the panel draws it (`describe`).
 *
 * @param session - The host's session
 * @param list - Its list
 * @param row - The to-do
 * @param strings - The to-do strings in the card's language
 * @param clock - The card's language, hour cycle and moment
 * @param model - The model the row is drawn from
 * @returns The row
 */
function rowOf(
  session: Session,
  list: ListModel,
  row: RowModel,
  strings: TodoStrings,
  clock: Clock,
  model: Model,
): SearchRow {
  const { fold, monthHeading } = session.kit.search;
  const language = clock.language;
  const due = row.item.due;
  const day =
    due.kind === 'date'
      ? Zone.at(due.y, due.m - 1, due.d)
      : due.kind === 'datetime'
        ? new Date(due.at)
        : undefined;
  // A checked one by when it was completed, and where Home Assistant does not say, after
  // those it does, in its list's order: never by its due, which says nothing of that.
  const start = row.done ? (row.item.completedAt ?? 0) : (day?.getTime() ?? 0);
  const month = day && `${Zone.year(day)}-${String(Zone.month(day) + 1).padStart(2, '0')}`;
  // Who it is for, as its row on a calendar day without lanes draws them (decision D11): whoever
  // it is assigned to, or its list's avatar, which `show_labels: false` takes away there.
  const unassigned = labelsShown(session) ? listAvatarData(session, list.id) : undefined;
  const given = whoseRow(session, model, list, row);
  const people = slotPeople(session, given, list.id, unassigned?.data);
  // Its list, then whose it is where that is not its list's name (backlog item 783).
  const whose = given.length ? namesOf(session, given) : ownerNames(session, list, given);
  return {
    id: JSON.stringify(['todo', list.id, row.key]),
    entityId: list.id,
    title: row.item.summary,
    location: list.name,
    folded: {
      title: fold(row.item.summary, language),
      location: UNSEARCHED,
      unmarked: fold(notesOf(row) ?? '', language).text,
    },
    start,
    end: start,
    day: '',
    monthKey: row.done ? 'checked' : (month ?? 'undated'),
    month: row.done ? strings.completed : day ? monthHeading(day, language) : strings.noDate,
    dayText: dueText(due, row.due, clock, strings),
    timeText: '',
    color: list.color,
    calendar: [list.name, ...whose.filter((name) => !saysName(list.name, name))].join(', '),
    ...(people.length > 0 && { people }),
    target: { entityId: list.id, start: '', summary: '' },
    todo: {
      listId: list.id,
      key: row.key,
      done: row.done,
      overdue: row.due.overdue,
      dated: day !== undefined,
      word: strings.todo,
    },
  };
}
