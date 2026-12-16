/**
 * Who a to-do is for, and how important it is, as every surface draws them (backlog item 817):
 * round faces for its people, and one to three marks before its title for its priority.
 *
 * Where a to-do lives stays its list's to say (its mark, color, name, header or lane), and who does
 * it is said by faces, so the two never share a slot. Model A: a person's list is hers alone, so
 * its to-dos are hers, drawn as her face only where rows of several lists meet; a shared list's
 * to-dos are drawn with the people assigned to them, and with no face while nobody is.
 *
 * - **Where rows of several lists meet** (the sidebar's Today, the To-dos view's Today, Scheduled
 *   and Completed by date, the Overdue peek): faces at the row's end, up to three, then "+N".
 * - **Under one list's header** (the sidebar's Lists, a list's page, All's cards): faces on a
 *   shared list's assigned to-dos only; a person's list draws none, its header says whose it is.
 * - **On calendar days without lanes**: an assigned shared to-do's faces take its list's mark,
 *   outlined in its ring color; the mark comes back once nobody is assigned. Month draws one face.
 * - **In lanes**: faces after the title, on assigned shared to-dos only.
 *
 * A row's name says its people and priority in words; the faces and marks are hidden from assistive
 * technology, so nothing is read twice.
 */

import type { TemplateResult } from 'lit';

import { canonicalToken } from './assignees';
import { intlLocales } from './intl-locales';
import type { RosterPerson } from './kit';
import type { ListModel, Model, RowModel } from './model';
import type { Priority } from './notes-line';
import type { Session } from './session';
import { fill } from './text';

/** A Home Assistant person's entity id, as `utils/person-pictures.ts` reads one. */
const PERSON_ID = /^person\.[a-z0-9_]+$/;

/** Where a row draws its faces. */
export type FacesAt =
  /** At the row's end, centered across its lines: rows of several lists, and shared lists' rows. */
  | 'end'
  /** Before the due beside a one-line row's title, so the dues stay in one column. */
  | 'due'
  /** After the title: a lane's shared to-dos. */
  | 'after'
  /** In the list's mark's place before the title: calendar days without lanes. */
  | 'mark';

/** Who a row is for, and where it draws them. */
export interface RowPeople {
  /** Their tokens, in order. */
  readonly tokens: readonly string[];
  readonly at: FacesAt;
}

/** A person as a face draws them. */
interface Face {
  readonly name: string;
  readonly picture?: string;
  /** Someone the card cannot name, drawn as "?". */
  readonly unknown?: boolean;
}

/**
 * Whether a card draws people at all: it assigns (`todos.assignees`, on by itself once it has a
 * person and a shared list that keeps notes).
 *
 * @param model - The model
 * @returns Whether it does
 */
export const drawsPeople = (model: Model): boolean => !!model.notesLine?.assigning;

/**
 * The people a shared list's to-do is assigned to, as drawn: none on a list that takes no
 * assignees here, a person's list included, whatever its notes hold; each by the token the card
 * knows them by, once; and only those the card can name. Someone it cannot is left off its rows,
 * which then draw as they do while nobody is assigned; the details still list them, so they can
 * be taken off.
 *
 * @param session - The surface's session
 * @param list - Its list
 * @param row - The row
 * @returns Their tokens
 */
export function assigneesShown(
  session: Session,
  list: ListModel,
  row: RowModel,
): readonly string[] {
  if (!list.assigns) return [];
  const tokens = row.meta?.assignees ?? [];
  if (!tokens.length) return tokens;
  const roster = session.model().notesLine?.roster;
  const known = (roster ? tokens.map((token) => canonicalToken(roster, token)) : tokens).filter(
    (token) => canName(session, token),
  );
  return [...new Set(known)];
}

/**
 * Whether the card can name someone a to-do's notes hold: one of its people, by their token or
 * their identity's id, or a Home Assistant person.
 *
 * @param session - The surface's session
 * @param token - Their token
 * @returns Whether it can
 */
export function canName(session: Session, token: string): boolean {
  return !faceOf(session, token).unknown;
}

/**
 * Whose a row is where rows of several lists meet: its list's person on her own list (model A),
 * else the people it is assigned to.
 *
 * @param session - The surface's session
 * @param model - The model
 * @param list - Its list
 * @param row - The row
 * @returns Their tokens; none on a card that draws no people
 */
export function whoseRow(
  session: Session,
  model: Model,
  list: ListModel,
  row: RowModel,
): readonly string[] {
  if (!drawsPeople(model)) return [];
  const owner = model.notesLine!.roster.ownerOf?.(list.id);
  if (owner !== undefined) return [owner];
  return assigneesShown(session, list, row);
}

/**
 * A person as the card knows them: the roster's, by their token or their identity's id, else a
 * Home Assistant person the notes name though the card does not, else "Unknown".
 *
 * @param session - The surface's session
 * @param token - Their token
 * @returns Their name and picture
 */
function faceOf(session: Session, token: string): Face {
  const hass = session.host.hass();
  const roster = session.model().notesLine?.roster;
  const canonical = roster ? canonicalToken(roster, token) : token;
  const person: RosterPerson | undefined = roster?.people.find((each) => each.token === canonical);
  const attributes = (id: string | undefined) =>
    id && PERSON_ID.test(id) ? hass?.states?.[id]?.attributes : undefined;
  const own = attributes(canonical);
  const friendly = typeof own?.friendly_name === 'string' ? own.friendly_name.trim() : '';
  const known = person?.name ?? (friendly || person?.identity);
  const name = known ?? session.strings().unknownPerson;
  // Only the card's own people can name a picture's address; a token the notes hold beyond them
  // shows a picture only as a Home Assistant person's, never as an address of its own, which
  // anyone who edits the list could otherwise make every viewer fetch.
  const source = person ? person.picture : PERSON_ID.test(canonical) ? canonical : undefined;
  const shown = attributes(source);
  const picture =
    source && PERSON_ID.test(source)
      ? typeof shown?.entity_picture === 'string'
        ? shown.entity_picture
        : undefined
      : source;
  return { name, ...(picture && { picture }), ...(known === undefined && { unknown: true }) };
}

/**
 * A person's initial, for a face with no picture.
 *
 * @param name - Their name
 * @returns One character, in upper case
 */
function initialOf(name: string): string {
  const [first = '?'] = Array.from(name.trim());
  return first.toLocaleUpperCase();
}

/**
 * People's names joined as the language joins a list: "Anna and Ben".
 *
 * @param session - The surface's session
 * @param tokens - Their tokens
 * @returns The names
 */
export function peopleNames(session: Session, tokens: readonly string[]): string {
  const names = tokens.map((token) => faceOf(session, token).name);
  type ListFormat = new (
    locales: string[],
    options: { type: string; style: string },
  ) => { format(items: string[]): string };
  const Format = (Intl as unknown as { ListFormat?: ListFormat }).ListFormat;
  const language = session.host.language();
  try {
    if (Format) {
      return new Format(intlLocales(language), { type: 'conjunction', style: 'long' }).format(
        names,
      );
    }
  } catch {
    // A language the browser cannot list in reads as commas.
  }
  return names.join(', ');
}

/**
 * The words a row's name adds for its people and priority: ", assigned to Anna and Ben, high
 * priority", or ", not assigned" for a to-do nobody the card recognizes was given, on a list that
 * assigns on a card that offers Assigned To (DESIGN §3), so the words say it where no face can.
 * Empty where it has neither.
 *
 * @param session - The surface's session
 * @param tokens - Its people
 * @param priority - Its priority, where drawn
 * @param list - Its list, where a to-do nobody took is said to be not assigned
 * @returns The words, each led by a comma
 */
export function whoWords(
  session: Session,
  tokens: readonly string[],
  priority: Priority | undefined,
  list?: ListModel,
): string {
  const s = session.strings();
  const people = tokens.length
    ? `, ${fill(s.assignedToNames, { names: peopleNames(session, tokens) })}`
    : list?.assigns && session.model().notesLine?.offersAssignees
      ? `, ${s.notAssignedWords}`
      : '';
  const level =
    priority === undefined
      ? ''
      : `, ${[s.lowPriority, s.mediumPriority, s.highPriority][priority - 1]}`;
  return `${people}${level}`;
}

/**
 * A row's priority, where the card draws it: on a list that takes one here.
 *
 * @param list - Its list
 * @param row - The row
 * @returns Its priority, or undefined
 */
export function priorityShown(list: ListModel, row: RowModel): Priority | undefined {
  return list.prioritizes ? row.meta?.priority : undefined;
}

/**
 * A priority's marks, "!", "!!" or "!!!", hidden from assistive technology, which reads the
 * row's name.
 *
 * @param session - The surface's session
 * @param priority - The priority
 * @returns The marks
 */
export function priorityMarks(session: Session, priority: Priority): TemplateResult {
  const { html } = session.kit.lit;
  return html`<span class="todo-priority" aria-hidden="true">${'!'.repeat(priority)}</span>`;
}

/**
 * People's faces, overlapping: a picture, else an initial on a neutral disc, up to `most`, then
 * "+N" in the next one's place. Hidden from assistive technology, which reads the row's name.
 *
 * @param session - The surface's session
 * @param tokens - Their tokens
 * @param at - Where they stand, which sets their size and outline
 * @param most - The most faces drawn before "+N"
 * @returns The faces
 */
export function faces(
  session: Session,
  tokens: readonly string[],
  at: FacesAt | 'month' | 'tile',
  most = 3,
): TemplateResult {
  const { html, nothing } = session.kit.lit;
  // Four people read as three faces and "+1", never as a fourth face squeezed in.
  const shown = tokens.length > most ? tokens.slice(0, most) : tokens;
  const more = tokens.length - shown.length;
  return html`<span
    class=${`todo-faces todo-faces-${at}${shown.length + (more ? 1 : 0) > 1 ? ' todo-faces-stack' : ''}`}
    aria-hidden="true"
    >${shown.map((token) => {
      const face = faceOf(session, token);
      return face.picture
        ? html`<span class="todo-face">${session.kit.picture(face.picture, { alt: '' })}</span>`
        : html`<span class="todo-face todo-face-initial"
            ><span>${face.unknown ? '?' : initialOf(face.name)}</span></span
          >`;
    })}${more ? html`<span class="todo-face todo-face-more"><bdi dir="ltr">+${more}</bdi></span>` : nothing}</span
  >`;
}

/**
 * The tile a person is picked by in the details: her face and her name.
 *
 * @param session - The surface's session
 * @param token - Her token
 * @returns The face, and the name
 */
export function personTile(
  session: Session,
  token: string,
): { readonly face: TemplateResult; readonly name: string } {
  return { face: faces(session, [token], 'tile', 1), name: faceOf(session, token).name };
}
