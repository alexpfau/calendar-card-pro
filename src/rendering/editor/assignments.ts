/**
 * Who the card's to-dos are assigned to, as the editor reads it (backlog item 817): the tokens on
 * every list's notes line, which keep a person with to-dos assigned from becoming shared.
 *
 * The editor holds no to-dos, and the card's to-do model lives in `todos.js`, which the editor never
 * loads. So it asks Home Assistant for each of the card's lists' items once, with `todo/item/list`,
 * while a person's or a shared space's page is open, and reads the line from their notes with the
 * card's own parser. What it draws from the answers comes through its own state and `onChange`,
 * never through `hass`, so a render the editor skips for an unrelated `hass` cannot draw it stale.
 */

import type * as Types from '../../config/types';
import { assigneesOf, parseNotes } from '../../todos/notes-line';

/** A list's items as `todo/item/list` answers them, the part read here. */
interface ListedItems {
  readonly items?: ReadonlyArray<{ readonly description?: unknown }>;
}

/**
 * The tokens a list's items are assigned to.
 *
 * @param answer - What `todo/item/list` answered
 * @returns The tokens
 */
export function assignedIn(answer: unknown): string[] {
  const items = (answer as ListedItems | null)?.items;
  if (!Array.isArray(items)) return [];
  return items.flatMap((item) =>
    typeof item?.description === 'string' ? assigneesOf(parseNotes(item.description).line) : [],
  );
}

/** Reads, and remembers, who each of the card's lists' to-dos are assigned to. */
export class AssignmentRead {
  /** Each list's tokens once read; a list asked for and not yet answered holds none. */
  private readonly lists = new Map<string, ReadonlySet<string>>();
  /** The connection the lists were read through: another one reads them again. */
  private through?: unknown;

  /**
   * @param onChange - Told when an answer arrives
   */
  constructor(private readonly onChange: () => void) {}

  /**
   * Asks for every list not yet read.
   *
   * @param hass - Home Assistant
   * @param listIds - The card's lists
   */
  update(hass: Types.Hass | undefined, listIds: readonly string[]): void {
    const call = (hass as { callWS?: (message: object) => Promise<unknown> } | undefined)?.callWS;
    if (!hass || typeof call !== 'function') return;
    const connection = (hass as { connection?: unknown }).connection;
    if (connection !== this.through) {
      this.through = connection;
      this.lists.clear();
    }
    for (const id of listIds) {
      if (this.lists.has(id)) continue;
      this.lists.set(id, new Set());
      call
        .call(hass, { type: 'todo/item/list', entity_id: id })
        .then((answer) => {
          if (this.through !== connection) return;
          this.lists.set(id, new Set(assignedIn(answer)));
          this.onChange();
        })
        // A list that cannot be read is read again the next time a page asks.
        .catch(() => this.lists.delete(id));
    }
  }

  /**
   * Every token assigned on the lists read so far.
   *
   * @returns The tokens
   */
  assigned(): ReadonlySet<string> {
    return new Set([...this.lists.values()].flatMap((tokens) => [...tokens]));
  }
}
