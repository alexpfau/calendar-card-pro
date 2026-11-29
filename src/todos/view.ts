/**
 * The To-dos view (spec §7): Reminders for a card, the card's whole body. Where the card is at
 * least 720 px wide and its body at least 360 px tall, a rail of Today, Scheduled, All and
 * Completed above My Lists, and a pane; elsewhere, or with the rail folded, one pane whose title
 * opens the same choices as a menu. All is a board of list cards; a list has its add row, its open
 * items and its Completed fold.
 *
 * It opens on All the first time on a device, then where a viewer last chose (spec §7.8), and never
 * changes destination by itself. A row checked here keeps its place, dimmed, until its write has
 * settled and the pane has been idle for 5 s (spec §7.7).
 */

import type { TemplateResult } from 'lit';

import { type PressResult, deepActive, modality } from './checkoff';
import {
  ICON_ALL,
  ICON_CHEVRON,
  ICON_COMPLETED,
  ICON_DETAILS,
  ICON_MENU,
  ICON_PLUS,
  ICON_SCHEDULED,
  ICON_TODAY,
} from './icons';
import type { TodoSurfaceHandle } from './kit';
import {
  type Destination,
  type ListModel,
  type Model,
  type RowModel,
  boardRows,
  completedRows,
  defaultList,
  offersDates,
  openRows,
  railCounts,
  scheduledRows,
  settled,
  todayRows,
} from './model';
import type { AddOperation } from './ops';
import { type AddSeed, addSession, checkoffText, itemSession, reasonText } from './popover';
import type { Session } from './session';
import {
  countText,
  dueText,
  fill,
  monthDay,
  relativeDay,
  scheduledGroup,
  scheduledHeading,
  timeText,
} from './text';
import { WRITES_FROM, atLeast, parseVersion } from './version';
import { type ClearProgress, clearCompleted } from './writes';
import type { TodoPopoverSession } from '../interaction/popover-model';
import type { MenuParts } from '../rendering/menu';

/** The width from which the rail can show (spec §7.2). */
export const RAIL_MIN_WIDTH = 720;
/** The body height from which two panes show; below it, one scroller (spec §7.9). */
export const RAIL_MIN_HEIGHT = 360;
/** How long the pane stays idle before a settled checked row folds (spec §7.7). */
export const FOLD_IDLE_MS = 5_000;
/** How recently a row must have moved for a press on it to be ignored (R3-02). */
export const MOVED_GUARD_MS = 500;
/** How many rows a destination or group mounts at a time (spec §7.6). */
export const PAGE_ROWS = 30;

/** The title menu's parts for the card's menu controller. */
const MENU_PARTS: MenuParts = {
  kind: 'todos',
  surface: 'layout-menu-surface',
  page: 'layout-menu-page',
};

/** A send from a list's add row, drawn under its field until it lands (spec §3.5). */
interface Pending {
  readonly title: string;
  /** Set once it was refused: its row says why and stays until pressed. */
  failed?: string;
  /** Set once its outcome was left uncertain: the row goes once the list next changes. */
  uncertainAt?: number;
}

/** The To-dos view's handle, with what `◧` and the toolbar's + reach. */
export interface ViewSurface extends TodoSurfaceHandle {
  /** Where the pane is. */
  destination(): Destination;
  /** Whether the rail can show: wide enough, and a body tall enough where measured. */
  railFits(): boolean;
  railOpen(): boolean;
  toggleRail(): void;
  /** The toolbar's + while the view shows: the add form seeded by the destination. */
  add(anchor?: Element): void;
  /** Whether a list can take a new to-do. */
  canAdd(): boolean;
}

/**
 * Makes the To-dos view for a host.
 *
 * @param session - The host's session
 * @returns The view
 */
export function createView(session: Session): ViewSurface {
  const { host, kit } = session;
  const { html, nothing, repeat } = kit.lit;
  const stored = session.stored();
  const known = (value: unknown): value is Destination =>
    value === 'today' ||
    value === 'scheduled' ||
    value === 'all' ||
    value === 'completed' ||
    (typeof value === 'string' && value.startsWith('list:'));
  // The first time on a device, and in the editor's preview, All (spec §7.8, R2-4).
  let destination: Destination =
    !host.inert() && known(stored.destination) ? stored.destination : 'all';
  let railOpen = host.inert() ? true : (stored.railOpen ?? true);
  let bodyHeight: number | null = null;
  let observer: ResizeObserver | undefined;
  let observed: Element | undefined;
  let idle: ReturnType<typeof setTimeout> | undefined;
  let popoverOpen = false;
  /** The rail's one Tab stop where the arrows left it; the selected choice until they move it. */
  let railStop: Destination | undefined;
  let confirming: { listId: string; uids: string[] } | undefined;
  let focusMemo: { key: string; group: string; order: string[] } | undefined;
  /** Whether focus was in the rail, which hands it to the title menu when the rail goes. */
  let railFocused = false;
  /** Whether a handoff asked for the pane's title to take focus once drawn (spec §8.7). */
  let focusTitle = false;
  let restoreScroll = true;
  let changes = 0;
  const kept = new Map<string, 'open' | 'done'>();
  const unfolded = new Set<string>();
  const pages = new Map<string, number>();
  const drafts = new Map<string, string>();
  const pending = new Map<string, Pending[]>();
  const clears = new Map<string, ClearProgress>();
  const positions = new Map<string, string>();
  const movedAt = new Map<string, number>();
  const scroll = new Map<string, number>();
  const stopModality = session.trackModality();
  const watch = () => {
    changes += 1;
    // A pending row left uncertain goes once the list next changes (spec §3.5).
    for (const [listId, rows] of pending) {
      const left = rows.filter(
        (row) => row.uncertainAt === undefined || row.uncertainAt >= changes,
      );
      if (left.length !== rows.length) pending.set(listId, left);
    }
  };
  session.watchers.add(watch);

  const strings = () => session.strings();
  const root = () => host.root()?.querySelector<HTMLElement>('.todo-view-surface') ?? null;

  const railFits = () =>
    (host.width() ?? 0) >= RAIL_MIN_WIDTH && (bodyHeight === null || bodyHeight >= RAIL_MIN_HEIGHT);

  /** Lets go of every settled kept row: leaving a destination, folding the rail, switching body. */
  const releaseSettled = (model: Model) => {
    for (const key of [...kept.keys()]) {
      const row = findRow(model, key);
      if (!row || !inFlight(row)) kept.delete(key);
    }
  };

  /**
   * Chooses a destination: a viewer's choice or a handoff, remembered on the device.
   *
   * @param next - The destination
   * @param announce - Whether to say it in the status region
   */
  const choose = (next: Destination, announce = true) => {
    if (host.inert()) return;
    const model = session.model();
    railStop = undefined;
    if (next !== destination) {
      releaseSettled(model);
      destination = next;
      restoreScroll = true;
      // A new pane is drawn where the viewer looked, not shifted under a press (R3-02).
      positions.clear();
      movedAt.clear();
    }
    host.store({ destination: next });
    if (announce) {
      const count = paneCount(model, next);
      host.announce(
        session.inDirection(
          `${destinationName(model, next)}, ${countText(strings().todoCount, host.language(), count ?? 0)}`,
        ),
      );
    }
    host.requestUpdate();
  };

  /**
   * A handoff into a destination (spec §8.7): chosen and remembered, focus to the pane's title.
   * One naming a Today or Scheduled the card does not offer draws All (`render`).
   *
   * @param next - The destination
   */
  const handoff = (next: Destination) => {
    focusTitle = true;
    choose(next, false);
  };

  const toggleRail = () => {
    if (host.inert()) return;
    railOpen = !railOpen;
    releaseSettled(session.model());
    host.store({ railOpen });
    host.requestUpdate();
  };

  const destinationName = (model: Model, at: Destination): string => {
    const s = strings();
    if (at === 'today') return relativeDay(host.language(), 0);
    if (at === 'scheduled') return s.scheduled;
    if (at === 'all') return s.all;
    if (at === 'completed') return s.completed;
    return model.lists.find((list) => `list:${list.id}` === at)?.name ?? '';
  };

  const paneCount = (model: Model, at: Destination): number | undefined => {
    const counts = railCounts(model);
    if (at === 'today') return counts.today;
    if (at === 'scheduled') return counts.scheduled;
    if (at === 'all') return counts.all;
    if (at === 'completed') return undefined;
    const list = model.lists.find((each) => `list:${each.id}` === at);
    return list?.available ? list.openCount : undefined;
  };

  //---------------------------------------------------------------------------
  // WRITES AND POPOVERS
  //---------------------------------------------------------------------------

  /**
   * A press on a row's checkbox: the deferred check-off of §13.1, keeping the row in place.
   *
   * @param ev - The click
   * @param row - The row
   * @param side - Whether it was drawn among open or completed rows
   */
  const press = (ev: MouseEvent, row: RowModel, side: 'open' | 'done') => {
    const box = ev.currentTarget as HTMLInputElement;
    const intent = row.intent;
    // A row whose place changed a moment ago is not where the finger aimed (R3-02).
    const moved = Date.now() - (movedAt.get(row.key) ?? -Infinity) < MOVED_GUARD_MS;
    if (
      host.inert() ||
      moved ||
      !row.item.uid ||
      intent?.state === 'sending' ||
      intent?.state === 'acknowledged'
    ) {
      ev.preventDefault();
      return;
    }
    const checkoffs = session.consumer.checkoffs;
    const result: PressResult =
      checkoffs?.press({
        listId: row.listId,
        uid: row.item.uid,
        current: row.done ? 'completed' : 'open',
        cardId: host.cardId,
        by: session.consumer,
        checkbox: box,
        gate: session.gate(row.listId),
        settled: (settledIntent) =>
          host.announce(
            session.inDirection(`${row.item.summary}: ${checkoffText(settledIntent, strings())}`),
          ),
      }) ?? 'ignored';
    if (result === 'held') kept.set(row.key, side);
    if (result !== 'held' && result !== 'canceled') box.checked = row.done;
    touch();
    host.requestUpdate();
  };

  /**
   * Opens a row's details popover beside its details button.
   *
   * @param row - The row
   * @param anchor - Its details button
   */
  const openItem = (row: RowModel, anchor: Element) => {
    if (host.inert()) return;
    popoverOpen = true;
    host.openPopover(
      ended(itemSession(session, row.listId, row.key, () => host.requestUpdate())),
      anchor,
    );
  };

  /**
   * A popover session that tells the pane when it ends, so the fold timer waits no longer.
   *
   * @param inner - The session
   * @returns The same session
   */
  const ended = (inner: TodoPopoverSession): TodoPopoverSession => ({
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
    dispose: () => {
      inner.dispose();
      popoverOpen = false;
      touch();
    },
  });

  /**
   * Opens the add form, seeded.
   *
   * @param seed - Its list, due and title
   * @param anchor - What opened it
   * @param added - Told once Home Assistant took the add
   */
  const openAdd = (seed: AddSeed, anchor?: Element, added?: (add: AddOperation) => void) => {
    if (host.inert()) return;
    popoverOpen = true;
    host.openPopover(ended(addSession(session, seed, added)), anchor);
  };

  /**
   * The add form from the pane's Add or the toolbar's +, seeded by the destination (spec §7.10):
   * a list's own with no due, today on Today, tomorrow on Scheduled, the default list otherwise.
   *
   * @param anchor - What opened it
   */
  const addHere = (anchor?: Element) => {
    const model = session.model();
    const list = defaultList(model, destination);
    if (!list) return;
    const now = new Date();
    const day = (offset: number) => ({
      kind: 'date' as const,
      y: new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset).getFullYear(),
      m: new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset).getMonth() + 1,
      d: new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset).getDate(),
    });
    const due =
      destination === 'today'
        ? day(0)
        : destination === 'scheduled'
          ? day(1)
          : ({ kind: 'none' } as const);
    openAdd({ listId: list.id, due, seeded: due.kind !== 'none' }, anchor);
  };

  /**
   * Sends an add row's text (spec §7.6): undated, nothing but the title, the field cleared and
   * kept focused, a pending row under it until the item lands.
   *
   * @param list - The list
   * @param field - Its field
   */
  const quickAdd = (list: ListModel, field: HTMLInputElement) => {
    const title = field.value.trim();
    const ops = session.consumer.ops;
    if (!title || !ops || host.inert()) return;
    // The row first: the coordinator tells of the add before `add` returns, a refusal included.
    const entry: Pending = { title };
    pending.set(list.id, [...(pending.get(list.id) ?? []), entry]);
    ops.add({
      listId: list.id,
      title,
      bits: 1,
      gate: session.gate(list.id),
      onChange: (add) => {
        const left = (pending.get(list.id) ?? []).filter((each) => each !== entry);
        if (add.uid !== undefined || add.outcome === 'confirmed') {
          pending.set(list.id, left);
        } else if (add.outcome === 'rejected' || add.outcome === 'blocked') {
          entry.failed = reasonText(add.reason, strings());
          host.announce(
            session.inDirection(
              `${title}: ${fill(strings().saveFailed, { reason: entry.failed })}`,
            ),
          );
        } else if (add.outcome === 'unknown' || add.outcome === 'unconfirmed') {
          entry.uncertainAt = changes + 1;
          host.announce(session.inDirection(`${title}: ${strings().notConfirmed}`));
        }
        host.requestUpdate();
      },
    });
    drafts.set(list.id, '');
    field.value = '';
    field.focus();
    host.requestUpdate();
  };

  /**
   * Opens the confirmation of Remove Completed Items, freezing the candidates shown (spec §3.7).
   *
   * @param list - The list
   * @param rows - Its completed rows, the whole group
   */
  const askClear = (list: ListModel, rows: readonly RowModel[]) => {
    confirming = {
      listId: list.id,
      uids: rows.flatMap((row) => (row.item.uid && row.item.identity ? [row.item.uid] : [])),
    };
    host.requestUpdate();
    void Promise.resolve().then(() =>
      root()?.querySelector<HTMLElement>('.todo-confirm .todo-confirm-cancel')?.focus(),
    );
  };

  const runClear = (list: ListModel) => {
    const ops = session.consumer.ops;
    const frozen = confirming;
    confirming = undefined;
    if (!ops || !frozen || frozen.listId !== list.id) return;
    void clearCompleted(
      ops,
      () => session.consumer.list(list.id)?.items ?? [],
      list.id,
      frozen.uids,
      session.gate(list.id, 'allow_delete'),
      (progress) => {
        clears.set(list.id, progress);
        host.announce(
          session.inDirection(
            fill(strings().clearProgress, { done: progress.done, total: progress.total }),
          ),
        );
        host.requestUpdate();
      },
    );
  };

  //---------------------------------------------------------------------------
  // THE FOLD TIMER (spec §7.7)
  //---------------------------------------------------------------------------

  /** Something happened in the pane: the fold waits for 5 s of quiet again. */
  function touch(): void {
    clearTimeout(idle);
    if (!kept.size) return;
    idle = setTimeout(fold, FOLD_IDLE_MS);
  }

  /** The pane was quiet: settled kept rows fold, unless their group holds the viewer's work. */
  function fold(): void {
    idle = undefined;
    const model = session.model();
    const active = deepActive();
    const surface = root();
    const busyGroup =
      surface && active && surface.contains(active)
        ? active.closest<HTMLElement>('[data-group]')?.dataset.group
        : undefined;
    const working =
      popoverOpen ||
      (busyGroup !== undefined &&
        (modality.keyboard || active?.matches('input:not([type="checkbox"]), textarea')));
    let waiting = false;
    for (const key of [...kept.keys()]) {
      const row = findRow(model, key);
      if (row && inFlight(row)) {
        waiting = true;
        continue;
      }
      const group = surface
        ?.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`)
        ?.closest<HTMLElement>('[data-group]')?.dataset.group;
      if (working && (popoverOpen || group === busyGroup)) {
        waiting = true;
        continue;
      }
      kept.delete(key);
    }
    if (waiting) idle = setTimeout(fold, FOLD_IDLE_MS);
    host.requestUpdate();
  }

  //---------------------------------------------------------------------------
  // RENDERING
  //---------------------------------------------------------------------------

  const svg = (path: string, cls = 'todo-icon') =>
    html`<svg class=${cls} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d=${path}></path>
    </svg>`;

  const spinner = () =>
    html`<div class="todo-loading" role="status">
      <span class="todo-spinner" aria-hidden="true"></span>
      <span class="todo-visually-hidden">${session.ha('ui.common.loading', 'Loading')}</span>
    </div>`;

  /**
   * One row (spec §6.7, §16): a checkbox drawn as the ring in a 44 px cell, then the details button
   * over the rest; a read-only item is one button over the row, its ring thin.
   *
   * @param model - The model
   * @param row - The row
   * @param meta - The line under its title
   * @param side - Whether it is drawn among open or completed rows
   * @returns The row
   */
  const renderRow = (
    model: Model,
    row: RowModel,
    meta: TemplateResult | string,
    side: 'open' | 'done',
  ): TemplateResult => {
    const s = strings();
    const list = model.lists.find((each) => each.id === row.listId)!;
    const item = row.item;
    const overdue = row.due.overdue && !row.done;
    const intent = row.intent;
    const busy = !!item.uid && !intent && !!session.consumer.ops?.busy(row.listId, item.uid);
    const status = checkoffText(intent, s);
    const id = encodeId(row.key);
    const statusId = status ? `todo-status-${id}` : undefined;
    // Its due and list (spec §16), so two of one title from two lists are told apart; hidden, as
    // the row shows them, and read only as the description the controls point at.
    const due =
      item.due.kind === 'none' ? '' : dueText(item.due, row.due, session.clock(), s.overdue);
    const about = html`<span hidden id=${`todo-about-${id}`}
      >${session.inDirection(due ? `${due}, ${list.name}` : list.name)}</span
    >`;
    const described = statusId ? `todo-about-${id} ${statusId}` : `todo-about-${id}`;
    const name = overdue ? `${item.summary}, ${s.overdue}` : item.summary;
    const classes = [
      'todo-row',
      row.done ? 'todo-completed' : '',
      overdue ? 'todo-overdue' : '',
      busy ? 'todo-busy' : '',
    ]
      .filter(Boolean)
      .join(' ');
    const body = html`<span class="todo-title" dir="auto">${item.summary}</span>
      ${meta ? html`<span class="todo-meta">${meta}</span>` : nothing}
      ${status ? html`<span class="todo-line-status" id=${statusId!}>${status}</span>` : nothing}`;
    if (!row.checkable) {
      const state = item.noStatus ? s.noStatus : row.done ? s.completed : s.open;
      return html`<div class=${`${classes} todo-read-only`} data-key=${row.key}>
        <button
          type="button"
          class="todo-body todo-body-whole"
          aria-label=${`${item.summary}, ${state}, ${s.readOnly}`}
          aria-describedby=${described}
          @click=${(ev: Event) => openItem(row, ev.currentTarget as Element)}
        >
          <span class="todo-check"
            ><span
              class=${row.done ? 'todo-ring thin done' : 'todo-ring thin'}
              style="--calendar-card-todo-ring:${list.color}"
            ></span></span
          ><span class="todo-text">${body}</span>
        </button>
        ${about}
      </div>`;
    }
    return html`<div class=${classes} data-key=${row.key} aria-busy=${busy ? 'true' : nothing}>
      <span class="todo-check"
        ><input
          type="checkbox"
          class="todo-ring"
          style="--calendar-card-todo-ring:${list.color}"
          .checked=${row.done}
          aria-label=${name}
          aria-describedby=${described}
          aria-disabled=${intent?.state === 'sending' || intent?.state === 'acknowledged' ? 'true' : nothing}
          @click=${(ev: MouseEvent) => press(ev, row, side)}
      /></span>
      <button
        type="button"
        class="todo-body"
        aria-label=${name}
        aria-describedby=${`todo-edit ${described}`}
        @click=${(ev: Event) => openItem(row, ev.currentTarget as Element)}
      >
        <span class="todo-text">${body}</span>
      </button>
      ${about}
    </div>`;
  };

  /**
   * Rows of one group, paged by {@link PAGE_ROWS}, keyed by item, each remembered where it was drawn
   * so a row that moved a moment ago is not pressed by mistake.
   *
   * @param model - The model
   * @param rows - The rows, in order
   * @param group - The group's key
   * @param meta - The meta line of a row
   * @param side - Open or completed rows
   * @returns The rows, and the line mounting more
   */
  const renderRows = (
    model: Model,
    rows: readonly RowModel[],
    group: string,
    meta: (row: RowModel) => TemplateResult | string,
    side: 'open' | 'done' = 'open',
  ): TemplateResult => {
    const shown = pages.get(group) ?? PAGE_ROWS;
    const drawn = rows.slice(0, shown);
    const now = Date.now();
    drawn.forEach((row, index) => {
      const place = `${group}\n${index}`;
      const was = positions.get(row.key);
      if (was !== undefined && was !== place) movedAt.set(row.key, now);
      positions.set(row.key, place);
    });
    const rest = rows.length - drawn.length;
    return html`<div class="todo-rows" data-group=${group}>
      ${repeat(
        drawn,
        (row) => row.key,
        (row) => renderRow(model, row, meta(row), side),
      )}
      ${
        rest > 0
          ? html`<button
              type="button"
              class="todo-more"
              @click=${() => {
                pages.set(group, shown + PAGE_ROWS);
                host.requestUpdate();
              }}
            >
              ${session.inDirection(fill(session.t().moreEvents, { count: rest }))}
            </button>`
          : nothing
      }
    </div>`;
  };

  /** The due as a board or a list row says it: "Overdue, Mon 23", "Today", "Fri 17:30". */
  const dueMeta = (row: RowModel) =>
    row.item.due.kind === 'none'
      ? ''
      : html`<bdi class=${row.due.overdue && !row.done ? 'todo-overdue-word' : ''}
          >${dueText(row.item.due, row.due, session.clock(), strings().overdue)}</bdi
        >`;

  /** A list's name and, where it says something, the due: "Chores · Overdue, Mon 23". */
  const listMeta = (model: Model, row: RowModel, due: TemplateResult | string) => {
    const name = model.lists.find((list) => list.id === row.listId)?.name ?? '';
    return due ? html`<bdi dir="auto">${name}</bdi> · ${due}` : html`<bdi dir="auto">${name}</bdi>`;
  };

  /** Today (spec §7.4): overdue first with no heading, a hairline, then today's. */
  const renderToday = (model: Model): TemplateResult => {
    const s = strings();
    if (!offersDates(model)) return html`<p class="todo-empty">${s.noDueDates}</p>`;
    if (!settled(model)) return spinner();
    const { overdue, today } = todayRows(model, kept);
    if (!overdue.length && !today.length) return html`<p class="todo-empty">${s.nothingToday}</p>`;
    const clock = session.clock();
    const todayMeta = (row: RowModel) =>
      listMeta(
        model,
        row,
        row.item.due.kind === 'datetime'
          ? html`<bdi>${timeText(row.item.due.at, clock)}</bdi>`
          : '',
      );
    return html`${renderRows(model, overdue, 'today:overdue', (row) => listMeta(model, row, dueMeta(row)))}
    ${overdue.length && today.length ? html`<hr class="todo-hairline" />` : nothing}
    ${renderRows(model, today, 'today:today', todayMeta)}`;
  };

  /** Scheduled (spec §7.4): a group per day through 13 days ahead, then per month. */
  const renderScheduled = (model: Model): TemplateResult => {
    const s = strings();
    if (!offersDates(model)) return html`<p class="todo-empty">${s.noDueDates}</p>`;
    if (!settled(model)) return spinner();
    const rows = scheduledRows(model, kept);
    if (!rows.length) return html`<p class="todo-empty">${s.nothingScheduled}</p>`;
    const clock = session.clock();
    const groups = new Map<string, RowModel[]>();
    for (const row of rows) {
      const due = row.done ? { ...row.due, overdue: false } : row.due;
      const key = scheduledGroup(row.item.due, due.overdue, model.now);
      groups.set(key, [...(groups.get(key) ?? []), row]);
    }
    return html`${[...groups].map(
      ([key, members]) =>
        html`<section class="todo-group">
          <h3 class="todo-group-heading">${scheduledHeading(key, clock)}</h3>
          ${renderRows(model, members, `scheduled:${key}`, (row) =>
            listMeta(
              model,
              row,
              row.due.overdue && !row.done
                ? dueMeta(row)
                : key.startsWith('month:')
                  ? html`<bdi
                      >${monthDay(row.item.due, host.language())}${row.item.due.kind === 'datetime' ? ` ${timeText(row.item.due.at, clock)}` : ''}</bdi
                    >`
                  : row.item.due.kind === 'datetime'
                    ? html`<bdi>${timeText(row.item.due.at, clock)}</bdi>`
                    : '',
            ),
          )}
        </section>`,
    )}`;
  };

  /** A list's state where it shows no rows of its own (spec §7.11, §15.2). */
  const listState = (list: ListModel): TemplateResult | undefined => {
    const s = strings();
    if (list.status === 'loading') return spinner();
    if (list.status === 'needsVersion') {
      return html`<p class="todo-empty">${fill(s.needsVersion, { version: '2023.12' })}</p>`;
    }
    if (list.status === 'notSetUp') return html`<p class="todo-empty">${s.notSetUp}</p>`;
    if (list.status === 'notFound' || (list.status === 'unavailable' && !list.rows.length)) {
      return html`<p class="todo-empty">${s.unavailable}</p>`;
    }
    if (list.status === 'failed') {
      return html`<p class="todo-empty">${session.t().loadFailed} ${list.name}</p>`;
    }
    return undefined;
  };

  /** A list's tag after its name: Unavailable, Read only, or Add only (R1-10). */
  const listTag = (list: ListModel) => {
    const s = strings();
    if (!list.available) return s.unavailable;
    if (!list.writable) return '';
    if (!list.can.check && list.can.add) return s.addOnly;
    if (!list.can.check && !list.can.add) return s.readOnly;
    return '';
  };

  /** A list's header on the board: its route, its overdue badge and count, and its +. */
  const boardHeader = (list: ListModel): TemplateResult => {
    const s = strings();
    const tag = listTag(list);
    const route = `${list.name}, ${countText(s.todoCount, host.language(), list.openCount)}${list.overdueCount ? `, ${countText(s.overdueCount, host.language(), list.overdueCount)}` : ''}${tag ? `, ${tag}` : ''}`;
    return html`<header class="todo-card-head">
      <h3 class="todo-card-heading">
        <button
          type="button"
          class="todo-route"
          aria-label=${session.inDirection(route)}
          @click=${() => handoff(`list:${list.id}`)}
        >
          <span class="todo-dot" style="--calendar-card-todo-ring:${list.color}"></span>
          <span class="todo-list-name" dir="auto">${list.name}</span>
          ${tag ? html`<span class="todo-tag">· ${tag}</span>` : nothing}
          ${list.overdueCount ? html`<span class="todo-badge">⊙ ${list.overdueCount}</span>` : nothing}
          ${list.available ? html`<span class="todo-count">${list.openCount}</span>` : nothing}
          ${svg(ICON_CHEVRON, 'todo-icon todo-chevron')}
        </button>
      </h3>
      ${
        list.can.add
          ? html`<button
              type="button"
              class="todo-add-to"
              aria-label=${session.inDirection(fill(s.addToList, { list: list.name }))}
              @click=${(ev: Event) =>
                openAdd(
                  { listId: list.id, due: { kind: 'none' }, seeded: false },
                  ev.currentTarget as Element,
                )}
            >
              ${svg(ICON_PLUS)}
            </button>`
          : nothing
      }
    </header>`;
  };

  /** All (spec §7.5): a board of list cards, in configuration order. */
  const renderAll = (model: Model): TemplateResult => {
    const s = strings();
    return html`<div class="todo-board">
      ${repeat(
        model.lists,
        (list) => list.id,
        (list) => {
          const state = listState(list);
          const { rows, more } = boardRows(openRows(list, kept));
          return html`<section
            class="todo-board-card"
            aria-label=${list.name}
            data-group=${`board:${list.id}`}
          >
            ${boardHeader(list)}
            ${
              state ??
              (rows.length
                ? html`${renderRows(model, rows, `board:${list.id}`, dueMeta)}
                  ${
                    more
                      ? html`<button
                          type="button"
                          class="todo-more todo-link"
                          @click=${() => handoff(`list:${list.id}`)}
                        >
                          ${session.inDirection(fill(session.t().moreEvents, { count: more }))}
                          ${svg(ICON_CHEVRON, 'todo-icon todo-chevron')}
                        </button>`
                      : nothing
                  }`
                : html`<p class="todo-empty">${s.allDone}</p>`)
            }
          </section>`;
        },
      )}
    </div>`;
  };

  /** Remove Completed Items, its confirmation and its progress, for one list (spec §3.7). */
  const renderClear = (
    list: ListModel,
    rows: readonly RowModel[],
  ): TemplateResult | typeof nothing => {
    const s = strings();
    const label = session.ha(
      'ui.panel.lovelace.cards.todo-list.clear_items',
      'Remove completed items',
    );
    const progress = clears.get(list.id);
    const progressLine = progress
      ? html`<p class="todo-progress" role="status">
          ${session.inDirection(fill(s.clearProgress, { done: progress.done, total: progress.total }))}
          ${
            progress.failed.length
              ? html`<span class="todo-error"
                  >${progress.failed
                    .map((each) => each.reason)
                    .filter(Boolean)
                    .join(' ')}</span
                >`
              : nothing
          }
          ${progress.unknown ? html`<span class="todo-error">${s.notConfirmed}</span>` : nothing}
        </p>`
      : nothing;
    if (!list.can.delete || !rows.length) return progressLine;
    if (confirming?.listId === list.id) {
      const id = `todo-confirm-${encodeId(list.id)}`;
      return html`<div
        class="todo-confirm"
        role="alertdialog"
        aria-labelledby=${`${id}-title`}
        aria-describedby=${`${id}-text`}
      >
        <b id=${`${id}-title`}
          >${session.ha('ui.panel.lovelace.cards.todo-list.delete_confirm_title', 'Remove completed items?')}
          <bdi dir="auto">${list.name}</bdi></b
        >
        <span id=${`${id}-text`}
          >${session.ha(
            'ui.panel.lovelace.cards.todo-list.delete_confirm_text',
            '{number} items will be permanently removed from the to-do list.',
            { number: confirming.uids.length },
          )}</span
        >
        <span class="todo-confirm-actions">
          <button
            type="button"
            class="todo-button todo-confirm-cancel"
            @click=${() => {
              confirming = undefined;
              host.requestUpdate();
            }}
          >
            ${session.ha('ui.common.cancel', 'Cancel')}
          </button>
          <button type="button" class="todo-button todo-danger" @click=${() => runClear(list)}>
            ${label}
          </button>
        </span>
      </div>`;
    }
    return html`<button
        type="button"
        class="todo-button todo-clear"
        ?disabled=${progress?.running === true}
        @click=${() => askClear(list, rows)}
      >
        ${label}
      </button>
      ${progressLine}`;
  };

  /** A completed row's line: when it was completed, where the provider says (spec §7.6). */
  const completedMeta = (row: RowModel) =>
    row.item.completedAt === undefined
      ? ''
      : html`<bdi
          >${session.ha('ui.components.todo.item.completed_time', 'Completed {datetime}', {
            datetime: `${monthDay({ kind: 'datetime', at: row.item.completedAt }, host.language())}, ${timeText(row.item.completedAt, session.clock())}`,
          })}</bdi
        >`;

  /** Completed (spec §7.4): a group per list, each with its own Remove Completed Items. */
  const renderCompleted = (model: Model): TemplateResult => {
    const s = strings();
    const groups = model.lists
      .map((list) => ({ list, rows: completedRows(list, kept) }))
      .filter(({ rows }) => rows.length);
    if (!groups.length) {
      return model.lists.some((list) => list.status === 'loading')
        ? spinner()
        : html`<p class="todo-empty">${s.noCompleted}</p>`;
    }
    return html`${groups.map(
      ({ list, rows }) =>
        html`<section class="todo-group" data-group=${`completed:${list.id}`}>
          <h3
            class="todo-group-heading todo-list-heading"
            style="--calendar-card-todo-ring:${list.color}"
            dir="auto"
          >
            ${list.name}
          </h3>
          ${renderClear(list, rows)}
          ${renderRows(model, rows, `completed:${list.id}`, completedMeta, 'done')}
        </section>`,
    )}`;
  };

  /** A list's add row (spec §7.6), with its pending rows under it. */
  const renderAddRow = (list: ListModel): TemplateResult => {
    const s = strings();
    const draft = drafts.get(list.id) ?? '';
    const describe = `todo-add-${encodeId(list.id)}`;
    const placeholder = session.ha('ui.panel.lovelace.cards.todo-list.add_item', 'Add item');
    const details = list.keeps.date || list.keeps.notes;
    return html`<div class="todo-add-row">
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
          enterkeyhint="done"
          dir="auto"
          .value=${draft}
          placeholder=${placeholder}
          aria-label=${placeholder}
          aria-describedby=${describe}
          @input=${(ev: Event) => {
            drafts.set(list.id, (ev.target as HTMLInputElement).value);
            host.requestUpdate();
          }}
          @keydown=${(ev: KeyboardEvent) => {
            if (ev.key === 'Enter' && !ev.isComposing) {
              ev.preventDefault();
              quickAdd(list, ev.target as HTMLInputElement);
            } else if (ev.key === 'Escape' && (ev.target as HTMLInputElement).value) {
              ev.preventDefault();
              ev.stopPropagation();
              (ev.target as HTMLInputElement).value = '';
              drafts.set(list.id, '');
              host.requestUpdate();
            }
          }}
        />
        <span class="todo-visually-hidden" id=${describe}
          >${session.inDirection(`${placeholder}, ${list.name}`)}</span
        >
        ${
          details
            ? html`<button
                type="button"
                class="todo-icon-button"
                aria-label=${s.addWithDetails}
                title=${s.addWithDetails}
                @click=${(ev: Event) => {
                  const now = new Date();
                  openAdd(
                    {
                      listId: list.id,
                      due: list.keeps.date
                        ? {
                            kind: 'date',
                            y: now.getFullYear(),
                            m: now.getMonth() + 1,
                            d: now.getDate(),
                          }
                        : { kind: 'none' },
                      title: drafts.get(list.id) ?? '',
                      seeded: true,
                    },
                    ev.currentTarget as Element,
                    () => {
                      drafts.set(list.id, '');
                      host.requestUpdate();
                    },
                  );
                }}
              >
                ${svg(ICON_DETAILS)}
              </button>`
            : nothing
        }
        ${
          draft.trim()
            ? html`<button
                type="button"
                class="todo-button"
                @click=${(ev: Event) => {
                  const field = (ev.currentTarget as HTMLElement)
                    .closest('.todo-add-row')
                    ?.querySelector<HTMLInputElement>('.todo-add-field');
                  if (field) quickAdd(list, field);
                }}
              >
                ${session.ha('ui.common.add', 'Add')}
              </button>`
            : nothing
        }
      </div>
      <div class="todo-pending">
        ${(pending.get(list.id) ?? []).map((entry) =>
          entry.failed !== undefined
            ? html`<button
                type="button"
                class="todo-row todo-pending-row todo-failed"
                @click=${() => {
                  pending.set(
                    list.id,
                    (pending.get(list.id) ?? []).filter((each) => each !== entry),
                  );
                  if (!(drafts.get(list.id) ?? '')) drafts.set(list.id, entry.title);
                  host.requestUpdate();
                }}
              >
                <span class="todo-check"
                  ><span
                    class="todo-ring pending"
                    style="--calendar-card-todo-ring:${list.color}"
                  ></span
                ></span>
                <span class="todo-text">
                  <span class="todo-title" dir="auto">${entry.title}</span>
                  <span class="todo-line-status"
                    >${fill(s.saveFailed, { reason: entry.failed })}</span
                  >
                </span>
              </button>`
            : html`<div class="todo-row todo-pending-row">
                <span class="todo-check"
                  ><span
                    class="todo-ring pending"
                    style="--calendar-card-todo-ring:${list.color}"
                  ></span
                ></span>
                <span class="todo-text">
                  <span class="todo-title" dir="auto">${entry.title}</span>
                  <span class="todo-meta"
                    >${entry.uncertainAt !== undefined ? s.notConfirmed : s.adding}</span
                  >
                </span>
              </div>`,
        )}
      </div>`;
  };

  /** A list (spec §7.6): its add row, its open items, and its Completed fold. */
  const renderList = (model: Model, list: ListModel): TemplateResult => {
    const s = strings();
    const state = listState(list);
    const open = openRows(list, kept);
    const done = completedRows(list, kept);
    const unfoldedNow = unfolded.has(list.id);
    return html`${list.can.add ? renderAddRow(list) : nothing}
    ${
      state ??
      (open.length
        ? renderRows(model, open, `list:${list.id}`, dueMeta)
        : html`<p class="todo-empty">${s.allDone}</p>`)
    }
    ${
      done.length
        ? html`<section class="todo-group" data-group=${`fold:${list.id}`}>
            <button
              type="button"
              class="todo-fold"
              aria-expanded=${unfoldedNow ? 'true' : 'false'}
              aria-label=${`${s.completed}, ${done.length}`}
              @click=${() => {
                if (unfoldedNow) unfolded.delete(list.id);
                else unfolded.add(list.id);
                host.requestUpdate();
              }}
            >
              ${svg(ICON_CHEVRON, 'todo-icon todo-chevron')}
              <span>${s.completed}</span>
              <span class="todo-count">${done.length}</span>
            </button>
            ${
              unfoldedNow
                ? html`${renderClear(list, done)}
                  ${renderRows(model, done, `fold:${list.id}`, completedMeta, 'done')}`
                : nothing
            }
          </section>`
        : nothing
    }`;
  };

  /** The rail's tiles and My Lists, or the title menu's same choices. */
  const renderChoices = (model: Model, inMenu: boolean): TemplateResult => {
    const s = strings();
    const counts = railCounts(model);
    const language = host.language();
    const dates = offersDates(model);
    const tiles: Array<{
      at: Destination;
      name: string;
      icon: string;
      disc: string;
      count?: number;
      overdue?: boolean;
    }> = [
      ...(dates
        ? [
            {
              at: 'today' as const,
              name: relativeDay(language, 0),
              icon: ICON_TODAY,
              disc: 'var(--primary-color)',
              count: counts.today,
              overdue: counts.overdue,
            },
            {
              at: 'scheduled' as const,
              name: s.scheduled,
              icon: ICON_SCHEDULED,
              disc: 'var(--red-color, #f44336)',
              count: counts.scheduled,
            },
          ]
        : []),
      {
        at: 'all',
        name: s.all,
        icon: ICON_ALL,
        disc: 'var(--blue-grey-color, #607d8b)',
        count: counts.all,
      },
      {
        at: 'completed',
        name: s.completed,
        icon: ICON_COMPLETED,
        disc: 'var(--grey-color, #9e9e9e)',
      },
    ];
    const pick = (at: Destination) => (ev: Event) => {
      if (inMenu) {
        const dialog = (ev.currentTarget as HTMLElement).closest('dialog');
        if (dialog) kit.menu.closeMenu(dialog, 'picked');
        choose(at);
        void Promise.resolve().then(() =>
          root()?.querySelector<HTMLElement>('.todo-title-menu')?.focus({ preventScroll: true }),
        );
        return;
      }
      choose(at);
    };
    // Where the arrows left the stop while it is still drawn, else the selected choice.
    const stop =
      railStop &&
      [...tiles.map((tile) => tile.at), ...model.lists.map((list) => `list:${list.id}`)].includes(
        railStop,
      )
        ? railStop
        : destination;
    const selectedName = (name: string, count?: number, overdue?: boolean) =>
      session.inDirection(
        `${name}${count !== undefined ? `, ${count}` : ''}${overdue ? `, ${countText(s.overdueCount, language, counts.overdueCount)}` : ''}`,
      );
    return html`<div class="todo-tiles">
        ${tiles.map((tile) => {
          const selected = destination === tile.at;
          return html`<button
            type="button"
            class=${selected ? 'todo-tile selected' : 'todo-tile'}
            data-at=${tile.at}
            tabindex=${inMenu || tile.at === stop ? '0' : '-1'}
            aria-current=${selected ? 'true' : nothing}
            aria-label=${selectedName(tile.name, tile.count, tile.overdue)}
            ?autofocus=${inMenu && selected}
            @click=${pick(tile.at)}
          >
            <span class="todo-tile-disc" style="--todo-disc:${tile.disc}">${svg(tile.icon)}</span>
            <span class="todo-tile-count"
              >${tile.count !== undefined ? tile.count : nothing}${tile.overdue ? html`<span class="todo-overdue-mark"> ⊙</span>` : nothing}</span
            >
            <span class="todo-tile-name">${tile.name}</span>
          </button>`;
        })}
      </div>
      <h3 class="todo-rail-heading">${s.myLists}</h3>
      ${model.lists.map((list) => {
        const at: Destination = `list:${list.id}`;
        const selected = destination === at;
        return html`<button
          type="button"
          class=${selected ? 'todo-rail-row selected' : 'todo-rail-row'}
          data-at=${at}
          tabindex=${inMenu || at === stop ? '0' : '-1'}
          aria-current=${selected ? 'true' : nothing}
          aria-label=${session.inDirection(`${list.name}, ${list.available ? list.openCount : s.unavailable}`)}
          ?autofocus=${inMenu && selected}
          @click=${pick(at)}
        >
          <span class="todo-dot" style="--calendar-card-todo-ring:${list.color}"></span>
          <span class="todo-list-name" dir="auto">${list.name}</span>
          <span class="todo-count">${list.available ? list.openCount : s.unavailable}</span>
        </button>`;
      })}`;
  };

  /**
   * The rail's keys (spec §7.2): one Tab stop, the arrows between tiles in all four directions and
   * between rows up and down, Home and End to the ends.
   *
   * @param ev - The key
   */
  const railKeys = (ev: KeyboardEvent) => {
    const nav = ev.currentTarget as HTMLElement;
    const items = [...nav.querySelectorAll<HTMLElement>('.todo-tile, .todo-rail-row')];
    const tiles = nav.querySelectorAll('.todo-tile').length;
    const at = items.indexOf(ev.target as HTMLElement);
    if (at < 0) return;
    const rtl = getComputedStyle(nav).direction === 'rtl';
    const inTiles = at < tiles;
    let next = at;
    switch (ev.key) {
      case 'ArrowRight':
        if (inTiles) next = rtl ? at - 1 : at + 1;
        break;
      case 'ArrowLeft':
        if (inTiles) next = rtl ? at + 1 : at - 1;
        break;
      case 'ArrowDown':
        next = inTiles ? (at + 2 < tiles ? at + 2 : tiles) : at + 1;
        break;
      case 'ArrowUp':
        next = inTiles ? at - 2 : at === tiles ? Math.max(0, tiles - 2) : at - 1;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = items.length - 1;
        break;
      default:
        return;
    }
    ev.preventDefault();
    const target = items[Math.min(items.length - 1, Math.max(0, next))];
    if (!target) return;
    // Drawn, not written here: a binding Lit did not write would keep its old stop beside the new.
    railStop = target.dataset.at as Destination;
    host.requestUpdate();
    target.focus();
  };

  return {
    destination: () => destination,
    railFits,
    railOpen: () => railOpen,
    toggleRail,
    add: addHere,
    canAdd: () => session.model().lists.some((list) => list.can.add),

    render(): TemplateResult {
      const s = strings();
      const model = session.model();
      // A list gone from the card, or a Today or Scheduled it no longer offers, draws All; what
      // the device remembers stays until a viewer chooses (spec §7.8).
      if (
        (destination.startsWith('list:') &&
          !model.lists.some((list) => `list:${list.id}` === destination)) ||
        ((destination === 'today' || destination === 'scheduled') && !offersDates(model))
      ) {
        destination = 'all';
      }
      const two = railFits() && railOpen;
      const list = model.lists.find((each) => `list:${each.id}` === destination);
      const name = destinationName(model, destination);
      const count = paneCount(model, destination);
      const tag = list ? listTag(list) : '';
      const version = parseVersion(host.hass()?.config?.version);
      const old = version !== null && !atLeast(version, WRITES_FROM);
      const titled = (host.config().title ?? '').trim().toLocaleLowerCase();
      // A one-list card titled as its list does not say the name twice (spec §8.5).
      const nameless =
        host.setup().kind === 'todo-only' &&
        !!list &&
        titled === list.name.trim().toLocaleLowerCase();
      const canAdd = model.lists.some((each) => each.can.add);
      const paneAdd =
        canAdd && host.addsAllowed() && !host.toolbarAdds()
          ? html`<button
              type="button"
              class="todo-button todo-pane-add"
              @click=${(ev: Event) => addHere(ev.currentTarget as Element)}
            >
              ${svg(ICON_PLUS)}<span>${session.ha('ui.components.todo.item.add', 'Add item')}</span>
            </button>`
          : nothing;
      const content =
        destination === 'today'
          ? renderToday(model)
          : destination === 'scheduled'
            ? renderScheduled(model)
            : destination === 'completed'
              ? renderCompleted(model)
              : list
                ? renderList(model, list)
                : renderAll(model);
      const headingName = html`${nameless ? nothing : html`<span class=${list ? 'todo-pane-name todo-list-heading' : 'todo-pane-name'} style=${list ? `--calendar-card-todo-ring:${list.color}` : ''} dir="auto">${name}</span>${tag ? html`<span class="todo-tag"> · ${tag}</span>` : nothing}`}${count !== undefined ? html`<span class="todo-count">${count}</span>` : nothing}`;
      return html`<div
        class=${two ? 'todo-surface todo-view-surface two-panes' : 'todo-surface todo-view-surface'}
        ?inert=${host.inert()}
        @pointerdown=${(ev: Event) => {
          ev.stopPropagation();
          touch();
        }}
        @click=${(ev: Event) => ev.stopPropagation()}
        @keydown=${touch}
        @input=${touch}
        @focusin=${(ev: FocusEvent) => {
          const target = ev.target as HTMLElement;
          railFocused = !!target.closest('.todo-rail');
          const row = target.closest<HTMLElement>('[data-key]');
          const group = target.closest<HTMLElement>('[data-group]');
          focusMemo =
            row && group
              ? {
                  key: row.dataset.key!,
                  group: group.dataset.group!,
                  order: [...group.querySelectorAll<HTMLElement>(':scope [data-key]')].map(
                    (each) => each.dataset.key!,
                  ),
                }
              : undefined;
        }}
      >
        <span hidden id="todo-edit"
          >${session.ha('ui.components.todo.item.edit', 'Edit item')}</span
        >
        ${
          two
            ? html`<nav
                class="todo-rail"
                id="todo-rail"
                aria-label=${session.t().viewTodos}
                @keydown=${railKeys}
              >
                ${renderChoices(model, false)}
              </nav>`
            : nothing
        }
        <section class="todo-pane" aria-labelledby="todo-pane-title">
          <div class="todo-pane-title">
            <h2 class="todo-pane-heading" id="todo-pane-title" tabindex=${two ? '-1' : nothing}>
              ${
                two
                  ? headingName
                  : html`<button
                      type="button"
                      class="todo-title-menu"
                      aria-haspopup="dialog"
                      aria-expanded="false"
                      aria-label=${session.inDirection(`${name}${count !== undefined ? `, ${count}` : ''}`)}
                      @click=${(ev: MouseEvent) => {
                        const dialog = (ev.currentTarget as HTMLElement)
                          .closest('.todo-pane-title')
                          ?.querySelector('dialog');
                        if (dialog) kit.menu.press(ev, dialog, host.inert(), MENU_PARTS);
                      }}
                    >
                      ${headingName}${svg(ICON_MENU, 'todo-icon todo-menu-caret')}
                    </button>`
              }
            </h2>
            ${paneAdd}
            ${
              two
                ? nothing
                : html`<dialog
                    class="layout-menu todo-menu"
                    tabindex="-1"
                    aria-label=${session.t().viewTodos}
                    @pointerdown=${(ev: Event) => ev.stopPropagation()}
                    @click=${kit.menu.closeOnPressOutside}
                  >
                    <div class="todo-menu-choices">${renderChoices(model, true)}</div>
                    <span class="layout-menu-surface" aria-hidden="true"></span>
                    <span class="layout-menu-page" aria-hidden="true"></span>
                  </dialog>`
            }
          </div>
          ${old ? html`<p class="todo-notice">${fill(s.needsVersion, { version: '2024.1' })}</p>` : nothing}
          <div
            class="todo-pane-body"
            @scroll=${(ev: Event) => scroll.set(destination, (ev.target as HTMLElement).scrollTop)}
          >
            ${content}
          </div>
        </section>
      </div>`;
    },

    updated(): void {
      const surface = root();
      if (!surface) {
        // The body switched away: the observer goes, and settled kept rows with it (spec §7.7).
        observer?.disconnect();
        observer = undefined;
        observed = undefined;
        if (kept.size) releaseSettled(session.model());
        kit.menu.closeMenus(host.root() ?? document, 'todos');
        restoreScroll = true;
        return;
      }
      // The body's height, which decides two panes or one (spec §7.9).
      const body = surface.parentElement ?? surface;
      if (observed !== body && typeof ResizeObserver === 'function') {
        observer?.disconnect();
        observed = body;
        observer = new ResizeObserver(() => {
          const height = body.getBoundingClientRect().height;
          const next = height > 0 ? height : null;
          const fitsBefore = railFits();
          bodyHeight = next;
          if (fitsBefore !== railFits()) host.requestUpdate();
        });
        observer.observe(body);
      }
      if (restoreScroll) {
        restoreScroll = false;
        const pane = surface.querySelector<HTMLElement>('.todo-pane-body');
        if (pane) pane.scrollTop = scroll.get(destination) ?? 0;
      }
      // Focus after a row leaves (spec §13.3): never to the page, a checkbox or a field.
      const memo = focusMemo;
      if (memo && !surface.querySelector(`[data-key="${CSS.escape(memo.key)}"]`)) {
        const active = deepActive();
        if (!active || active === document.body || active === session.focusTarget()) {
          const at = memo.order.indexOf(memo.key);
          const group = surface.querySelector<HTMLElement>(
            `[data-group="${CSS.escape(memo.group)}"]`,
          );
          const button = (key: string | undefined) =>
            key
              ? surface.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"] .todo-body`)
              : null;
          const target =
            button(memo.order.slice(at + 1).find((key) => button(key))) ??
            button([...memo.order.slice(0, at)].reverse().find((key) => button(key))) ??
            group?.closest('section')?.querySelector<HTMLElement>('h3 button, h3') ??
            surface.querySelector<HTMLElement>('#todo-pane-title, .todo-title-menu');
          if (target) {
            if (target.tagName === 'H3' || target.tagName === 'H2') target.tabIndex = -1;
            target.focus({ preventScroll: true });
          }
        }
        focusMemo = undefined;
      }
      // A handoff's focus: the pane's title, else the card's own (spec §8.7).
      if (focusTitle) {
        focusTitle = false;
        (
          surface.querySelector<HTMLElement>('.todo-title-menu, #todo-pane-title[tabindex]') ??
          session.focusTarget()
        ).focus({ preventScroll: true });
      }
      // The rail went while it held focus: to the title menu button (spec §7.2).
      if (railFocused && !surface.querySelector('.todo-rail')) {
        railFocused = false;
        const active = deepActive();
        if (!active || active === document.body || active === session.focusTarget()) {
          surface.querySelector<HTMLElement>('.todo-title-menu')?.focus({ preventScroll: true });
        }
      }
    },

    dispose(): void {
      clearTimeout(idle);
      observer?.disconnect();
      observer = undefined;
      session.watchers.delete(watch);
      stopModality();
    },
  };
}

/**
 * Finds a row by its key.
 *
 * @param model - The model
 * @param key - The row's key
 * @returns The row
 */
function findRow(model: Model, key: string): RowModel | undefined {
  for (const list of model.lists) {
    const row = list.rows.find((each) => each.key === key);
    if (row) return row;
  }
  return undefined;
}

/**
 * Whether a row's check-off is still on its way: held, sending or acknowledged.
 *
 * @param row - The row
 * @returns Whether it is
 */
function inFlight(row: RowModel): boolean {
  const state = row.intent?.state;
  return state === 'held' || state === 'sending' || state === 'acknowledged';
}

/**
 * A key made safe for an id, one id per key: every character but a letter, a digit or `-` is
 * written as `_`, its code point in hex and `_`, `_` included, so no two keys share an id.
 *
 * @param key - The key
 * @returns The id's part
 */
function encodeId(key: string): string {
  return key.replace(/[^a-zA-Z0-9-]/gu, (ch) => `_${ch.codePointAt(0)!.toString(16)}_`);
}
