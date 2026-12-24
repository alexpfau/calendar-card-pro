/**
 * Who a to-do is for, and how important it is, as every surface draws them (backlog items 817,
 * 821): round faces for its assignees, and one to three marks before its title for its priority.
 *
 * One profile is one assignee (DESIGN §3). A to-do's notes line names its assignees by token, and
 * the token the card writes is a profile's id, so two profiles linking one Home Assistant person are
 * two assignees. A `person.*` token an older build wrote is an alias for the first profile, in
 * profile order, that links that person (`assignees.ts` › `canonicalToken`): read as that profile,
 * and replaced by its id only once someone edits that to-do's Assigned To. A token no profile
 * answers to is passed over in silence, with no face, no "?" and no words, and kept in the line on
 * every write.
 *
 * Where a to-do lives stays its list's to say (its avatar, label, color, name, header or lane), and
 * who does it is said by its assignees' faces alone, so a to-do nobody the card recognizes was given
 * draws no assignee's face anywhere, whichever profile's list it sits on.
 *
 * - **Where rows of several lists meet** (the sidebar's Today, the To-dos view's Today, Scheduled
 *   and Completed by date, the Overdue peek): faces at the row's end, up to three, then "+N".
 * - **Under one list's header** (the sidebar's Lists, a list's page, All's cards): faces at the
 *   row's end, or before the due on the sidebar's one-line rows.
 * - **On calendar days without lanes**: the assignee's avatar takes the place of the list's, drawn
 *   exactly as it is ({@link slotAvatar}), ahead of the list's own label; several overlap there, up
 *   to three, then "+N" (backlog item 849); the list's avatar comes back once nobody is assigned.
 * - **In lanes**: faces after the title.
 *
 * A row's name says whose it is ({@link ownerNames}), its assignees and its priority in words, "not
 * assigned" included where the card offers Assigned To; the faces and marks are hidden from assistive technology, so nothing is read
 * twice.
 */

import type { TemplateResult } from 'lit';

import { canonicalToken, knownToken } from './assignees';
import {
  type AvatarData,
  graphemes,
  initialsOf,
  lettersAreWide,
  lettersShare,
  renderAvatar,
  soleSource,
} from './avatar';
import { intlLocales } from './intl-locales';
import type { RosterPerson } from './kit';
import { isListOwner } from './list-avatar';
import type { ListModel, Model, RowModel } from './model';
import { ownerAndSource, sameName } from './names';
import type { Priority } from './notes-line';
import type { Session } from './session';
import { fill } from './text';

/** Where a row draws its faces. */
export type FacesAt =
  /** At the row's end, beside the title's first line: rows of several lists, and most rows of one. */
  | 'end'
  /** Before the due beside a one-line row's title, so the dues stay in one column. */
  | 'due'
  /**
   * First on the line under a two-line row's title, before its due, at that line's size: the
   * sidebar's Lists rows, whose title keeps its whole line (DESIGN A45, N5).
   */
  | 'below'
  /** After the title: a lane's to-dos. */
  | 'after'
  /** In the list's avatar's place before the title: calendar days without lanes ({@link slotAvatar}). */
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
  /** Its profile's avatar, as the card resolves it (`rendering/avatar.ts`). */
  readonly avatar?: AvatarData;
  /** Someone the card cannot name, drawn as "?". */
  readonly unknown?: boolean;
}

/**
 * Whether a card draws people at all: it assigns (`todos.assignees`, on by itself once it has two
 * or more profiles and a list that keeps notes).
 *
 * @param model - The model
 * @returns Whether it does
 */
export const drawsPeople = (model: Model): boolean => !!model.notesLine?.assigning;

/**
 * The profiles a to-do is assigned to, as drawn: none on a list that takes no assignees here,
 * whatever its notes hold; each by its profile's id, an older build's `person.*` read as the
 * profile it aliases, once; and only those the card can name. A token it cannot is passed over in
 * silence, and its rows draw as they do while nobody is assigned.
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
 * Whether the card can name someone a to-do's notes hold: one of its profiles, by its id, or by
 * the `person.*` an older build stored for it. Any other token is passed over in silence: no face,
 * no "?", no name.
 *
 * @param session - The surface's session
 * @param token - Their token
 * @returns Whether it can
 */
export function canName(session: Session, token: string): boolean {
  const roster = session.model().notesLine?.roster;
  return !!roster && knownToken(roster, token);
}

/**
 * Whose a row is where rows of several lists meet: the profiles it is assigned to. A to-do on
 * Anna's list given to Ben is Ben's.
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
  return assigneesShown(session, list, row);
}

/**
 * A profile as a face draws it: the roster's, by its token or an older build's `person.*` for it.
 * A token no profile answers to reads as "Unknown", which only a caller that did not check
 * {@link canName} first can reach.
 *
 * @param session - The surface's session
 * @param token - Their token
 * @returns Their name and picture
 */
function faceOf(session: Session, token: string): Face {
  const roster = session.model().notesLine?.roster;
  const canonical = roster ? canonicalToken(roster, token) : token;
  const person: RosterPerson | undefined = roster?.people.find((each) => each.token === canonical);
  if (person === undefined) return { name: session.strings().unknownPerson, unknown: true };
  return { name: person.name, ...(person.avatar !== undefined && { avatar: person.avatar }) };
}

/**
 * A person's initial, for a face with no picture.
 *
 * @param name - Their name
 * @returns One character, in upper case
 */
function initialOf(name: string): string {
  const [first = '?'] = graphemes(name.trim());
  return first.toLocaleUpperCase();
}

/**
 * The letters a face with no avatar draws: its name's initials, by the rule every avatar draws a
 * name's by, so a face says "SB" where the chip says "SB", at every size; "?" for someone the card
 * does not know. Two letters take a pair's size, as an avatar's do.
 *
 * @param session - The surface's session
 * @param face - Who
 * @returns The letters
 */
function faceLetters(
  session: Session,
  face: { readonly name: string; readonly unknown?: boolean },
): TemplateResult {
  const { html, nothing } = session.kit.lit;
  const letters = face.unknown
    ? '?'
    : initialsOf(face.name, session.host.language()) || initialOf(face.name);
  const pair = graphemes(letters).length > 1;
  const wide = pair && lettersAreWide(letters);
  // The stylesheet's share of the face (todos/styles.ts › .todo-face > span), less where the
  // letters' ink would come too near its edge (avatar.ts › lettersShare).
  const share = (48 * (pair ? (wide ? 38 : 44) : 56)) / 56;
  const fits = lettersShare(letters, share);
  return html`<span
    class=${pair ? (wide ? 'todo-face-pair todo-face-wide' : 'todo-face-pair') : nothing}
    style=${fits < share ? `font-size: calc(var(--todo-face) * ${fits / 100})` : nothing}
    >${letters}</span
  >`;
}

/**
 * People's names, as the card shows them.
 *
 * @param session - The surface's session
 * @param tokens - Their tokens
 * @returns A name for each, in order
 */
export function namesOf(session: Session, tokens: readonly string[]): string[] {
  return tokens.map((token) => faceOf(session, token).name);
}

/**
 * People's names joined as the language joins a list: "Anna and Ben".
 *
 * @param session - The surface's session
 * @param tokens - Their tokens
 * @returns The names
 */
export function peopleNames(session: Session, tokens: readonly string[]): string {
  const names = namesOf(session, tokens);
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
 * priority", or ", not assigned" for a to-do nobody the card recognizes was given, on a card that
 * offers Assigned To, a list that keeps no notes included (DESIGN §3, A4), so the words say it
 * where no face can.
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
    : list && session.model().notesLine?.offersAssignees
      ? `, ${s.notAssignedWords}`
      : '';
  const level =
    priority === undefined
      ? ''
      : `, ${[s.lowPriority, s.mediumPriority, s.highPriority][priority - 1]}`;
  return `${people}${level}`;
}

/**
 * Whose a to-do is where nobody it is given to says so (backlog item 783): its list's profile, and
 * the list too where the profile holds several. A to-do given to someone is theirs, and its words
 * name them ({@link whoWords}), so none of this is said of it, nor on a card of one list alone.
 *
 * @param session - The surface's session
 * @param list - Its list
 * @param tokens - Its people, as its words name them
 * @returns The names, in order, each once
 */
export function ownerNames(
  session: Session,
  list: ListModel,
  tokens: readonly string[],
): readonly string[] {
  if (tokens.length || soleSource(session.host.config()._profiles?.profiles)) return [];
  const profile = session.host.profiles?.().find((each) => each.lists.includes(list.id));
  if (profile === undefined) return [list.name];
  return profile.lists.length > 1 ? ownerAndSource(profile.name, list.name) : [profile.name];
}

/**
 * Whether names already said hold a list's, which a description or the rest of a name then leaves
 * out.
 *
 * @param names - The names said
 * @param list - The list
 * @returns True where they do
 */
export function saysList(names: readonly string[], list: ListModel): boolean {
  return names.some((name) => sameName(name, list.name));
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
 * People's faces, overlapping: each profile's avatar, else an initial on a neutral disc, up to `most`, then
 * "+N" in the next one's place. Hidden from assistive technology, which reads the row's name.
 *
 * @param session - The surface's session
 * @param tokens - Their tokens
 * @param at - Where they stand, which sets their size
 * @param most - The most faces drawn before "+N"
 * @returns The faces
 */
export function faces(
  session: Session,
  tokens: readonly string[],
  at: Exclude<FacesAt, 'mark'> | 'tile',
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
      // The profile's own avatar, the one its chip and its events draw, as the face itself.
      return face.avatar
        ? renderAvatar(
            { html, picture: session.kit.picture, hold: session.kit.holdPicture },
            face.avatar,
            { className: 'todo-face' },
          )
        : html`<span class="todo-face todo-face-initial">${faceLetters(session, face)}</span>`;
    })}${more ? html`<span class="todo-face todo-face-more"><bdi dir="ltr">+${more}</bdi></span>` : nothing}</span
  >`;
}

/** The list's own profile, drawn as the place draws the to-do given to nobody. */
const OWNER = Symbol('owner');

/**
 * Who {@link slotAvatar} draws, in order: the list's own profile as the place draws the to-do given
 * to nobody, where that draws anything; anyone else by their avatar, or their initials where their
 * profile writes `avatar: none` (A12). The one rule for every surface that shows a to-do's people
 * in its list's avatar's place, the search panel's results included (A43).
 *
 * @param session - The surface's session
 * @param tokens - Their tokens, never empty
 * @param listId - The to-do's list
 * @param ownerDrawn - Whether the place draws anything for the to-do given to nobody
 * @returns Each one drawn, the owner as {@link OWNER}
 */
function slotWho(
  session: Session,
  tokens: readonly string[],
  listId: string,
  ownerDrawn: boolean,
): Array<AvatarData | typeof OWNER> {
  const roster = session.model().notesLine?.roster;
  const several = tokens.length > 1;
  const drawn: Array<AvatarData | typeof OWNER> = [];
  for (const token of tokens) {
    const canonical = roster ? canonicalToken(roster, token) : token;
    // Among several, an owner whose list draws nothing there is drawn as anyone else, so the
    // stack names everyone it is for; alone, the owner draws as the to-do given to nobody (A17).
    if (isListOwner(session, listId, canonical) && (!several || ownerDrawn)) {
      if (ownerDrawn) drawn.push(OWNER);
      continue;
    }
    const face = faceOf(session, token);
    drawn.push(
      face.avatar ?? {
        shape: {
          kind: 'initials',
          letters: initialsOf(face.name, session.host.language()) || initialOf(face.name),
        },
        name: face.name,
      },
    );
  }
  return drawn;
}

/**
 * The avatars a to-do's row draws in its list's avatar's place on a calendar day without lanes
 * (decision D11), as data, for a surface that draws them apart from the row, as the search panel
 * does (A43): whoever it is assigned to, as {@link slotAvatar} draws them; nobody, its list's
 * avatar where the place draws one.
 *
 * @param session - The surface's session
 * @param tokens - Who it is assigned to, as drawn; none for nobody
 * @param listId - Its list
 * @param unassigned - What the place draws for the to-do given to nobody; undefined for nothing
 * @returns The avatars, in order; none where the place draws nobody
 */
export function slotPeople(
  session: Session,
  tokens: readonly string[],
  listId: string,
  unassigned: AvatarData | undefined,
): AvatarData[] {
  if (tokens.length === 0) return unassigned ? [unassigned] : [];
  return slotWho(session, tokens, listId, unassigned !== undefined).map((each) =>
    each === OWNER ? unassigned! : each,
  );
}

/**
 * Whoever a to-do is assigned to, in its list's avatar's place on a calendar day without lanes
 * (decision D11), drawn exactly as that place draws the list's avatar (`list-avatar.ts`): the same
 * call, size and shape. The list's own profile takes exactly what the place draws for the to-do
 * given to nobody, `unassigned`, nothing included, so a to-do on Anna's list given to Anna looks the
 * same whatever hides her avatar there (`avatar: none`, `show_avatar: false`, `show_labels: false`).
 * Anyone else is drawn by their own avatar, or their initials on the neutral disc where their
 * profile writes `avatar: none` (A12). Several overlap, each drawn as the place would draw them
 * alone, up to three, then "+N" on a neutral disc of the same size for everyone else it names
 * (backlog item 849), the list's own profile among them drawn as anyone else where the place
 * draws nothing for it; one is drawn exactly as the place draws the list's avatar, with nothing
 * around it.
 *
 * @param session - The surface's session
 * @param tokens - Their tokens, never empty
 * @param listId - The to-do's list
 * @param unassigned - What the place draws for the to-do given to nobody; undefined for nothing
 * @returns The avatar, or the stack and "+N"; undefined where nobody it names draws anything there
 */
export function slotAvatar(
  session: Session,
  tokens: readonly string[],
  listId: string,
  unassigned: unknown,
): TemplateResult | undefined {
  const { html, nothing } = session.kit.lit;
  const drawable = unassigned !== undefined && unassigned !== nothing;
  const avatars = slotWho(session, tokens, listId, drawable).map((each) =>
    each === OWNER
      ? unassigned
      : renderAvatar({ html, picture: session.kit.picture, hold: session.kit.holdPicture }, each, {
          className: 'row-avatar',
        }),
  );
  // Four people read as three avatars and "+1", never as a fourth squeezed in.
  if (avatars.length === 0) return undefined;
  const shown = avatars.slice(0, 3);
  const more = avatars.length - shown.length;
  if (shown.length === 1 && more === 0) return html`${shown[0]}`;
  const rest =
    more > 0
      ? renderAvatar(
          { html, picture: session.kit.picture, hold: session.kit.holdPicture },
          { shape: { kind: 'initials', letters: `+${more}` }, name: `+${more}` },
          { className: 'row-avatar todo-slot-more' },
        )
      : nothing;
  return html`<span class="todo-slot-stack" data-count=${shown.length + (more > 0 ? 1 : 0)}
    >${shown}${rest}</span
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
