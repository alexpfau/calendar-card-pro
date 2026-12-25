/**
 * A block's peek (backlog items 559, 602): the Day Panel fed every to-do a block held as it opened,
 * each read as it is now. A sidebar block's "+N more" opens one, a list's or a Today-mode
 * section's, and the calendar's overdue entry opens Overdue's. Its rows are a list's page's, two
 * lines each, a section's naming their list under the title as the sidebar's rows do; a row checks
 * off in place and leaves once Home Assistant's list shows it done, a refused one staying where it
 * is, saying so (`leftPeek`, backlog item 611), and one completed or deleted elsewhere leaves it;
 * nothing new comes in. A row opens its details above the peek, as a to-do does from a day's Day
 * Panel. The Day Panel announces each check-off's outcome, since the card behind it is inert.
 * The peek shows "All done" once nothing is left. Its name, where the To-dos view is reachable,
 * opens the block there. A row that leaves with focus hands it down the Day Panel's chain (spec
 * §13.3): the next row's details, the previous row's, Close; under its details, once they have
 * closed.
 *
 * What a peek's opener does around it, holding the sidebar or keeping its entry drawn, is the
 * opener's own (`PeekSpec`).
 */

import type { TemplateResult } from 'lit';

import { deepActive, handOnRing, inClosedDialog, ringIn } from './checkoff';
import type { TodoPeek } from './kit';
import type { ListModel, Model, RowModel } from './model';
import { assigneesShown, drawsPeople, whoseRow } from './people';
import { itemSession } from './popover';
import { rowTemplate, whenEnded } from './row';
import { findRow } from './row-drag';
import type { Session } from './session';
import { profileTotals, todayBlocks } from './sidebar-model';
import { countText, dueDay, dueText, laidOut, relativeDay, timeText, weekdayDay } from './text';
import type { TodoPopoverSession } from '../interaction/popover-model';

/**
 * Whether a row has left a block's peek, and under the peek its sidebar slot (backlog items 609
 * and 611): deleted, or completed with no check-off of its own still live. That is a check-off
 * made here once Home Assistant's list shows it done, or one completed elsewhere at once. A
 * check-off held, on its way, refused or uncertain keeps its row, so the peek and the sidebar let
 * a row go together, and one that is refused never leaves either.
 *
 * @param row - The row as it is now
 * @returns Whether it has gone
 */
export function leftPeek(row: RowModel | undefined): boolean {
  return !row || (row.done && !row.intent);
}

/** Where a Today-mode section's heading and its "+N more" open: Coming Up to Scheduled. */
export const sectionRoute = (key: string): string => (key === 'coming' ? 'scheduled' : 'today');

/** The words a block is named and counted with, in a session's language and ink. */
export interface PeekWords {
  /** A Today-mode section's word: Overdue, Today, and Coming Up, or Tomorrow. */
  sectionWord(key: string, tomorrow: boolean): string;
  /**
   * A header's counts: the overdue count in its ink, then the total, with a "+" where it leaves out
   * a list still loading or one that failed; none for a zero.
   */
  countsOf(overdue: number, count: number, partial?: boolean): unknown;
  /**
   * The line under a Today-mode row's title: its list, unless its source names it on that line
   * (`named` false), and what its heading does not say.
   */
  todayMeta(
    model: Model,
    row: RowModel,
    key: string,
    tomorrow: boolean,
    named?: boolean,
  ): TemplateResult | string;
}

/**
 * The words of a session's blocks.
 *
 * @param session - The session
 * @returns The words
 */
export function peekWords(session: Session): PeekWords {
  const { host, kit } = session;
  const { html, nothing } = kit.lit;
  const strings = () => session.strings();

  /**
   * A Today-mode section's word: Overdue, Today, and Coming Up, or Tomorrow when every to-do in
   * it is due tomorrow.
   *
   * @param key - The section
   * @param tomorrow - Whether every to-do in Coming Up is due tomorrow
   * @returns The word
   */
  const sectionWord = (key: string, tomorrow: boolean) => {
    const s = strings();
    const language = host.language();
    return key === 'overdue'
      ? s.overdue
      : key === 'today'
        ? relativeDay(language, 0)
        : tomorrow
          ? relativeDay(language, 1)
          : s.comingUp;
  };

  /**
   * A header's counts, plain text at its inline end beside its +, opening nothing of their own:
   * the overdue count in the overdue ink, then the total, a dot between them so the two never read
   * as one number, "⊙ 1 · 16" (backlog item 627); none for a zero. Hidden from assistive
   * technology wherever they are drawn, so the glyph and two numbers are never read run together:
   * a route's label says them, and a header that is no route says them in words of its own.
   *
   * @param overdue - Its overdue to-dos
   * @param count - Its open to-dos
   * @param partial - Whether it leaves out a list still loading or one that failed
   * @returns The counts
   */
  const countsOf = (overdue: number, count: number, partial = false) =>
    overdue || count || partial
      ? html`<span class="todo-counts" aria-hidden="true"
          >${overdue ? html`<span class="todo-badge">⊙ ${overdue}</span>` : nothing}${
            overdue && count
              ? html`<span class="todo-count-sep" aria-hidden="true">·</span>`
              : nothing
          }${count || partial ? html`<span class="todo-count">${partial ? `${count}+` : count}</span>` : nothing}</span
        >`
      : nothing;

  /**
   * The line under a Today-mode row's title (spec §6.5): the list, and what its heading does not
   * already say.
   *
   * @param model - The model
   * @param row - The row
   * @param key - Its section
   * @param tomorrow - Whether Coming Up reads Tomorrow
   * @param named - Whether it names the list, which a source after the due does otherwise
   * @returns The line
   */
  const todayMeta = (model: Model, row: RowModel, key: string, tomorrow: boolean, named = true) => {
    const name = model.lists.find((list) => list.id === row.listId)?.name ?? '';
    const due = row.item.due;
    const clock = session.clock();
    const time = due.kind === 'datetime' ? timeText(due.at, clock) : '';
    let word: TemplateResult | string = '';
    if (key === 'overdue') {
      // Every to-do here is from an earlier day (todayBlocks), so its day says when, its month
      // with it where that is not this month's.
      const day = dueDay(due);
      word = html`<bdi class="todo-overdue-word"
        >${day ? weekdayDay(day, clock.language, clock.now) : ''}</bdi
      >`;
    } else if (key === 'today' || tomorrow) {
      word = time
        ? html`<bdi
            >${laidOut(key === 'today' ? dueText(due, row.due, clock, strings()) : time)}</bdi
          >`
        : '';
    } else {
      word = html`<bdi>${laidOut(dueText(due, row.due, clock, strings()))}</bdi>`;
    }
    if (!named) return word;
    return word
      ? html`<bdi dir="auto">${name}</bdi> · ${word}`
      : html`<bdi dir="auto">${name}</bdi>`;
  };

  return { sectionWord, countsOf, todayMeta };
}

/** What a peek's opener gives it. */
export interface PeekSpec {
  /** The block: `list:<id>`, or a Today-mode section's key (`overdue`, `today`, `coming`). */
  readonly key: string;
  /** The rows the block held as the peek opened, by key, in its order. */
  readonly keys: readonly string[];
  /** The list, for a list's block. */
  readonly list?: ListModel;
  /** The profile, for a profile's block (backlog item 821): its id, its name and its lists. */
  readonly profile?: {
    readonly id: string;
    readonly name: string;
    readonly lists: readonly string[];
  };
  /**
   * The source a row names, where rows of several lists share the block's queue
   * (`profile-groups.ts` › `sourceOf`): after its title under a profile's header, after its due in
   * a Today section; absent where its list's name is said under its title.
   */
  source?(row: RowModel): unknown;
  /** Whether that source leads with the owner's avatar, where profiles meet. */
  readonly ownerInSource?: boolean;
  /** Whether Coming Up reads Tomorrow. */
  readonly tomorrow?: boolean;
  /**
   * A press on a row's checkbox: its deferred check-off (spec §13.1).
   *
   * @param ev - The click
   * @param row - The row
   */
  press(ev: MouseEvent, row: RowModel): void;
  /** Whether a press on a row may have missed it, its row moving under it; never by default. */
  moving?(opener: Element, ev: MouseEvent): boolean;
  /**
   * Opens a row's details above the peek.
   *
   * @param inner - Their session
   * @param opener - The row's details button
   */
  openDetails(inner: TodoPopoverSession, opener: Element): void;
  /**
   * Opens the To-dos view on a destination, where it is reachable; absent where it is not. A
   * Today-mode section's peek names its section, as its heading in the sidebar does, so the view
   * opens on the part of the destination it came from.
   */
  route?(destination: string, anchor?: string): void;
  /** Called once the peek has closed, however it closed. */
  closed(): void;
}

/**
 * A block's peek, as the card's Day Panel draws it (`TodoPeek`).
 *
 * @param session - The session
 * @param spec - What its opener gives it
 * @returns The peek
 */
export function createPeek(session: Session, spec: PeekSpec): TodoPeek {
  const { host, kit } = session;
  const { html, nothing, repeat } = kit.lit;
  const strings = () => session.strings();
  const { sectionWord, countsOf, todayMeta } = peekWords(session);
  const { key, keys, list, profile, tomorrow = false } = spec;
  /** The list each of its rows was last seen on, so a row whose list leaves the model is known. */
  const listOf = new Map<string, string>();
  let stopModality: (() => void) | undefined;
  /** The row focus was last on in the peek, in the order drawn then, and the panel's root. */
  let focused: { key: string; order: string[]; root: ShadowRoot; ring?: HTMLElement } | undefined;
  /**
   * The details open from its rows, until their session ends, once they have closed: focus can
   * leave them for the page while they are still open, as a confirm group gives way to a spinner
   * or the panel goes inert on its way out, and the peek under them takes none.
   */
  let details = 0;
  const noteFocus = (ev: FocusEvent) => {
    const peek = ev.currentTarget as HTMLElement;
    const row = (ev.target as HTMLElement).closest<HTMLElement>('[data-key]');
    const root = peek.getRootNode();
    if (!row || !(root instanceof ShadowRoot)) return;
    focused = {
      key: row.dataset.key!,
      order: [...peek.querySelectorAll<HTMLElement>('.todo-rows > [data-key]')].map(
        (each) => each.dataset.key!,
      ),
      root,
      ring: ringIn(ev.target as HTMLElement),
    };
  };
  // Run once the rows are drawn: where the row focus was on has gone and taken focus with it, or
  // its details closed with their opener gone, the next row's details, the previous one's, Close;
  // never while details are open over the peek, and again on the next draw where focus could not
  // move.
  const handOn = () => {
    const was = focused;
    if (!was || details > 0) return;
    const { root } = was;
    const drawn = (key: string | undefined) =>
      key
        ? root.querySelector<HTMLElement>(`.todo-peek [data-key="${CSS.escape(key)}"] .todo-body`)
        : null;
    const own = drawn(was.key);
    if (own) return handOnRing(was, own.closest('[data-key]'), root.host);
    const active = deepActive();
    if (
      active &&
      active.isConnected &&
      active !== document.body &&
      active !== root.host &&
      !inClosedDialog(active)
    ) {
      focused = undefined;
      return;
    }
    const at = was.order.indexOf(was.key);
    const target =
      drawn(was.order.slice(at + 1).find((each) => drawn(each))) ??
      drawn([...was.order.slice(0, at)].reverse().find((each) => drawn(each))) ??
      root.querySelector<HTMLElement>('.day-panel-close');
    target?.focus({ preventScroll: true });
    // Done where focus moved, unless it moved to a row, which noted itself as it took it.
    if (target && deepActive() === target && focused === was) focused = undefined;
  };
  // The lists the filter shows, which the peek's rows and counts follow (backlog item 670).
  const live = () => (list ? session.shown().lists.find((each) => each.id === list.id) : undefined);
  const currentRows = (model: Model) => keys.map((each) => findRow(model, each));
  const route = spec.route;
  return {
    title: () =>
      live()?.name ?? (list ? list.name : profile ? profile.name : sectionWord(key, tomorrow)),
    // As its header names it, in the heading ink the to-do stylesheet mixes on the panel's title
    // from `ring`: a list's from its color, Today's from the primary, Overdue's from the warning
    // color, which a theme's overdue color overrides; Coming Up in the panel's own.
    titleColor: () =>
      list || key === 'today'
        ? 'var(--todo-heading-ink)'
        : key === 'overdue'
          ? 'var(--calendar-card-todo-overdue, var(--todo-heading-ink))'
          : undefined,
    ring: () =>
      list
        ? (live()?.color ?? list.color)
        : key === 'overdue'
          ? 'var(--warning-color, #ffa600)'
          : undefined,
    head: () => {
      const s = strings();
      const language = host.language();
      const now = session.shown();
      const at = live();
      const totals = profile
        ? profileTotals(now.lists.filter((each) => profile.lists.includes(each.id)))
        : undefined;
      const overdue = at ? at.overdueCount : (totals?.overdue ?? 0);
      const count = totals
        ? totals.count
        : at
          ? at.available
            ? at.openCount
            : 0
          : key === 'overdue'
            ? currentRows(now).filter((row) => !leftPeek(row)).length
            : (todayBlocks(now.lists, now.now).find((each) => each.key === key)?.count ?? 0);
      const said = [
        countText(s.todoCount, language, count),
        overdue ? countText(s.overdueCount, language, overdue) : '',
      ].filter(Boolean);
      return html`${countsOf(overdue, count, totals?.partial)}<span class="todo-visually-hidden"
          >${session.inDirection(said.join(', '))}</span
        >`;
    },
    rows: () => {
      // A calendar can open Overdue even when none of its days draw a to-do checkbox.
      stopModality ??= session.trackModality();
      const now = session.shown();
      // A row completed here leaves once Home Assistant's list shows it done; one completed
      // elsewhere leaves at once, and a deleted one is gone (`leftPeek`). One whose list the filter
      // hides leaves too (backlog item 670).
      const found = currentRows(now);
      for (const row of found) if (row) listOf.set(row.key, row.listId);
      const rows = found.filter((row): row is RowModel => !leftPeek(row));
      // Every row it still held hidden, by the filter or by the viewer's conditions, which take its
      // list out of the model too (backlog item 671): the peek closes rather than say "All done",
      // and its opener lets go of what it held for it.
      if (!rows.length) {
        const all = session.model();
        const gone = host.goneLists?.();
        const hidden = (each: string) => {
          const seen = listOf.get(each);
          return seen !== undefined && gone?.has(seen) === true;
        };
        if (keys.some((each) => hidden(each) || !leftPeek(findRow(all, each))))
          queueMicrotask(() => host.closePeek());
      }
      const clock = session.clock();
      queueMicrotask(handOn);
      const meta = (row: RowModel) =>
        list || profile
          ? row.item.due.kind === 'none'
            ? ''
            : html`<bdi class=${row.due.overdue && !row.done ? 'todo-overdue-word' : nothing}
                >${laidOut(dueText(row.item.due, row.due, clock, strings()))}</bdi
              >`
          : todayMeta(now, row, key, tomorrow, !spec.source);
      return html`<div class="todo-surface todo-peek" @focusin=${noteFocus}>
        <span hidden id="todo-peek-edit"
          >${session.ha('ui.components.todo.item.edit', 'Edit item')}</span
        >
        <div class="todo-rows">
          ${repeat(
            rows,
            (row) => row.key,
            (row) => {
              const owner = now.lists.find((each) => each.id === row.listId)!;
              // Who it is for (backlog item 817), as the sidebar draws them.
              const people = drawsPeople(now);
              // Under a list's or a profile's header, or naming its owner's avatar in its source, a
              // row shows only its assignees as faces.
              const who = people
                ? list || profile || spec.ownerInSource
                  ? assigneesShown(session, owner, row)
                  : whoseRow(session, now, owner, row)
                : [];
              return rowTemplate(session, owner, row, meta(row), {
                label: list || profile || spec.source ? undefined : session.label(owner),
                source: spec.source?.(row),
                // A Today-mode section's rows name it under the title, as the sidebar's do.
                sourceInMeta: !list && !profile,
                labelInMeta: true,
                people: who.length ? { tokens: who, at: 'end' } : undefined,
                press: (ev) => spec.press(ev, row),
                open: (opener, ev) => {
                  if (spec.moving?.(opener, ev) || host.inert()) return;
                  details += 1;
                  spec.openDetails(
                    whenEnded(
                      itemSession(session, row.listId, row.key, () => host.requestUpdate()),
                      () => {
                        details -= 1;
                        // Closing draws nothing here: its row gone meanwhile, focus moves on now.
                        queueMicrotask(handOn);
                      },
                    ),
                    opener,
                  );
                },
                prefix: 'todo-peek',
              });
            },
          )}
        </div>
        ${rows.length ? nothing : html`<p class="todo-empty">${strings().allDone}</p>`}
      </div>`;
    },
    ...(route && {
      route: () =>
        list
          ? route(`list:${list.id}`)
          : profile
            ? route(`profile:${profile.id}`)
            : route(sectionRoute(key), key),
    }),
    closed: () => {
      stopModality?.();
      spec.closed();
    },
  };
}
