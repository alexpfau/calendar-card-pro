/**
 * What adding a card's first to-do list and removing its last one write to the YAML (spec §18.5),
 * each one change and so one undo step: the first list appends `todos` to a switcher list the YAML
 * writes, and the last one takes back what the lists brought, `todo_lists` returning to what it
 * held before the first list where this editing session saw it.
 *
 * Pure: the YAML in, the YAML out, nothing changed in place. The editor's Add To-do List and a
 * list's Remove call these (spec §18.1); the switcher's own presses are `chips.ts` › `pressEntry`.
 */

import type { SwitcherWrite } from './chips';
import { offersByModes } from './layout-lines';
import { entityOf, entriesOf } from './todo-list';
import { NO_TODOS, todoListIds } from '../../config/todo-config';
import type * as Types from '../../config/types';
import { DRAWN_VIEWS } from '../../config/views';
import * as Helpers from '../../utils/helpers';

/**
 * What `todo_lists` held before the card's first list was added, kept by the editing session that
 * added it, so removing the last list puts back exactly that: absent, `[]`, `null`, or any value
 * that held no valid list.
 */
export interface ListsBefore {
  /** Whether the YAML wrote `todo_lists` at all. */
  readonly had: boolean;
  /** What it wrote, where it did. */
  readonly value?: unknown;
}

/**
 * Adds a to-do list at the end of `todo_lists`. The card's first valid list replaces whatever
 * `todo_lists` held, which `before` keeps, and appends `todos` to the switcher's list where the
 * YAML writes one without it, so the new list's To-dos view is offered as it would be without a
 * written list (spec §18.5). A later list leaves the switcher alone, so an author's removal of
 * To-dos stays.
 *
 * @param raw - The YAML
 * @param entity - The list's `todo.*` entity id
 * @returns The YAML after the change, and for a first list what `todo_lists` held before it
 */
export function addTodoList(
  raw: Readonly<Record<string, unknown>>,
  entity: string,
): { raw: Record<string, unknown>; before?: ListsBefore } {
  const next: Record<string, unknown> = structuredClone(raw) as Record<string, unknown>;
  const first = todoListIds(raw.todo_lists).length === 0;
  if (!first) {
    next.todo_lists = [...entriesOf(raw.todo_lists), entity];
    return { raw: next };
  }
  next.todo_lists = [entity];
  const toolbar = next.toolbar;
  if (
    Helpers.isConfigBlock(toolbar) &&
    Array.isArray(toolbar.view_switcher_layouts) &&
    !toolbar.view_switcher_layouts.includes('todos')
  ) {
    toolbar.view_switcher_layouts = [...toolbar.view_switcher_layouts, 'todos'];
  }
  offerFullSize(next, true);
  const had = Helpers.hasOwn(raw, 'todo_lists');
  return {
    raw: next,
    before: had ? { had, value: structuredClone(raw.todo_lists) } : { had },
  };
}

/**
 * Keeps full size offering To-do with the lists where its switcher's list says nothing of views.
 *
 * @param next - The YAML being changed, in place
 * @param offered - Whether the card holds lists now
 */
function offerFullSize(next: Record<string, unknown>, offered: boolean): void {
  if (!Helpers.isConfigBlock(next.overlay) || !offersByModes(next.overlay)) return;
  const toolbar = next.overlay.toolbar as { view_switcher_layouts: unknown[] };
  const layouts = toolbar.view_switcher_layouts.filter((member) => member !== 'todos');
  toolbar.view_switcher_layouts = offered ? [...layouts, 'todos'] : layouts;
}

/**
 * Removes a to-do list from `todo_lists`, every entry naming it. Removing the card's last valid
 * list takes back, in the same change, what the lists brought (spec §18.5):
 *
 * - `todos` leaves the switcher's list, the rest of it untouched;
 * - `view: todos` becomes the layout a calendar choice returned to, the first layout the list
 *   writes, else List, which is no line at all;
 * - `todos:` and `toolbar.todos` go, and a `toolbar:` they leave empty;
 * - `todo_lists` keeps the entries naming no list where any are left, which the editor names for
 *   the author to correct; otherwise it returns to what it held before the first list, where
 *   `before` says, and is removed where it does not.
 *
 * So the round trip is exact for YAML that held none of these before the first list, with four
 * exceptions: a `todos:` block, a `toolbar.todos` or a `todos` switcher entry written beforehand
 * goes too; so does a `view: todos` written beforehand; a four-layout list written by unchecking
 * To-dos stays; and a prior `todo_lists` of `[]`, `null` or another value without a valid list
 * comes back only within the session that saw it.
 *
 * @param raw - The YAML
 * @param entity - The list's entity id
 * @param before - What `todo_lists` held before the first list, where this session added it
 * @returns The YAML after the change
 */
export function removeTodoList(
  raw: Readonly<Record<string, unknown>>,
  entity: string,
  before?: ListsBefore,
): Record<string, unknown> {
  const next: Record<string, unknown> = structuredClone(raw) as Record<string, unknown>;
  const left = entriesOf(raw.todo_lists).filter((entry) => entityOf(entry) !== entity);
  if (todoListIds(left).length > 0) {
    next.todo_lists = left;
    return next;
  }

  // Entries naming no list are the author's to correct, and stay where they are.
  if (left.length > 0) next.todo_lists = left;
  else if (before?.had) next.todo_lists = structuredClone(before.value);
  else delete next.todo_lists;
  delete next.todos;

  const toolbar = next.toolbar;
  if (Helpers.isConfigBlock(toolbar)) {
    if (Array.isArray(toolbar.view_switcher_layouts)) {
      toolbar.view_switcher_layouts = toolbar.view_switcher_layouts.filter(
        (member: unknown) => member !== 'todos',
      );
    }
    const held = Object.keys(toolbar).length;
    delete toolbar.todos;
    if (held > 0 && Object.keys(toolbar).length === 0) delete next.toolbar;
  }

  offerFullSize(next, false);

  if (next.view === 'todos') {
    const list = Helpers.isConfigBlock(next.toolbar) ? next.toolbar.view_switcher_layouts : [];
    const layout = (Array.isArray(list) ? list : []).find((member: unknown) =>
      DRAWN_VIEWS.includes(member as Types.EffectiveView),
    );
    if (layout === undefined || layout === NO_TODOS.returnLayout) delete next.view;
    else next.view = layout;
  }
  return next;
}

/**
 * The YAML with a switcher's list written as a press leaves it (`chips.ts` › `pressEntry`): the
 * card's own under `toolbar:`, or the full-size card's under `overlay.toolbar`. Removing the line
 * removes a block it leaves empty, which held nothing else.
 *
 * @param raw - The YAML
 * @param write - The list, or no line
 * @param fullSize - Whether it is the full-size card's switcher
 * @returns The YAML after the change
 */
export function withSwitcher(
  raw: Readonly<Record<string, unknown>>,
  write: SwitcherWrite,
  fullSize = false,
): Record<string, unknown> {
  const next: Record<string, unknown> = structuredClone(raw) as Record<string, unknown>;
  const path = fullSize ? ['overlay', 'toolbar'] : ['toolbar'];
  const blocks: Record<string, unknown>[] = [next];
  for (const key of path) {
    const parent = blocks[blocks.length - 1];
    const inner = parent[key];
    if (!Helpers.isConfigBlock(inner)) {
      if ('remove' in write) return next;
      parent[key] = {};
    }
    blocks.push(parent[key] as Record<string, unknown>);
  }
  const holder = blocks[blocks.length - 1];
  if ('list' in write) {
    holder.view_switcher_layouts = [...write.list];
    return next;
  }
  delete holder.view_switcher_layouts;
  for (let at = path.length - 1; at >= 0; at -= 1) {
    if (Object.keys(blocks[at + 1]).length > 0) break;
    delete blocks[at][path[at]];
  }
  return next;
}
