/**
 * What a search of the card finds of its to-dos (backlog item 530): every to-do on its lists, with
 * the words its results draw. The card folds and matches them beside its events
 * (`interaction/search-session.ts`); a pick opens the to-do's details (`index.ts` › `openTodo`).
 */

import type { TodoSearch, TodoSearchItem } from './kit';
import type { Model } from './model';
import type { Session } from './session';
import { dueText } from './text';

/** The last answer for each session, kept until its model, scope or filter changes. */
const answers = new WeakMap<Session, { key: readonly unknown[]; search: TodoSearch }>();

/**
 * The to-dos a search finds: every to-do on the lists that are available, those the filter hides
 * left out unless `everyList`, and completed ones only where the card shows them, which its To-dos
 * view's Completed always does and its calendar days do with `show_completed`.
 *
 * @param session - The host's session
 * @param everyList - Whether every list is searched, as in the To-dos view (spec §9.6)
 * @returns What it finds
 */
export function searchTodos(session: Session, everyList: boolean): TodoSearch {
  const model = session.model();
  const host = session.host;
  const hidden = everyList ? '' : host.hiddenLists().join('\n');
  const completed = everyList || host.setup().reachable || session.todos().show_completed;
  const key = [model, hidden, completed, host.language(), host.hour24()];
  const memo = answers.get(session);
  if (memo && memo.key.every((part, index) => part === key[index])) return memo.search;

  const search = describe(session, model, new Set(hidden ? hidden.split('\n') : []), completed);
  answers.set(session, { key, search });
  return search;
}

/**
 * Describes the to-dos a search finds.
 *
 * @param session - The host's session
 * @param model - Its model now
 * @param hidden - The lists left out
 * @param completed - Whether completed to-dos are found
 * @returns What it finds
 */
function describe(
  session: Session,
  model: Model,
  hidden: ReadonlySet<string>,
  completed: boolean,
): TodoSearch {
  const strings = session.strings();
  const clock = session.clock();
  const items: TodoSearchItem[] = [];
  let loading = false;
  for (const list of model.lists) {
    if (hidden.has(list.id)) continue;
    if (list.status === 'loading') loading = true;
    if (!list.available) continue;
    for (const row of list.rows) {
      if (row.done && !completed) continue;
      const due = row.item.due;
      const at =
        due.kind === 'date'
          ? new Date(due.y, due.m - 1, due.d).getTime()
          : due.kind === 'datetime'
            ? due.at
            : undefined;
      items.push({
        key: row.key,
        listId: list.id,
        title: row.item.summary,
        notes: row.item.description ?? '',
        list: list.name,
        color: list.color,
        done: row.done,
        overdue: row.due.overdue,
        ...(at !== undefined && { due: at }),
        ...(row.item.completedAt !== undefined && { completedAt: row.item.completedAt }),
        dueText: dueText(due, row.due, clock, strings.overdue),
      });
    }
  }
  return {
    items,
    loading,
    words: { noDate: strings.noDate, completed: strings.completed, todo: strings.todo },
  };
}
