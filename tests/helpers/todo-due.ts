/**
 * A to-do's due where it is set and closed: one row, whose press opens its fields (backlog item
 * 932).
 */

/** The due's closed row, or null while its fields are open or it has none. */
export const dueRow = (root: ParentNode): HTMLButtonElement | null =>
  root.querySelector<HTMLButtonElement>('button.todo-due-summary');

/** What the closed row says, or null where there is none. */
export const dueWords = (root: ParentNode): string | null => {
  const row = dueRow(root);
  return row && (row.textContent ?? '').replace(/\s+/g, ' ').trim();
};
