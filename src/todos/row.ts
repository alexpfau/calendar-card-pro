/**
 * One to-do row as every to-do surface draws it (spec §6.7, §16): the ring in a 44 px check cell,
 * then the details button over the rest; a read-only item is one button over the row, its ring
 * thin. The To-dos view and the sidebar draw the same row, so a row reads and is pressed alike
 * wherever it is; each passes its own presses and an id prefix of its own.
 */

import type { TemplateResult } from 'lit';

import { ICON_INFO } from './icons';
import { listAvatarSize } from './list-avatar';
import { type ListModel, type RowModel, notesOf } from './model';
import {
  type RowPeople,
  faces,
  ownerNames,
  priorityMarks,
  priorityShown,
  saysList,
  slotAvatar,
  whoWords,
  whoseRow,
} from './people';
import { checkoffText } from './popover';
import { ringMarks } from './ring';
import { beginPress, endPress, isRowsClick } from './row-body';
import type { Session } from './session';
import { dueText } from './text';
import type { TodoPopoverSession } from '../interaction/popover-model';

/** What a row does when pressed, and where its ids start. */
export interface RowOptions {
  /** A press on its checkbox. */
  readonly press: (ev: MouseEvent) => void;
  /** Whether this row's info button has its details open. */
  readonly infoOpen?: boolean;
  /**
   * A press on its details, beside the control pressed, with the click: its `detail` is 0 where
   * the keyboard or assistive technology pressed the focused control, not a pointer.
   */
  readonly open: (anchor: Element, ev: MouseEvent) => void;
  /**
   * Its ids' prefix, so two surfaces of one card never share an id; the details button is also
   * described by the element `<prefix>-edit` holds ("Edit item").
   */
  readonly prefix: string;
  /**
   * The list's label before the title, where rows of several lists or a list among events meet
   * (`Session.label`); absent where one list's rows sit under its own header.
   */
  readonly label?: unknown;
  /**
   * The list's profile's avatar ahead of that label (`list-avatar.ts`), where one leads the row;
   * an assigned to-do's faces take its place on a calendar day without lanes.
   */
  readonly avatar?: unknown;
  /** Whether the label and title sit beside a calendar day's axis. */
  readonly calendarRow?: boolean;
  /**
   * Whether the label leads the line under the title, beside the list's name that line starts with,
   * rather than the title (backlog item 559): in the To-dos view's and the sidebar's lists of
   * several lists, so every title there starts on the titles' column. Among events it leads the
   * title, as a calendar's label leads an event's.
   */
  readonly labelInMeta?: boolean;
  /**
   * Whether the row draws an (i) at its end that opens its details as its body does (backlog item
   * 502): for a pointer that hovers, while the row is hovered or holds focus, and never in the Tab
   * order, since the body is the same control there. The To-dos view's rows draw it.
   */
  readonly info?: boolean;
  /**
   * The keys that move the row among its list's rows (backlog item 460), named on its details
   * button as `aria-keyshortcuts`; absent where it keeps its place.
   */
  readonly keys?: string;
  /**
   * Whether its notes show under its title, before the line under it (backlog item 720): up to
   * eight lines, the eighth ending "…" where they run on. Read as part of its description.
   */
  readonly notes?: boolean;
  /**
   * The most lines its notes take, each cut to one line, the last ending "…" where more follow:
   * on All's list cards, which plan their rows' heights (backlog item 755). Eight, wrapped, where
   * omitted.
   */
  readonly noteLines?: number;
  /** What its (i) does, where it differs from a press on its body (backlog item 755). */
  readonly details?: (anchor: Element, ev: MouseEvent) => void;
  /** How an edit sent from it stands, said under its title as a check-off's state is. */
  readonly edit?: { readonly text: string; readonly error: boolean };
  /**
   * Who it is for, and where its faces go (backlog item 817, `people.ts`); absent, or with no one,
   * where it draws no people. Its name says them either way.
   */
  readonly people?: RowPeople;
  /**
   * The list it comes from, named right after its title on the title's line, where rows of
   * several lists share one queue (backlog item 821, `profile-groups.ts` › `sourceOf`); absent
   * where its list's header names it.
   */
  readonly source?: unknown;
  /**
   * Whether that source leads the line under the title instead, after the due and a middle dot,
   * or makes that line where the row has no due: in rows of two lines, the To-dos view's and the
   * sidebar's Today among them, so a title that wraps takes the row's whole width rather than
   * leaving its source cut short at the end of its first line.
   */
  readonly sourceInMeta?: boolean;
}

/**
 * A row.
 *
 * @param session - The host's session
 * @param list - Its list
 * @param row - The row
 * @param meta - The line under its title, or beside it in a one-line row
 * @param options - Its presses and ids
 * @returns The row
 */
export function rowTemplate(
  session: Session,
  list: ListModel,
  row: RowModel,
  meta: TemplateResult | string,
  options: RowOptions,
): TemplateResult {
  const { html, nothing } = session.kit.lit;
  const s = session.strings();
  const item = row.item;
  const overdue = row.due.overdue && !row.done;
  const intent = row.intent;
  const busy =
    !!row.moving || (!!item.uid && !intent && !!session.consumer.ops?.busy(row.listId, item.uid));
  // A to-do a drop is moving here checks and opens nothing until it has landed (backlog item 606).
  const press = row.moving ? (ev: MouseEvent) => ev.preventDefault() : options.press;
  const open = row.moving ? () => undefined : options.open;
  const checkoff = checkoffText(intent, s);
  const status = checkoff || options.edit?.text || '';
  // An edit still being sent is said quietly; every failure in the error ink, as a check-off's.
  const statusQuiet = !checkoff && !!options.edit && !options.edit.error;
  const id = `${options.prefix}-${encodeId(row.key)}`;
  const statusId = status ? `${id}-status` : undefined;
  // Who it is for and its priority, in words, its faces and marks being hidden (backlog item 817):
  // everyone it is given to, also where a lane's header draws the only face.
  const given = whoseRow(session, session.model(), list, row);
  const owners = ownerNames(session, list, given);
  // Its due and list (spec §16), so two of one title from two lists are told apart; hidden, as the
  // row shows them, and read only as the description the controls point at. The list is left out
  // where the name says it as whose the to-do is (backlog item 783).
  const due = item.due.kind === 'none' ? '' : dueText(item.due, row.due, session.clock(), s);
  const aboutText = [due, saysList(owners, list) ? '' : list.name].filter(Boolean).join(', ');
  const about = aboutText
    ? html`<span hidden id=${`${id}-about`}>${session.inDirection(aboutText)}</span>`
    : nothing;
  const notes = options.notes ? (notesOf(row)?.trim() ?? '') : '';
  const notesId = notes ? `${id}-notes` : undefined;
  const noteText = notesId ? drawNotes(session, notes, notesId, options.noteLines) : undefined;
  const linked = !!noteText?.links;
  const notesClass = options.noteLines
    ? 'todo-notes todo-note-lines'
    : linked && notes!.split('\n').length > NOTES_SHOWN
      ? 'todo-notes todo-notes-more'
      : 'todo-notes';
  // Beside links the body is no button, so what its name and description say is not read twice.
  const unread = linked ? 'true' : nothing;
  const described = [aboutText && `${id}-about`, notesId, statusId].filter(Boolean).join(' ');
  const who = options.people?.tokens ?? [];
  const at = who.length ? options.people!.at : undefined;
  const priority = priorityShown(list, row);
  const words = whoWords(session, given, priority, list);
  const name = `${[item.summary, overdue ? s.overdue : '', ...owners].filter(Boolean).join(', ')}${words}`;
  const classes = [
    'todo-row',
    row.done ? 'todo-completed' : '',
    overdue ? 'todo-overdue' : '',
    busy ? 'todo-busy' : '',
    at ? 'todo-faced' : '',
  ]
    .filter(Boolean)
    .join(' ');
  // The label joins the title's one binding rather than taking one of its own, so a row without one
  // keeps the markup it always had.
  // On a calendar day an assigned shared to-do's avatar takes its list's (decision D11).
  // The list's own label follows, so a calendar's or list's label stays beside whoever does it.
  // The avatar sits in a box of its own, centered on the title's line as a picture label is (570).
  // The assignee's avatar is drawn as the list's, in the same box (A17).
  const slot = at === 'mark' ? slotAvatar(session, who, list.id, options.avatar) : options.avatar;
  const avatarLed = slot !== undefined && slot !== nothing;
  const lead = avatarLed ? html`<span class="todo-avatar-lead">${slot}</span>` : nothing;
  const own = options.label ?? nothing;
  const label = lead === nothing ? own : own === nothing ? lead : html`${lead}${own}`;
  // No text stands beside the icon: its circle is drawn in the same line before it, where a space
  // would push the icon off the circle's middle (styles.ts, DESIGN A47).
  // prettier-ignore
  const info = options.info
    ? html`<button
        type="button"
        class="todo-info"
        tabindex="-1"
        aria-label=${s.moreOptions}
        aria-expanded=${options.infoOpen ? 'true' : nothing}
        aria-describedby=${described || nothing}
        title=${s.moreOptions}
        @click=${(ev: MouseEvent) =>
          (row.moving ? open : (options.details ?? open))(ev.currentTarget as Element, ev)}
      ><svg class="todo-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d=${ICON_INFO}></path></svg
      ></button>`
    : nothing;
  // Faces at the row's end take a column of their own, before the (i); a press on them opens the
  // row as its body does. Where the row draws an (i), a pointer coming onto them from outside the
  // row holds the (i) out of its reach until it moves (holdInfo).
  const end =
    at === 'end'
      ? html`<span
          class="todo-faces-hold"
          @pointerenter=${options.info ? holdInfo : nothing}
          @click=${(ev: MouseEvent) => {
            const body = (ev.currentTarget as Element).parentElement?.querySelector('.todo-body');
            if (body) open(body, ev);
          }}
          >${faces(session, who, 'end')}</span
        >`
      : nothing;
  // The (i) joins the description's one binding, so a row without it keeps the markup it had.
  const tail = info === nothing && end === nothing ? about : html`${end}${info}${about}`;
  const inMeta = !!options.labelInMeta && !!meta && label !== nothing;
  const metaText = inMeta ? html`${label}${meta}` : meta;
  // A source under the title follows the due, or stands alone where the row has none; one beside
  // the title keeps the line the row always had.
  const sourceBelow = !!options.sourceInMeta && options.source !== undefined;
  const metaLine = sourceBelow
    ? html`<span class="todo-meta todo-meta-sourced" aria-hidden=${unread}
        >${
          meta
            ? html`<span class="todo-meta-due">${metaText}</span
                ><span class="todo-meta-dot" aria-hidden="true">·</span>`
            : nothing
        }${options.source}</span
      >`
    : meta
      ? html`<span class="todo-meta" aria-hidden=${unread}>${metaText}</span>`
      : nothing;
  // Before the due beside a one-line row's title, so the dues stay in their column; under a
  // two-line row's title, first on its line, which they share with the due and the source.
  const line =
    at === 'due'
      ? html`${faces(session, who, 'due')}${metaLine}`
      : at === 'below'
        ? html`<span class="todo-meta-line">${faces(session, who, 'below')}${metaLine}</span>`
        : metaLine;
  // The notes join the line's one binding rather than taking one of their own, so a row without
  // them keeps the markup it always had.
  // Keep the label at the row's start even when the title reads the other way.
  const labeled = label !== nothing && !inMeta;
  const avatarSize = avatarLed && labeled ? listAvatarSize(session, list.id) : undefined;
  const isolateTitle =
    labeled &&
    options.calendarRow &&
    (session.kit.dashboardDirection(session.host.hass()) === 'rtl' ||
      session.kit.titleDirection(item.summary) === 'rtl');
  const titleText = isolateTitle
    ? html`<span class="todo-title-text" dir="auto">${item.summary}</span>`
    : item.summary;
  // Its priority's marks lead the title, and a lane's faces follow it; a row with neither keeps
  // the markup it always had.
  const title =
    priority !== undefined || at === 'after'
      ? html`${priority !== undefined ? priorityMarks(session, priority) : nothing}${titleText}${at === 'after' ? faces(session, who, 'after') : nothing}`
      : titleText;
  // A row naming its source beside its title draws it on the title's line; one that does not
  // keeps the markup it always had, written as it always was.
  // prettier-ignore
  const body =
    options.source === undefined || sourceBelow
      ? html`<span
      class=${isolateTitle ? 'todo-title todo-title-split' : 'todo-title'}
      dir=${isolateTitle ? nothing : 'auto'}
      aria-hidden=${unread}
      style=${avatarSize === undefined ? nothing : `--ccp-avatar-size: ${avatarSize}`}
      >${labeled ? html`${label}${title}` : title}</span
    >
    ${notes ? html`<span class=${notesClass} id=${linked && options.noteLines ? nothing : notesId!} dir="auto">${noteText!.drawn}</span>${line}` : line}
    ${status ? html`<span class=${statusQuiet ? 'todo-line-status todo-line-quiet' : 'todo-line-status'} id=${statusId!}>${status}</span>` : nothing}`
      : html`<span class="todo-title-line" aria-hidden=${unread}
        ><span
          class=${isolateTitle ? 'todo-title todo-title-split' : 'todo-title'}
          dir=${isolateTitle ? nothing : 'auto'}
          >${labeled ? html`${label}${title}` : title}</span
        >${options.source}</span
      >
    ${notes ? html`<span class=${notesClass} id=${linked && options.noteLines ? nothing : notesId!} dir="auto">${noteText!.drawn}</span>${line}` : line}
    ${status ? html`<span class=${statusQuiet ? 'todo-line-status todo-line-quiet' : 'todo-line-status'} id=${statusId!}>${status}</span>` : nothing}`;
  // Notes that hold a web address make the body a box, the button that opens the to-do lying under
  // its text and each address standing over it: a link in a button is no link to the keyboard, to a
  // screen reader or to Firefox. A press anywhere but on a link is the body's, as on a button.
  if (linked) {
    const state = item.noStatus ? s.noStatus : row.done ? s.completed : s.open;
    const ring = html`<span class="todo-check"
      ><span class=${`todo-ring thin${ringMarks(row)}`}></span
    ></span>`;
    return html`<div
      class=${row.checkable ? classes : `${classes} todo-read-only`}
      data-key=${row.key}
      aria-busy=${busy ? 'true' : nothing}
      style="--calendar-card-todo-ring:${list.ring}"
      @pointerenter=${options.info ? markTitleLine : nothing}
      @focusin=${options.info ? markTitleLine : nothing}
      @focusout=${options.info ? stillOnBlur : nothing}
    >
      ${
        row.checkable
          ? html`<label class="todo-check"
              ><input
                type="checkbox"
                class="todo-ring"
                .checked=${row.done}
                aria-label=${name}
                aria-describedby=${described || nothing}
                aria-disabled=${row.moving || intent?.state === 'sending' || intent?.state === 'acknowledged' ? 'true' : nothing}
                @click=${press}
            /></label>`
          : nothing
      }
      <div
        class=${row.checkable ? 'todo-body' : 'todo-body todo-body-whole'}
        @pointerdown=${beginPress}
        @pointerup=${endPress}
        @click=${(ev: MouseEvent) => {
          if (isRowsClick(ev)) open(ev.currentTarget as Element, ev);
        }}
      >
        <button
          type="button"
          class="todo-press"
          aria-label=${row.checkable ? name : `${name}, ${state}, ${s.readOnly}`}
          aria-describedby=${[row.checkable && `${options.prefix}-edit`, described].filter(Boolean).join(' ') || nothing}
          aria-keyshortcuts=${options.keys ?? nothing}
        ></button>
        ${row.checkable ? nothing : ring}<span class="todo-text">${body}</span>
      </div>
      ${tail}
    </div>`;
  }
  // The ring color is the row's, so every ring in it takes it: the check's, and the one a Columns
  // row too narrow for its check draws before its title, which once drew in the primary color.
  if (!row.checkable) {
    const state = item.noStatus ? s.noStatus : row.done ? s.completed : s.open;
    return html`<div
      class=${`${classes} todo-read-only`}
      data-key=${row.key}
      aria-busy=${busy ? 'true' : nothing}
      style="--calendar-card-todo-ring:${list.ring}"
      @pointerenter=${options.info ? markTitleLine : nothing}
      @focusin=${options.info ? markTitleLine : nothing}
      @focusout=${options.info ? stillOnBlur : nothing}
    >
      <button
        type="button"
        class="todo-body todo-body-whole"
        aria-label=${`${name}, ${state}, ${s.readOnly}`}
        aria-describedby=${described || nothing}
        aria-keyshortcuts=${options.keys ?? nothing}
        @click=${(ev: MouseEvent) => open(ev.currentTarget as Element, ev)}
      >
        <span class="todo-check"><span class=${`todo-ring thin${ringMarks(row)}`}></span></span
        ><span class="todo-text">${body}</span>
      </button>
      ${tail}
    </div>`;
  }
  return html`<div
    class=${classes}
    data-key=${row.key}
    aria-busy=${busy ? 'true' : nothing}
    style="--calendar-card-todo-ring:${list.ring}"
    @pointerenter=${options.info ? markTitleLine : nothing}
    @focusin=${options.info ? markTitleLine : nothing}
    @focusout=${options.info ? stillOnBlur : nothing}
  >
    <label class="todo-check"
      ><input
        type="checkbox"
        class="todo-ring"
        .checked=${row.done}
        aria-label=${name}
        aria-describedby=${described || nothing}
        aria-disabled=${row.moving || intent?.state === 'sending' || intent?.state === 'acknowledged' ? 'true' : nothing}
        @click=${press}
    /></label>
    <button
      type="button"
      class="todo-body"
      aria-label=${name}
      aria-describedby=${[`${options.prefix}-edit`, described].filter(Boolean).join(' ')}
      aria-keyshortcuts=${options.keys ?? nothing}
      @click=${(ev: MouseEvent) => open(ev.currentTarget as Element, ev)}
    >
      <span class="todo-text">${body}</span>
    </button>
    ${tail}
  </div>`;
}

/**
 * How far a held pointer moves, across and down together, before the (i) under it can be reached.
 * A mouse at rest does not move at all; a hand meaning to move travels more than this in one event.
 */
const HOLD_SLOP = 4;

/** Where a row's faces slide aside for its (i), as the stylesheet asks. */
const SLIDES = '(hover: hover) and (pointer: fine)';

/**
 * Holds a row's (i) out of the pointer's reach while a pointer that came onto the row's faces from
 * outside the row has not moved (DESIGN A35). Hovered, a row's faces slide inward and its (i)
 * fades in where the last of them stood, so a pointer that came to rest on a face would otherwise
 * find itself on the (i), and a press meant to open the row would open its details. The faces' box
 * does not move, so the held pointer stays on it and a press still opens the row. A pointer moving
 * on from the body or the check never left the row, and reaches the (i) at once; a touch never
 * hovers.
 *
 * @param ev - The pointer's arrival on the faces
 */
export function holdInfo(ev: PointerEvent): void {
  if (ev.pointerType === 'touch') return;
  const row = (ev.currentTarget as Element | null)?.parentElement;
  const from = ev.relatedTarget as Node | null;
  if (!row || row.hasAttribute('data-info-held') || (from && row.contains(from))) return;
  const { clientX: x, clientY: y } = ev;
  row.setAttribute('data-info-held', '');
  const release = (next: PointerEvent) => {
    // A press begun here ends here, wherever the hand drifts meanwhile, or it lands on nothing.
    if (
      next.type === 'pointermove' &&
      (next.buttons !== 0 || Math.abs(next.clientX - x) + Math.abs(next.clientY - y) < HOLD_SLOP)
    ) {
      return;
    }
    row.removeAttribute('data-info-held');
    row.removeEventListener('pointermove', release);
    row.removeEventListener('pointerleave', release);
  };
  row.addEventListener('pointermove', release);
  row.addEventListener('pointerleave', release);
}

/**
 * Tells the stylesheet where a row's title line ends, as the (i) comes over the row's end: the text
 * fades beside it on that line alone, and the notes below stay readable. Its height is the font's,
 * and a short row stands in the middle of its own, so only the page as laid out knows.
 *
 * @param ev - The pointer or the keyboard's focus arriving in the row
 */
export function markTitleLine(ev: Event): void {
  // Only a fine pointer that hovers slides anything (styles.ts).
  if (!window.matchMedia?.(SLIDES).matches) return;
  const inside = (ev.currentTarget as Element).querySelector<HTMLElement>('.todo-body');
  const words = inside?.querySelector('.todo-title');
  if (!inside || !words) return;
  const end = words.getBoundingClientRect().bottom - inside.getBoundingClientRect().top;
  inside.style.setProperty('--todo-fade-until', `${Math.round(end)}px`);
}

/**
 * Keeps a row the keyboard's focus leaves from sliding back (DESIGN A35): its faces and its (i)
 * return at once, as they came, rather than over the hover's 160 ms. Only where the pointer is
 * not over the row, so a hand leaving it still sees the slide; the stylesheet asks it only of a
 * row not under the pointer, and the pointer's next arrival lets it go.
 *
 * @param ev - Focus leaving somewhere in the row
 */
export function stillOnBlur(ev: FocusEvent): void {
  const row = ev.currentTarget as Element;
  const to = ev.relatedTarget as Node | null;
  if ((to && row.contains(to)) || row.hasAttribute('data-info-still') || row.matches(':hover')) {
    return;
  }
  // Only a fine pointer that hovers slides anything (styles.ts).
  if (!window.matchMedia?.(SLIDES).matches) return;
  row.setAttribute('data-info-still', '');
  row.addEventListener('pointerenter', () => row.removeAttribute('data-info-still'), {
    once: true,
  });
}

/** The most lines of a row's notes drawn whole, as the stylesheet cuts them (`.todo-notes`). */
const NOTES_SHOWN = 8;

/** A row's notes as drawn, and whether a web address among them is a link. */
interface DrawnNotes {
  readonly drawn: unknown;
  readonly links: boolean;
}

/**
 * A row's notes, whole or cut to their first lines, each web address in them a link as the
 * details draw it (`popover.ts`), and as an event's row does: the card's own link, which looks the
 * same in both. Not a character of the notes changes, so a press beside a link opens their field
 * with the caret where it was. Notes with no address draw as they always did.
 *
 * Cut, each line is on one line of its own, the last ending "…" where more follow, and marks where
 * it starts in the notes (`data-at`), so a press on it opens the notes' field with the caret in
 * the same place (`edit.ts` › `caretOffset`). The notes whole are read as the row's description,
 * as notes that wrap are.
 *
 * @param session - The host's session
 * @param notes - The notes, trimmed
 * @param id - The id the row's description reads them by
 * @param most - The most lines drawn; all of them, wrapped, where omitted
 * @returns The notes
 */
function drawNotes(
  session: Session,
  notes: string,
  id: string,
  most: number | undefined,
): DrawnNotes {
  const { html, nothing } = session.kit.lit;
  const linkIn = (text: string, more = ''): DrawnNotes => {
    const pieces = session.kit.linkPlainText(text);
    if (!pieces.some((piece) => piece.href)) return { drawn: text + more, links: false };
    const drawn = pieces.map((piece) =>
      piece.href
        ? html`<a
            class="event-link"
            href=${piece.href}
            target="_blank"
            rel="noopener noreferrer"
            draggable="false"
            >${piece.text}</a
          >`
        : piece.text,
    );
    return { drawn: [...drawn, more], links: true };
  };
  if (most === undefined) return linkIn(notes);
  const lines: Array<{ readonly at: number; readonly text: string }> = [];
  let at = 0;
  for (const text of notes.split('\n')) {
    if (text.trim()) lines.push({ at, text });
    at += text.length + 1;
  }
  const shown = lines.slice(0, most).map((line, index) => ({
    at: line.at,
    ...linkIn(line.text, index === most - 1 && lines.length > most ? ' …' : ''),
  }));
  const links = shown.some((line) => line.links);
  // The whole notes are read from one place; beside links that place is theirs alone, and a line
  // with a link in it is read where it stands.
  const drawn = html`${shown.map(
      (line) =>
        html`<span
          class="todo-note-line"
          aria-hidden=${line.links ? nothing : 'true'}
          data-at=${line.at}
          >${line.drawn}</span
        >`,
    )}<span class="todo-visually-hidden" id=${links ? id : nothing} ?hidden=${links}
      >${notes}</span
    >`;
  return { drawn, links };
}

/**
 * A key made safe for an id, one id per key: every character but a letter, a digit or `-` is
 * written as `_`, its code point in hex and `_`, `_` included, so no two keys share an id.
 *
 * @param key - The key
 * @returns The id's part
 */
export function encodeId(key: string): string {
  return key.replace(/[^a-zA-Z0-9-]/gu, (ch) => `_${ch.codePointAt(0)!.toString(16)}_`);
}

/**
 * Whether a row's check-off is still on its way: held, sending or acknowledged.
 *
 * @param row - The row
 * @returns Whether it is
 */
export function inFlight(row: RowModel): boolean {
  const state = row.intent?.state;
  return state === 'held' || state === 'sending' || state === 'acknowledged';
}

/**
 * A popover session that tells the surface that opened it when it ends, so whatever waits for
 * the popover to close waits no longer.
 *
 * @param inner - The session
 * @param onEnd - Told once it is disposed
 * @returns The same session
 */
export function whenEnded(inner: TodoPopoverSession, onEnd: () => void): TodoPopoverSession {
  return {
    attach: inner.attach,
    render: inner.render,
    get label() {
      return inner.label;
    },
    get color() {
      return inner.color;
    },
    get busy() {
      return inner.busy;
    },
    carry: inner.carry,
    preview: inner.preview,
    dispose: () => {
      inner.dispose();
      onEnd();
    },
  };
}
