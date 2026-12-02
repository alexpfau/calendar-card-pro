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
import { railCounts } from './model';
import { itemSession } from './popover';
import { searchTodos, stillThere } from './search';
import { Session } from './session';
import { type SidebarSurface, createSidebar } from './sidebar';
import { type Slide, createSlide } from './slide';
import { createTodoStore } from './store';
import { todoStrings } from './strings';
import { todoStyles } from './styles';
import { countText } from './text';
import { type ViewSurface, createView } from './view';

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
  useCardTime(kit.formatTime);
  const styles = todoStyles(kit.lit.css);
  const attached = new WeakSet<ShadowRoot | Document>();
  const store = createTodoStore(kit.Logger);
  const sessions = new WeakMap<TodoHost, Session>();
  /** The dashboard cards on the page that own their check-offs, by card id: each overlay's opener. */
  const owners = new Map<string, TodoHost>();
  const views = new WeakMap<TodoHost, ViewSurface>();
  const sidebars = new WeakMap<TodoHost, SidebarSurface>();
  /** A handoff made before the host's To-dos view exists: its destination, for when it is made. */
  const handedTo = new WeakMap<TodoHost, string>();
  /** Hosts whose sidebar opens in Today mode on the Overdue heading once it is made. */
  const toOverdue = new WeakSet<TodoHost>();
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
   */
  const handoff = (host: TodoHost, destination: string) => {
    const view = views.get(host);
    if (view) view.handoff(destination);
    else handedTo.set(host, destination);
    host.openTodos(destination);
  };

  /**
   * Where the overdue entry on a calendar day leads (spec §4.1, §8.7): the sidebar, opened if
   * closed, in Today mode on its Overdue heading; else the To-dos view on Today.
   *
   * @param host - The host that drew the entry
   * @param to - Where it leads
   */
  const routeOverdue = (host: TodoHost, to: 'sidebar' | 'view') => {
    if (to === 'view') {
      handoff(host, 'today');
      return;
    }
    // It slides in as `◧` opens it.
    if (!host.leftOpen()) slideOf(host).left();
    host.openSidebar();
    const sidebar = sidebars.get(host);
    if (sidebar) sidebar.showOverdue();
    else toOverdue.add(host);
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
    routeOverdue,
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
    createSurface(host, form) {
      if (form === 'sidebar') {
        const sidebar = createSidebar(
          sessionOf(host),
          (destination) => handoff(host, destination),
          toOverdue.delete(host),
        );
        sidebars.set(host, sidebar);
        return {
          render: () => sidebar.render(),
          updated: () => sidebar.updated?.(),
          dispose: () => {
            sidebar.dispose();
            if (sidebars.get(host) === sidebar) sidebars.delete(host);
          },
        };
      }
      const view = createView(sessionOf(host), handedTo.get(host));
      handedTo.delete(host);
      views.set(host, view);
      return {
        render: (heading) => view.render(heading),
        updated: () => view.updated?.(),
        dispose: () => {
          view.dispose();
          if (views.get(host) === view) views.delete(host);
        },
      };
    },
    chrome(host): TodoChrome {
      if (!onPage(host)) {
        return { overdue: false, canAdd: false, overdueText: '' };
      }
      const session = sessionOf(host);
      const model = session.model();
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
        overdueText: counts.overdueCount
          ? countText(strings.overdueCount, language, counts.overdueCount)
          : '',
        ...(sidebar && { sidebarDiffers: sidebar.differs() }),
        lists: model.lists.map(({ id, name, color, label, labelFrom, can }) => ({
          id,
          name,
          color,
          canAdd: can.add,
          ...(label && { label: { members: label, entity: labelFrom ?? id } }),
        })),
        ...(view && {
          rail: { fits: view.railFits(), open: view.railOpen(), toggle: () => view.toggleRail() },
        }),
      };
    },
    sync(host) {
      if (onPage(host)) sessionOf(host).sync();
    },
    release(host) {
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
    motion(host, change) {
      if (!onPage(host)) return;
      if (change === 'left') slideOf(host).left();
      else slideOf(host).body();
    },
    sharedAdd(host, press) {
      return onPage(host) ? sharedAdd(sessionOf(host), press) : undefined;
    },
    refresh(host) {
      sessions.get(host)?.consumer.refresh();
    },
    searchTodos(host, everyList) {
      return onPage(host) ? searchTodos(sessionOf(host), everyList) : { rows: [], loading: false };
    },
    openTodo(host, picked, anchor) {
      if (!onPage(host) || host.inert()) return;
      const session = sessionOf(host);
      // Gone while the search panel closed, as when another device deleted or moved it.
      const found = stillThere(session, picked);
      if (!found) {
        session.announce(session.strings().itemGone);
        return;
      }
      host.openPopover(
        itemSession(session, found.list.id, found.row.key, () => host.requestUpdate()),
        anchor,
      );
    },
    composeTodoDays: calendar.compose,
    todosOn: calendar.todosOn,
    projects: calendar.projects,
    leaves: calendar.leaves,
    calendarUpdated: calendar.updated,
    gridMoved: calendar.gridMoved,
    gridPreviewed: calendar.previewed,
    panelClosed: calendar.panelClosed,
    overlayState(host) {
      const session = sessionOf(host);
      const view = views.get(host);
      const stored = session.stored();
      return {
        destination: view?.destination() ?? stored.destination,
        sidebarMode: sidebars.get(host)?.mode() ?? stored.sidebarMode,
        addMode: stored.add,
        lists: session.lists(),
        todos: session.todos(),
      };
    },
  };
  return runtime;
}
