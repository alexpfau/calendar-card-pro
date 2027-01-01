/**
 * `todos.js`, the card's third bundle: what a card with a to-do list draws and keeps its lists
 * with, loaded only by such a card (spec §20.1). The card fetches it by a URL it computes beside
 * its own (`utils/todos-loader.ts`), checks {@link VERSION} and {@link KIT_VERSION} against its
 * own, and calls {@link install} with its kit. Nothing here imports the card at run time.
 */

import { sharedAdd } from './add';
import { createCalendar } from './calendar';
import { useCardTime } from './card-time';
import { useIntlLocales } from './intl-locales';
import {
  KIT_VERSION as KIT,
  type TodoChrome,
  type TodoHost,
  type TodoKit,
  type TodoRuntime,
} from './kit';
import { type RowModel, railCounts } from './model';
import { itemSession } from './popover';
import { createSidebarResize } from './resize';
import { ROW_BUTTON } from './row-body';
import { searchTodos, stillThere } from './search';
import { Session } from './session';
import { type SidebarSurface, createSidebar } from './sidebar';
import { type Slide, createSlide } from './slide';
import { createTodoStore } from './store';
import { todoStrings, useTodoLanguages } from './strings';
import { todoStyles } from './styles';
import { countText } from './text';
import { type ViewSurface, createView } from './view';
import { useZone } from './zone';

/**
 * The unseen copy a narrow month's Day List measures its fit on (`utils/month-list-fit.ts` ›
 * `MONTH_LIST_STAGING_CLASS`), whose rows a search's reveal never takes for drawn ones.
 */
const STAGED = '.month-day-list-probe';

/** No list taken off the display. */
const NO_VEILED: ReadonlySet<string> = new Set();

/** Rewritten to the package version by the build, as `constants.ts` is. */
const STAMP = { CURRENT: 'vPLACEHOLDER' };

/** The card version this file was built with. */
export const VERSION: string = STAMP.CURRENT;

/** The kit version this file was built against. */
export const KIT_VERSION: number = KIT;

let runtime: TodoRuntime | undefined;

/**
 * Builds the runtime from the card's kit, once per module: every card on the page with lists
 * shares it, and a second call answers the first's.
 *
 * @param kit - The card's kit
 * @returns The runtime
 */
export function install(kit: TodoKit): TodoRuntime {
  if (runtime) return runtime;
  useIntlLocales(kit.intlLocales);
  useZone(kit.zone);
  useCardTime(kit.formatTime, kit.isolateClockReadings, kit.dayTime);
  useTodoLanguages({
    table: kit.todoLanguage,
    fingerprint: kit.keyFingerprint,
    error: (message) => kit.Logger.error(message),
  });
  const styles = todoStyles(kit.lit.css, kit.menu.choiceStyles);
  const attached = new WeakSet<ShadowRoot | Document>();
  const store = createTodoStore(kit.Logger);
  const sessions = new WeakMap<TodoHost, Session>();
  /** The dashboard cards on the page that own their check-offs, by card id: each overlay's opener. */
  const owners = new Map<string, TodoHost>();
  const views = new WeakMap<TodoHost, ViewSurface>();
  const sidebars = new WeakMap<TodoHost, SidebarSurface>();
  const searchPicks = new WeakMap<
    TodoHost,
    { row: RowModel; surface: 'view' | 'sidebar' | 'calendar'; until: number }
  >();
  const searchRings = new WeakMap<TodoHost, () => void>();
  /**
   * The row a search pick rings in its day's Day Panel, where the page drew it only behind the
   * day's "+N more" (backlog item 680), and until when: the panel's rows draw it ringed.
   */
  const panelRings = new WeakMap<TodoHost, { key: string; until: number }>();
  /**
   * Stops a pending pick's watch for the user's own input (`watchPick`), once it is revealed or
   * let go.
   */
  const pickWatches = new WeakMap<TodoHost, () => void>();
  const endPick = (host: TodoHost) => {
    searchPicks.delete(host);
    pickWatches.get(host)?.();
    pickWatches.delete(host);
  };
  /** Whether the reveal itself is moving focus, which is no reason to let the pick go. */
  let revealing = false;
  /**
   * Lets a pick go the moment the user does anything before it is revealed: a press, a key, or
   * focus moved elsewhere. A reveal still waiting for its row must never take focus from where the
   * user has since put it.
   *
   * @param host - The card
   */
  const watchPick = (host: TodoHost) => {
    pickWatches.get(host)?.();
    const letGo = () => {
      if (!revealing) cancelSearchReveal(host);
    };
    const events = ['pointerdown', 'keydown', 'focusin'] as const;
    for (const type of events) window.addEventListener(type, letGo, true);
    pickWatches.set(host, () => {
      for (const type of events) window.removeEventListener(type, letGo, true);
    });
  };
  const cancelSearchReveal = (host: TodoHost) => {
    endPick(host);
    panelRings.delete(host);
    searchRings.get(host)?.();
    sidebars.get(host)?.clearReveal();
  };
  /** A handoff made before the host's To-dos view exists: its destination, for when it is made. */
  const handedTo = new WeakMap<TodoHost, { destination: string; anchor?: string }>();
  /** Each host's slide and fade (backlog item 459), made the first time it plays. */
  const slides = new WeakMap<TodoHost, Slide>();
  const slideOf = (host: TodoHost): Slide => {
    let slide = slides.get(host);
    if (!slide) slides.set(host, (slide = createSlide(host)));
    return slide;
  };

  /**
   * A handoff from the sidebar into the To-dos view (spec §8.7): the view is told the destination,
   * now or once it is made, and the card shows it and remembers both in one write.
   *
   * @param host - The host
   * @param destination - Where the view opens
   * @param anchor - Where in it the handoff started from, which the pane brings into view
   */
  const handoff = (host: TodoHost, destination: string, anchor?: string) => {
    const view = views.get(host);
    if (view) view.handoff(destination, anchor);
    else handedTo.set(host, { destination, anchor });
    host.openTodos(destination, true);
  };

  const attachStyles = (root: ShadowRoot | Document) => {
    if (attached.has(root)) return;
    attached.add(root);
    const sheet = styles.styleSheet;
    if (sheet) {
      root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
      return;
    }
    const style = document.createElement('style');
    style.textContent = styles.cssText;
    style.dataset.todos = '';
    (root instanceof Document ? root.head : root).appendChild(style);
  };

  /**
   * Whether a host may hold a session: it holds one, or its card is on the page. A detached card's
   * queued update still asks for its chrome and syncs, and a session made then is one nothing
   * releases, its lists subscribed for good; connecting again syncs it (`connectedCallback`).
   */
  const onPage = (host: TodoHost) => sessions.has(host) || host.root()?.host.isConnected !== false;

  /** A host's session, made the first time it is asked for. */
  const sessionOf = (host: TodoHost): Session => {
    let session = sessions.get(host);
    if (!session) {
      session = new Session(host, kit, store, attachStyles, (cardId) => owners.get(cardId));
      if (host.ownsCheckoffs) owners.set(host.cardId, host);
      sessions.set(host, session);
      session.sync();
    }
    return session;
  };

  // A card's calendar days ask for a session only while it has lists and is on the page.
  const calendar = createCalendar(
    kit,
    (host) => (onPage(host) && host.setup().lists.length > 0 ? sessionOf(host) : undefined),
    handoff,
    (host) => {
      const ring = panelRings.get(host);
      return ring && Date.now() < ring.until ? ring.key : undefined;
    },
  );

  runtime = {
    styles,
    attachStyles,
    detachStyles(root) {
      if (!attached.delete(root)) return;
      const sheet = styles.styleSheet;
      if (sheet) root.adoptedStyleSheets = root.adoptedStyleSheets.filter((each) => each !== sheet);
      root.querySelector('style[data-todos]')?.remove();
    },
    strings: todoStrings,
    store,
    sidebarResize: (host, change) => createSidebarResize(kit, host, change),
    createSurface(host, form) {
      if (form === 'sidebar') {
        const sidebar = createSidebar(sessionOf(host), (destination, anchor) =>
          handoff(host, destination, anchor),
        );
        sidebars.set(host, sidebar);
        const pick = searchPicks.get(host);
        if (pick?.surface === 'sidebar') sidebar.reveal(pick.row);
        return {
          render: () => sidebar.render(),
          updated: () => sidebar.updated?.(),
          dispose: (underFocus) => {
            if (underFocus) {
              const session = sessionOf(host);
              session.announce(session.strings().sidebarClosed);
            }
            sidebar.dispose();
            if (sidebars.get(host) === sidebar) sidebars.delete(host);
          },
        };
      }
      const handed = handedTo.get(host);
      const view = createView(sessionOf(host), handed?.destination, handed?.anchor);
      handedTo.delete(host);
      views.set(host, view);
      const pick = searchPicks.get(host);
      if (pick?.surface === 'view') view.reveal(pick.row);
      return {
        render: (heading, separator) => view.render(heading, separator),
        updated: () => view.updated?.(),
        resetSorts: () => view.resetSorts?.(),
        dispose: () => {
          view.dispose();
          if (views.get(host) === view) views.delete(host);
        },
      };
    },
    chrome(host): TodoChrome {
      if (!onPage(host)) {
        return {
          overdue: false,
          canAdd: false,
          overdueText: '',
          addText: todoStrings(host.language()).addTodo,
        };
      }
      const session = sessionOf(host);
      // The rows the people filter shows (backlog item 823): every list, each with its counts.
      const model = session.filtered();
      const hidden = new Set(host.hiddenLists());
      // ◧'s dot belongs to the calendar view, so it follows the filter (spec §3.6).
      const counts = railCounts({
        ...model,
        lists: model.lists.filter((list) => !hidden.has(list.id)),
      });
      const strings = session.strings();
      const language = host.language();
      const view = views.get(host);
      const sidebar = sidebars.get(host);
      return {
        overdue: counts.overdue,
        canAdd: model.lists.some((list) => list.can.add),
        shownCanAdd: model.lists.some((list) => list.can.add && !hidden.has(list.id)),
        overdueText: counts.overdueCount
          ? countText(strings.overdueCount, language, counts.overdueCount)
          : '',
        addText: strings.addTodo,
        ...(sidebar && { sidebarDiffers: sidebar.differs() }),
        lists: model.lists.map(({ id, name, color, label, labelFrom, can }) => ({
          id,
          name,
          color,
          canAdd: can.add,
          ...(label && { label: { members: label, entity: labelFrom ?? id } }),
        })),
        laneWaits: (lane) =>
          session.lists().some(
            ({ entity, show_in_calendar: onDays }) =>
              onDays &&
              !hidden.has(entity) &&
              session.laneOf(entity) === lane &&
              model.lists.some(
                // What this browser kept of a list draws as ready, but isn't its answer.
                ({ id, status, fresh }) => id === entity && !(status === 'ready' && fresh),
              ),
          ),
        ...(view && {
          rail: { fits: view.railFits(), open: view.railOpen(), toggle: () => view.toggleRail() },
          sortDiffers: view.sortDiffers(),
        }),
      };
    },
    // Asked by the card for its lanes on every draw: never the one to make a session, which a card
    // whose lists were just taken off has let go of.
    veiledLists(host, view) {
      return sessions.get(host)?.laneVeiled(view) ?? NO_VEILED;
    },
    sync(host) {
      if (onPage(host)) sessionOf(host).sync();
    },
    filtered(host) {
      if (onPage(host)) sessions.get(host)?.noticeFilter();
    },
    release(host) {
      cancelSearchReveal(host);
      slides.get(host)?.dispose();
      slides.delete(host);
      const session = sessions.get(host);
      if (!session) return;
      sessions.delete(host);
      if (owners.get(host.cardId) === host) owners.delete(host.cardId);
      session.release(store);
    },
    add(host, anchor) {
      views.get(host)?.add(anchor);
    },
    slideLeft(host) {
      if (!onPage(host)) return;
      slideOf(host).left();
    },
    sharedAdd(host, press) {
      return onPage(host) ? sharedAdd(sessionOf(host), press) : undefined;
    },
    refresh(host) {
      sessions.get(host)?.consumer.refresh();
    },
    searchTodos(host) {
      return onPage(host) ? searchTodos(sessionOf(host)) : { rows: [], loading: false };
    },
    revealSearchTodo(host, picked) {
      if (!onPage(host) || host.inert()) return;
      cancelSearchReveal(host);
      const session = sessionOf(host);
      const found = stillThere(session, picked);
      if (!found) {
        session.announce(session.strings().itemGone);
        return;
      }
      const { row, list } = found;
      const setup = host.setup();
      const until = Date.now() + 5000;
      // A list the filter hides is hidden in either body (backlog item 670), and so is one
      // `hide_when_empty` takes off (#1365), or one that went with its lane since it was found.
      if (session.screened().includes(list.id) || host.lanesHide?.().has(list.id)) {
        return;
      }
      // What the pick opens moves focus as it draws, which is the reveal's own doing.
      revealing = true;
      try {
        if (setup.reachable || setup.kind === 'todo-only' || views.has(host)) {
          searchPicks.set(host, { row, surface: 'view', until });
          views.get(host)?.reveal(row);
          host.openTodos(`list:${list.id}`);
        } else if (host.openSearchSidebar()) {
          searchPicks.set(host, { row, surface: 'sidebar', until });
          sidebars.get(host)?.reveal(row);
        } else if (
          row.due.dayKey &&
          (!row.done || session.todos().show_completed) &&
          session.lists().some((each) => each.entity === list.id && each.show_in_calendar) &&
          calendar.holds(host, row)
        ) {
          searchPicks.set(host, { row, surface: 'calendar', until });
          host.openSearchDay(row.due.dayKey);
        } else {
          // Nowhere on the card shows it, a to-do without a date on a card whose lists have no
          // place of their own above all: its details do (backlog item 938).
          host.openPopover(itemSession(session, list.id, row.key, () => host.requestUpdate()));
        }
      } finally {
        revealing = false;
      }
      if (searchPicks.has(host)) watchPick(host);
    },
    searchUpdated(host) {
      const pick = searchPicks.get(host);
      if (!pick) return;
      // A day's page may take its time to load, which is no time spent looking for the row; and the
      // events it brings may take the row's place, so it is looked for only once they are in.
      const loads = pick.surface === 'calendar' && !host.settled();
      if (loads) pick.until = Date.now() + 5000;
      if (host.inert() || Date.now() >= pick.until) {
        cancelSearchReveal(host);
        return;
      }
      if (loads) return;
      const selector =
        pick.surface === 'view'
          ? '.todo-view-surface .todo-row'
          : pick.surface === 'sidebar'
            ? '.todo-sb .todo-row'
            : '.todo-cal';
      const root = host.root();
      if (!root) return;
      // Never the unseen copy a narrow month's Day List measures its fit on, nor a Summary's snippet
      // its day's lines have no room for.
      const row = Array.from(root.querySelectorAll<HTMLElement>(`${selector}[data-key]`)).find(
        (element) =>
          element.dataset.key === pick.row.key && !element.closest(`${STAGED}, [hidden]`),
      );
      // A month that draws the to-do only behind its day's "+N more", once the page shows the day,
      // or a grid that draws it there or in a collapsed marker, once it has measured the day: its
      // Day Panel, the row ringed there and focus on it, as an event's is (backlog item 680).
      if (!row && pick.surface === 'calendar' && pick.row.due.dayKey) {
        const holder = calendar.gridHolder(host, pick.row.key);
        if (holder === 'wait') return;
        panelRings.set(host, { key: pick.row.key, until: Date.now() + 2000 });
        revealing = true;
        let opened: boolean;
        try {
          opened = host.openSearchPanel(pick.row.due.dayKey, holder?.anchor);
        } finally {
          revealing = false;
        }
        if (opened) {
          endPick(host);
          const timer = setTimeout(() => cancelSearchReveal(host), 2000);
          searchRings.set(host, () => {
            clearTimeout(timer);
            panelRings.delete(host);
            searchRings.delete(host);
            // The open panel draws its rows again, without the ring, as the card's update does.
            if (onPage(host)) host.requestUpdate();
          });
        } else {
          panelRings.delete(host);
        }
        return;
      }
      // A row's body takes focus; a wide month's line, or Grid's pill or marker, is its own button.
      const focus = row?.matches('button, [role="button"][tabindex]')
        ? row
        : row?.querySelector<HTMLElement>(ROW_BUTTON);
      if (!row || !focus) return;
      revealing = true;
      try {
        focus.focus({ preventScroll: true });
      } finally {
        revealing = false;
      }
      // The sidebar draws its first rows hidden until it has measured their fit.
      if (root.activeElement !== focus) return;
      endPick(host);
      row.classList.add('todo-search-ring');
      row.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      const clear = () => {
        clearTimeout(timer);
        row.classList.remove('todo-search-ring');
        searchRings.delete(host);
      };
      const timer = setTimeout(() => cancelSearchReveal(host), 2000);
      searchRings.set(host, clear);
    },
    cancelSearchReveal,
    composeTodoDays: calendar.compose,
    todosOn: calendar.todosOn,
    projects: calendar.projects,
    leaves: calendar.leaves,
    calendarUpdated: calendar.updated,
    gridMoved: calendar.gridMoved,
    gridPreviewed: calendar.previewed,
    gridMove: calendar.gridMove,
    offersMove: calendar.offersMove,
    panelClosed: calendar.panelClosed,
    overlayState(host) {
      const session = sessionOf(host);
      const view = views.get(host);
      const stored = session.stored();
      return {
        destination: view?.destination() ?? stored.destination,
        sidebarMode: sidebars.get(host)?.mode() ?? stored.sidebarMode,
        sidebarList: stored.sidebarList,
        addMode: stored.add,
        listSorts: view?.sortChoices() ?? stored.listSorts,
        lists: session.everyList(),
        todos: session.todos(),
      };
    },
  };
  return runtime;
}
