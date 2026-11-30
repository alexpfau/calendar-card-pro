/**
 * A list's add row in the To-dos view (spec §7.6, backlog item 502): a field that opens into a
 * small inline form while it has focus or holds a draft. Under the title it offers what the list
 * keeps and nothing else: a Notes line (bit 64), and date chips (bit 16 or 32): Today, Tomorrow,
 * This Weekend, Next Week and Pick a Date…, then Add Time once a date is set where the list keeps
 * times (bit 32), or a required time where it keeps no date alone (mask 103). Add and the draft's
 * (i), which carries the draft into the full add form, end the chips' line.
 *
 * Only Return or Add sends (Return in the notes too, Shift+Return starts a line there); blur
 * neither sends nor discards. After a send the row stays open, emptied, its title focused, for the
 * next one. Escape steps back: an open date or time field first, then the draft, then the row.
 */

import type { TemplateResult } from 'lit';

import { type Due, NO_DUE, dueState } from './due';
import { ICON_CLEAR, ICON_CLOCK, ICON_DATE, ICON_INFO } from './icons';
import type { ListModel } from './model';
import type { AddOperation } from './ops';
import { type AddSeed, type DueDraft, dateValue, draftOf, dueFrom, reasonText } from './popover';
import { encodeId } from './row';
import type { Session } from './session';
import { dayName, dueText, fill, relativeDay } from './text';
import { addData } from './writes';

/** A send from a list's add row, drawn under its field until it lands (spec §3.5). */
interface Pending {
  readonly title: string;
  readonly notes: string;
  readonly due: DueDraft;
  /** Set once it was refused: its row says why and stays until pressed. */
  failed?: string;
  /** Set once its outcome was left uncertain: the row goes once the list next changes. */
  uncertainAt?: number;
}

/** What a list's row holds while it is typed into. */
interface Draft {
  title: string;
  notes: string;
  due: DueDraft;
  /** Whether the row is open: it took focus and was not closed since. */
  open: boolean;
  /** Which native field a chip opened, until it is set or left. */
  picking?: 'date' | 'time';
  /** Whether Add was pressed while a required time was empty, which shows its error ink. */
  touched: boolean;
}

/** The days the date chips name, as local dates. */
export interface Presets {
  readonly today: Date;
  readonly tomorrow: Date;
  readonly weekend: Date;
  readonly nextWeek: Date;
}

/**
 * The days of a language's weekend, 0 for Sunday, from the browser's week data where it has it,
 * else Saturday and Sunday.
 *
 * @param locale - A locale `Intl` takes
 * @returns The days, in the week's order
 */
export function weekendDays(locale: string): number[] {
  try {
    const made = new Intl.Locale(locale) as Intl.Locale & {
      getWeekInfo?: () => { weekend?: number[] };
      weekInfo?: { weekend?: number[] };
    };
    const info = made.getWeekInfo?.() ?? made.weekInfo;
    if (info?.weekend?.length) return info.weekend.map((day) => day % 7);
  } catch {
    // An unknown tag, or a browser without week data, keeps the default.
  }
  return [6, 0];
}

/**
 * The days the chips name on a day (Apple Reminders' set): today, tomorrow, the weekend's first
 * day, or today within it, and the first day of next week. Days are counted on the calendar, so a
 * clock change between them moves nothing.
 *
 * @param now - The moment
 * @param firstDay - The day weeks start on, 0 for Sunday
 * @param weekend - The weekend's days, 0 for Sunday, in the week's order
 * @returns The days
 */
export function presets(now: Date, firstDay: number, weekend: readonly number[]): Presets {
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();
  const day = now.getDay();
  const ahead = (offset: number) => new Date(y, m, d + offset);
  const toWeekend = weekend.includes(day) ? 0 : (weekend[0] - day + 7) % 7;
  return {
    today: ahead(0),
    tomorrow: ahead(1),
    weekend: ahead(toWeekend),
    nextWeek: ahead((firstDay - day + 7) % 7 || 7),
  };
}

/** What the row needs of the view it sits in. */
export interface AddRowParts {
  readonly session: Session;
  /** Opens the add form, seeded, beside a control; `added` is told once Home Assistant took it. */
  readonly openAdd: (seed: AddSeed, anchor: Element, added: (add: AddOperation) => void) => void;
  /** How many changes of the lists the view has seen, which a row left uncertain waits past. */
  readonly changes: () => number;
}

/** A view's add rows. */
export interface AddRows {
  /** A list's add row, with its pending rows under it. */
  render(list: ListModel): TemplateResult;
  /** Drops the pending rows left uncertain once the lists changed past them (spec §3.5). */
  prune(changes: number): void;
}

/**
 * Makes the add rows of one To-dos view.
 *
 * @param parts - The view's session and what the row reaches of it
 * @returns The rows
 */
export function createAddRows(parts: AddRowParts): AddRows {
  const { session } = parts;
  const { host } = session;
  const { html, nothing } = session.kit.lit;
  const drafts = new Map<string, Draft>();
  /** Set while the row puts focus back itself after closing, which must not open it again. */
  let quietFocus = false;
  /**
   * Set from a pointer's press in a row until just after its click. WebKit focuses no button
   * pressed, so a press on a chip blurs the title with nothing named to take focus; a row closed
   * then would draw the chip away before its click lands.
   */
  let pressing = false;
  const pending = new Map<string, Pending[]>();

  const empty = (): DueDraft => draftOf(NO_DUE, new Date());
  const draftOfList = (listId: string): Draft => {
    let draft = drafts.get(listId);
    if (!draft) {
      draft = { title: '', notes: '', due: empty(), open: false, touched: false };
      drafts.set(listId, draft);
    }
    return draft;
  };
  /** Whether a draft holds anything a viewer typed or chose. */
  const holds = (draft: Draft) => !!(draft.title || draft.notes || draft.due.on);
  const clear = (draft: Draft) => {
    draft.title = '';
    draft.notes = '';
    draft.due = empty();
    draft.picking = undefined;
    draft.touched = false;
  };

  /**
   * Writes a draft's title and notes into the row's fields, where they are drawn. Lit sets a field
   * only when the value it drew last changes, and text typed and sent before the card drew again
   * never was drawn, so emptying the draft alone would leave it in the field.
   *
   * @param listId - The list
   */
  const fillFields = (listId: string) => {
    const draft = draftOfList(listId);
    const row = rowOf(listId);
    const title = row?.querySelector<HTMLInputElement>('.todo-add-field');
    const notes = row?.querySelector<HTMLTextAreaElement>('.todo-add-notes');
    if (title) title.value = draft.title;
    if (notes) notes.value = draft.notes;
  };

  const svg = (path: string) =>
    html`<svg class="todo-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d=${path}></path>
    </svg>`;

  /** The row's element for a list, once drawn. */
  const rowOf = (listId: string) =>
    host.root()?.querySelector<HTMLElement>(`.todo-add-row[data-list="${CSS.escape(listId)}"]`) ??
    null;

  /**
   * Puts focus on a part of a list's row once the card drew: its title field by default.
   *
   * @param listId - The list
   * @param selector - The part
   * @param picker - Whether to open the field's picker too, where the browser offers one
   */
  const focusLater = (
    listId: string,
    selector = '.todo-add-field',
    picker = false,
    quiet = false,
  ) => {
    void Promise.resolve().then(() => {
      const target = rowOf(listId)?.querySelector<HTMLInputElement>(selector);
      // A row Escape closed takes focus back without opening again.
      quietFocus = quiet;
      target?.focus();
      quietFocus = false;
      if (!picker) return;
      try {
        target?.showPicker?.();
      } catch {
        // Without a user's press or support, the field alone takes the date.
      }
    });
  };

  /** A draft's due as the list keeps it, dated whatever its time, for the chip that shows it. */
  const shownDue = (draft: Draft, list: ListModel): Due => {
    const [y, m, d] = draft.due.date.split('-').map(Number);
    if (!y) return NO_DUE;
    const timed = list.keeps.time && (draft.due.timeOn || needsTime(list));
    if (timed && /^\d{2}:\d{2}$/.test(draft.due.time)) {
      const [hh, mm] = draft.due.time.split(':').map(Number);
      return { kind: 'datetime', at: new Date(y, m - 1, d, hh, mm).getTime() };
    }
    return { kind: 'date', y, m, d };
  };

  /** Whether a list keeps a date only with a time (mask 103). */
  const needsTime = (list: ListModel) => list.keeps.time && !(list.mask & 16);

  /** A due's words, as a row says them, and whether it is overdue. */
  const words = (due: Due) => {
    const now = Date.now();
    const state = dueState(due, true, now);
    return { text: dueText(due, state, session.clock(), session.strings().overdue), state };
  };

  /**
   * Sends a list's draft (spec §7.6): the title, and its notes and due where the list keeps them;
   * the row is emptied and stays open, its title focused, a pending row under it until the item
   * lands. Nothing where the title is empty, or a required time is.
   *
   * @param list - The list
   */
  const send = (list: ListModel) => {
    const draft = draftOfList(list.id);
    const title = draft.title.trim();
    const ops = session.consumer.ops;
    if (!title || !ops || host.inert() || !list.can.add) return;
    const due = dueFrom(draft.due, list);
    if (due === null) {
      draft.touched = true;
      host.requestUpdate();
      focusLater(list.id, '.todo-add-time');
      return;
    }
    const notes = list.keeps.notes ? draft.notes.trim() : '';
    const { data, bits } = addData(due, notes || null);
    const s = session.strings();
    // The row first: the coordinator tells of the add before `add` returns, a refusal included.
    const entry: Pending = { title, notes: draft.notes, due: draft.due };
    pending.set(list.id, [...(pending.get(list.id) ?? []), entry]);
    ops.add({
      listId: list.id,
      title,
      data,
      bits,
      gate: session.gate(list.id),
      onChange: (add) => {
        const left = (pending.get(list.id) ?? []).filter((each) => each !== entry);
        if (add.uid !== undefined || add.outcome === 'confirmed') {
          pending.set(list.id, left);
        } else if (add.outcome === 'rejected' || add.outcome === 'blocked') {
          entry.failed = reasonText(add.reason, session.strings());
          host.announce(
            session.inDirection(
              `${title}: ${fill(session.strings().saveFailed, { reason: entry.failed })}`,
            ),
          );
        } else if (add.outcome === 'unknown' || add.outcome === 'unconfirmed') {
          entry.uncertainAt = parts.changes() + 1;
          host.announce(session.inDirection(`${title}: ${session.strings().notConfirmed}`));
        }
        host.requestUpdate();
      },
    });
    if (entry.failed === undefined) host.announce(session.inDirection(`${title}: ${s.adding}`));
    clear(draft);
    draft.open = true;
    fillFields(list.id);
    host.requestUpdate();
    focusLater(list.id);
  };

  /**
   * Return in a field of the row: sends, except while an input method composes, and in the notes
   * with Shift, which starts a line.
   *
   * @param list - The list
   * @param ev - The key
   */
  const sendOnReturn = (list: ListModel, ev: KeyboardEvent) => {
    if (ev.key !== 'Enter' || ev.isComposing) return;
    if (ev.shiftKey && (ev.target as Element).matches('textarea')) return;
    ev.preventDefault();
    send(list);
  };

  /**
   * Escape anywhere in the row steps back one level: an open date or time field, then the draft,
   * then the row. Past that it goes on to whatever holds the row.
   *
   * @param list - The list
   * @param ev - The key
   */
  const escape = (list: ListModel, ev: KeyboardEvent) => {
    if (ev.key !== 'Escape') return;
    const draft = draftOfList(list.id);
    let closed = false;
    if (draft.picking) {
      // A time field left empty goes with it, as the date's does.
      if (draft.picking === 'time' && !draft.due.time) draft.due = { ...draft.due, timeOn: false };
      draft.picking = undefined;
    } else if (holds(draft)) {
      clear(draft);
      fillFields(list.id);
    } else if (draft.open) {
      draft.open = false;
      closed = true;
    } else return;
    ev.preventDefault();
    ev.stopPropagation();
    host.requestUpdate();
    focusLater(list.id, undefined, false, closed);
  };

  /**
   * Closes a row focus has left, unless a pointer is still pressing in it. A draft is drawn open
   * whatever this says, so leaving one keeps it in view.
   *
   * @param row - The row
   * @param draft - Its draft
   */
  const leave = (row: HTMLElement, draft: Draft) => {
    if (pressing || !draft.open) return;
    if (row.contains((row.getRootNode() as ShadowRoot).activeElement)) return;
    draft.open = false;
    host.requestUpdate();
  };

  /** Sets a draft's date, its time kept, and returns focus to the title. */
  const setDate = (list: ListModel, draft: Draft, date: string) => {
    draft.due = { ...draft.due, on: true, date };
    draft.picking = undefined;
    host.requestUpdate();
    focusLater(list.id);
  };

  /** The date chips while no date is set: the four days, then Pick a Date…, or its field. */
  const dateChoices = (list: ListModel, draft: Draft): TemplateResult => {
    const s = session.strings();
    const language = host.language();
    const days = presets(new Date(), host.firstDayOfWeek(), weekendDays(language));
    const chip = (word: string, day: Date) =>
      html`<button
        type="button"
        class="todo-chip"
        aria-label=${session.inDirection(`${word}, ${dayName(day, language)}`)}
        @click=${() => setDate(list, draft, dateValue(day))}
      >
        ${word}
      </button>`;
    return html`${chip(relativeDay(language, 0), days.today)}${chip(relativeDay(language, 1), days.tomorrow)}${chip(s.thisWeekend, days.weekend)}${chip(s.nextWeek, days.nextWeek)}${
      draft.picking === 'date'
        ? html`<input
            type="date"
            class="todo-chip todo-add-date"
            aria-label=${session.ha('ui.components.todo.item.due', 'Due date')}
            @change=${(ev: Event) => {
              const value = (ev.target as HTMLInputElement).value;
              if (/^\d{4}-\d{2}-\d{2}$/.test(value)) setDate(list, draft, value);
            }}
            @blur=${(ev: FocusEvent) => {
              if ((ev.target as HTMLInputElement).value) return;
              draft.picking = undefined;
              host.requestUpdate();
            }}
          />`
        : html`<button
            type="button"
            class="todo-chip"
            @click=${() => {
              draft.picking = 'date';
              host.requestUpdate();
              focusLater(list.id, '.todo-add-date', true);
            }}
          >
            ${svg(ICON_DATE)}<span>${s.pickDate}</span>
          </button>`
    }`;
  };

  /** The set date as one chip with its ×, then the time where the list keeps one. */
  const dateSet = (list: ListModel, draft: Draft): TemplateResult => {
    const s = session.strings();
    const dueLabel = session.ha('ui.components.todo.item.due', 'Due date');
    const clearLabel = session.ha('ui.common.clear', 'Clear');
    const shown = words(shownDue(draft, list));
    const dated = words(
      (() => {
        const [y, m, d] = draft.due.date.split('-').map(Number);
        return { kind: 'date', y, m, d } as Due;
      })(),
    );
    const required = needsTime(list);
    const timed = list.keeps.time && (draft.due.timeOn || required);
    const timeField = html`<input
      type="time"
      class=${draft.touched && !draft.due.time ? 'todo-chip todo-add-time todo-error' : 'todo-chip todo-add-time'}
      aria-label=${s.time}
      aria-required=${required ? 'true' : nothing}
      aria-invalid=${draft.touched && !draft.due.time ? 'true' : nothing}
      .value=${draft.due.time}
      @change=${(ev: Event) => {
        draft.due = { ...draft.due, timeOn: true, time: (ev.target as HTMLInputElement).value };
        draft.picking = undefined;
        draft.touched = false;
        host.requestUpdate();
      }}
    />`;
    return html`<span
        class=${dated.state.overdue ? 'todo-chip todo-chip-set todo-overdue' : 'todo-chip todo-chip-set'}
        role="group"
        aria-label=${session.inDirection(`${dueLabel}, ${shown.text}`)}
        >${svg(ICON_DATE)}<span>${dated.text}</span
        ><button
          type="button"
          class="todo-chip-clear"
          aria-label=${clearLabel}
          @click=${() => {
            draft.due = empty();
            draft.picking = undefined;
            draft.touched = false;
            host.requestUpdate();
            focusLater(list.id);
          }}
        >
          ${svg(ICON_CLEAR)}
        </button></span
      >${
        timed
          ? required
            ? timeField
            : html`<span class="todo-chip todo-chip-set" role="group" aria-label=${s.time}
                >${timeField}<button
                  type="button"
                  class="todo-chip-clear"
                  aria-label=${clearLabel}
                  @click=${() => {
                    draft.due = { ...draft.due, timeOn: false, time: '' };
                    draft.picking = undefined;
                    host.requestUpdate();
                    focusLater(list.id);
                  }}
                >
                  ${svg(ICON_CLEAR)}
                </button></span
              >`
          : list.keeps.time
            ? html`<button
                type="button"
                class="todo-chip"
                @click=${() => {
                  draft.due = { ...draft.due, timeOn: true };
                  draft.picking = 'time';
                  host.requestUpdate();
                  focusLater(list.id, '.todo-add-time', true);
                }}
              >
                ${svg(ICON_CLOCK)}<span>${s.addTime}</span>
              </button>`
            : nothing
      }${
        required && !draft.due.time
          ? html`<span class=${draft.touched ? 'todo-add-required todo-error' : 'todo-add-required'}
              >${session.ha('ui.common.error_required', 'Required')}</span
            >`
          : nothing
      }`;
  };

  /** A pending send's line: its due where it has one, then how it stands. */
  const pendingMeta = (list: ListModel, entry: Pending) => {
    const s = session.strings();
    const due = dueFrom(entry.due, list);
    const said = due && due.kind !== 'none' ? words(due) : undefined;
    const status =
      entry.failed !== undefined
        ? fill(s.saveFailed, { reason: entry.failed })
        : entry.uncertainAt !== undefined
          ? s.notConfirmed
          : s.adding;
    return {
      text: said ? session.inDirection(`${said.text} · ${status}`) : status,
      overdue: !!said?.state.overdue,
    };
  };

  // An empty field reads left to right under `dir="auto"`, its placeholder included, so each of
  // the row's fields takes the card's direction until it holds text, then the text's own.
  const render = (list: ListModel): TemplateResult => {
    const s = session.strings();
    const draft = draftOfList(list.id);
    const open = draft.open || holds(draft);
    const describe = `todo-add-${encodeId(list.id)}`;
    const placeholder = session.ha('ui.panel.lovelace.cards.todo-list.add_item', 'Add item');
    const more = s.moreOptions;
    return html`<div
        class=${open ? 'todo-add-row open' : 'todo-add-row'}
        data-list=${list.id}
        @keydown=${(ev: KeyboardEvent) => escape(list, ev)}
        @focusin=${() => {
          if (draft.open || quietFocus || host.inert()) return;
          draft.open = true;
          host.requestUpdate();
        }}
        @pointerdown=${(ev: PointerEvent) => {
          const row = ev.currentTarget as HTMLElement;
          pressing = true;
          const done = () => {
            document.removeEventListener('pointerup', done, true);
            document.removeEventListener('pointercancel', done, true);
            // After the click, which comes after the pointer is let go.
            setTimeout(() => {
              pressing = false;
              leave(row, draft);
            }, 0);
          };
          document.addEventListener('pointerup', done, true);
          document.addEventListener('pointercancel', done, true);
        }}
        @focusout=${(ev: FocusEvent) => {
          const row = ev.currentTarget as HTMLElement;
          const next = ev.relatedTarget as Node | null;
          if (next && row.contains(next)) return;
          // A part the row redraws away takes focus with it; the title gets it back meanwhile.
          void Promise.resolve().then(() => leave(row, draft));
        }}
      >
        <div class="todo-add-line">
          <span class="todo-check"
            ><span
              class="todo-ring dotted"
              aria-hidden="true"
              style="--calendar-card-todo-ring:${list.color}"
            ></span
          ></span>
          <input
            type="text"
            class="todo-add-field"
            enterkeyhint="enter"
            dir=${draft.title ? 'auto' : nothing}
            .value=${draft.title}
            placeholder=${placeholder}
            aria-label=${placeholder}
            aria-describedby=${describe}
            @input=${(ev: Event) => {
              draft.title = (ev.target as HTMLInputElement).value;
              draft.open = true;
              host.requestUpdate();
            }}
            @keydown=${(ev: KeyboardEvent) => sendOnReturn(list, ev)}
          />
          <span class="todo-visually-hidden" id=${describe}
            >${session.inDirection(`${placeholder}, ${list.name}`)}</span
          >
        </div>
        ${
          open
            ? html`<div class="todo-add-more">
                ${
                  list.keeps.notes
                    ? html`<textarea
                        class="todo-add-notes"
                        rows="1"
                        dir=${draft.notes ? 'auto' : nothing}
                        enterkeyhint="enter"
                        .value=${draft.notes}
                        placeholder=${s.notes}
                        aria-label=${s.notes}
                        @input=${(ev: Event) => {
                          const had = !!draft.notes;
                          draft.notes = (ev.target as HTMLTextAreaElement).value;
                          if (had !== !!draft.notes) host.requestUpdate();
                        }}
                        @keydown=${(ev: KeyboardEvent) => sendOnReturn(list, ev)}
                      ></textarea>`
                    : nothing
                }
                <div class="todo-add-chips">
                  ${list.keeps.date ? (draft.due.on ? dateSet(list, draft) : dateChoices(list, draft)) : nothing}
                  <span class="todo-add-end"
                    ><button
                      type="button"
                      class="todo-button todo-add-send"
                      ?disabled=${!draft.title.trim()}
                      @click=${() => send(list)}
                    >
                      ${session.ha('ui.common.add', 'Add')}</button
                    ><button
                      type="button"
                      class="todo-icon-button todo-add-info"
                      aria-label=${more}
                      title=${more}
                      @click=${(ev: Event) => {
                        const due = dueFrom(draft.due, list);
                        parts.openAdd(
                          {
                            listId: list.id,
                            // A day picked on a list that needs a time goes with it; the form
                            // asks for the time.
                            due: due ?? shownDue(draft, list),
                            title: draft.title,
                            notes: draft.notes,
                            seeded: draft.due.on,
                          },
                          ev.currentTarget as Element,
                          () => {
                            clear(draft);
                            fillFields(list.id);
                            host.requestUpdate();
                          },
                        );
                      }}
                    >
                      ${svg(ICON_INFO)}
                    </button></span
                  >
                </div>
              </div>`
            : nothing
        }
      </div>
      <div class="todo-pending">
        ${(pending.get(list.id) ?? []).map((entry) => {
          const meta = pendingMeta(list, entry);
          const ring = html`<span class="todo-check"
            ><span class="todo-ring pending" style="--calendar-card-todo-ring:${list.color}"></span
          ></span>`;
          return entry.failed !== undefined
            ? html`<button
                type="button"
                class="todo-row todo-pending-row todo-failed"
                @click=${() => {
                  pending.set(
                    list.id,
                    (pending.get(list.id) ?? []).filter((each) => each !== entry),
                  );
                  if (!holds(draft)) {
                    draft.title = entry.title;
                    draft.notes = entry.notes;
                    draft.due = entry.due;
                    draft.open = true;
                    fillFields(list.id);
                  }
                  host.requestUpdate();
                  focusLater(list.id);
                }}
              >
                ${ring}
                <span class="todo-text">
                  <span class="todo-title" dir="auto">${entry.title}</span>
                  <span class="todo-line-status">${meta.text}</span>
                </span>
              </button>`
            : html`<div
                class=${meta.overdue ? 'todo-row todo-pending-row todo-overdue' : 'todo-row todo-pending-row'}
              >
                ${ring}
                <span class="todo-text">
                  <span class="todo-title" dir="auto">${entry.title}</span>
                  <span class="todo-meta">${meta.text}</span>
                </span>
              </div>`;
        })}
      </div>`;
  };

  return {
    render,
    prune(changes: number) {
      for (const [listId, rows] of pending) {
        const left = rows.filter(
          (row) => row.uncertainAt === undefined || row.uncertainAt >= changes,
        );
        if (left.length !== rows.length) pending.set(listId, left);
      }
    },
  };
}
