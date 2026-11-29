/**
 * What a device chose for a card's to-dos, remembered per card in a key of its own:
 * `calendar_card_pro_todo_choice`, beside the legacy `calendar_card_pro_view_choice`
 * (`view-choice.ts`), which a card with lists still writes its layout and hidden calendars to and
 * which this module never touches.
 *
 * Written only on a viewer's explicit choice, never while a card hydrates, restores, resizes or
 * shows in the editor's preview or the overlay; read and written only by a card with lists. An
 * entry is keyed by the same fingerprint as the legacy one, so an edit starts it afresh, and the
 * newest {@link MAX_TODO_CHOICES} are kept. A build that finds an entry it cannot parse, or of
 * another version, leaves the key as it is rather than writing over a newer build's choices, and
 * keeps every member of an entry it does not know.
 */

import { type ChoiceStorage, deviceStorage } from './view-choice';

/** The key, shared by every card with lists on every dashboard of this device. */
export const TODO_CHOICE_STORAGE_KEY = 'calendar_card_pro_todo_choice';

/** Most entries kept, the oldest going first. */
export const MAX_TODO_CHOICES = 50;

/** What a device remembers for one card's to-dos (spec §8.8). */
export interface TodoChoice {
  /** The body the card shows. */
  surface?: 'calendar' | 'todos';
  /** Whether the sidebar is open, read only while the sidebar button is drawn. */
  sidebarOpen?: boolean;
  sidebarMode?: 'lists' | 'today';
  /** The lists the filter hides. */
  hiddenLists?: string[];
  /** The To-dos view's destination: `today`, `scheduled`, `all`, `completed` or `list:` and an id. */
  destination?: string;
  /** Whether the To-dos view's rail is open. */
  railOpen?: boolean;
  /** The add form's mode. */
  add?: 'event' | 'todo';
}

/** What a member may hold, by member; a member holding anything else is not read. */
export type ChoiceMembers = { readonly [K in keyof TodoChoice]?: (value: unknown) => boolean };

/**
 * The members the card reads before `todos.js` arrives: the body, the sidebar and the hidden
 * lists. `todos.js` reads the rest with its own table (`todos/choice.ts`).
 */
const EAGER: ChoiceMembers = {
  surface: (value) => value === 'calendar' || value === 'todos',
  sidebarOpen: (value) => typeof value === 'boolean',
  hiddenLists: (value) => Array.isArray(value) && value.every((id) => typeof id === 'string'),
};

type Entries = Record<string, Record<string, unknown> & { at: number }>;

/**
 * Every stored entry as written, an empty map where there is no key, and `undefined` where the
 * key holds what this build cannot parse, or storage cannot be read.
 */
function readEntries(storage: ChoiceStorage | null): Entries | undefined {
  try {
    const text = storage?.getItem(TODO_CHOICE_STORAGE_KEY);
    if (text === null) return {};
    const parsed = JSON.parse(text!) as { version?: unknown; choices?: unknown };
    return parsed.version === 1 && typeof parsed.choices === 'object' && parsed.choices
      ? (parsed.choices as Entries)
      : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The choices a device made for a card, the members this build knows and finds valid.
 *
 * @param fingerprint - The card's `configFingerprint`
 * @param storage - Where choices are kept
 * @param members - The members to read, and what each may hold; the eager ones by default
 * @returns The choices; none where nothing is stored
 */
export function readTodoChoice(
  fingerprint: string,
  storage: ChoiceStorage | null = deviceStorage(),
  members: ChoiceMembers = EAGER,
): TodoChoice {
  const entry = readEntries(storage)?.[fingerprint] ?? {};
  return Object.fromEntries(
    Object.entries(entry).filter(([key, value]) => members[key as keyof TodoChoice]?.(value)),
  ) as TodoChoice;
}

/**
 * Records a viewer's choice for a card in one read and one write, every member it changes
 * together; a member set to `undefined` is forgotten, and `null` forgets the card's entry, as
 * Reset does. Nothing is written over an entry this build cannot parse.
 *
 * @param fingerprint - The card's `configFingerprint`
 * @param patch - The members to change, or `null` to forget them all
 * @param storage - Where choices are kept
 * @param now - When it is chosen, which orders the entries
 * @returns Whether storage now holds the choice; where not, the card keeps it for the session
 */
export function writeTodoChoice(
  fingerprint: string,
  patch: TodoChoice | null,
  storage: ChoiceStorage | null = deviceStorage(),
  now: number = Date.now(),
): boolean {
  const entries = readEntries(storage);
  if (!entries || !storage) return false;
  const entry: Record<string, unknown> = { ...entries[fingerprint], ...patch, at: now };
  for (const key of Object.keys(entry)) if (entry[key] === undefined) delete entry[key];
  if (patch && Object.keys(entry).length > 1) entries[fingerprint] = entry as Entries[string];
  else delete entries[fingerprint];
  const kept = Object.entries(entries)
    .sort(([, a], [, b]) => b.at - a.at)
    .slice(0, MAX_TODO_CHOICES);
  try {
    if (kept.length === 0) storage.removeItem(TODO_CHOICE_STORAGE_KEY);
    else {
      storage.setItem(
        TODO_CHOICE_STORAGE_KEY,
        JSON.stringify({ version: 1, choices: Object.fromEntries(kept) }),
      );
    }
    return true;
  } catch {
    return false;
  }
}
