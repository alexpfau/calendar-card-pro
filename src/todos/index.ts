/**
 * `todos.js`, the card's third bundle: what a card with a to-do list draws and keeps its lists
 * with, loaded only by such a card (spec §20.1). The card fetches it by a URL it computes beside
 * its own (`utils/todos-loader.ts`), checks {@link VERSION} and {@link KIT_VERSION} against its
 * own, and calls {@link install} with its kit. Nothing here imports the card at run time.
 */

import { useIntlLocales } from './intl-locales';
import {
  KIT_VERSION as KIT,
  type TodoChrome,
  type TodoHost,
  type TodoKit,
  type TodoRuntime,
} from './kit';
import { railCounts } from './model';
import { Session } from './session';
import { type SidebarSurface, createSidebar } from './sidebar';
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
        const sidebar = createSidebar(sessionOf(host), (destination) => handoff(host, destination));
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
        render: () => view.render(),
        updated: () => view.updated?.(),
        dispose: () => {
          view.dispose();
          if (views.get(host) === view) views.delete(host);
        },
      };
    },
    chrome(host): TodoChrome {
      if (!onPage(host)) {
        return { count: 0, overdue: false, capsuleName: '', canAdd: false, overdueText: '' };
      }
      const session = sessionOf(host);
      const model = session.model();
      const hidden = new Set(host.hiddenLists());
      // The capsule's number belongs to the calendar view, so it follows the filter (spec §3.6).
      const counts = railCounts({
        ...model,
        lists: model.lists.filter((list) => !hidden.has(list.id)),
      });
      const strings = session.strings();
      const language = host.language();
      const parts = [
        counts.dueToday ? countText(strings.dueTodayCount, language, counts.dueToday) : '',
        counts.overdueCount ? countText(strings.overdueCount, language, counts.overdueCount) : '',
      ].filter(Boolean);
      const word = session.t().viewTodos;
      const view = views.get(host);
      const sidebar = sidebars.get(host);
      return {
        count: counts.today,
        overdue: counts.overdue,
        capsuleName: session.inDirection(
          [counts.today ? `${word} ${counts.today}` : word, ...parts].join(', '),
        ),
        canAdd: model.lists.some((list) => list.can.add),
        overdueText: counts.overdueCount
          ? countText(strings.overdueCount, language, counts.overdueCount)
          : '',
        ...(sidebar && { sidebarDiffers: sidebar.differs() }),
        lists: model.lists.map(({ id, name, color }) => ({ id, name, color })),
        ...(view && {
          rail: { fits: view.railFits(), open: view.railOpen(), toggle: () => view.toggleRail() },
        }),
      };
    },
    sync(host) {
      if (onPage(host)) sessionOf(host).sync();
    },
    release(host) {
      const session = sessions.get(host);
      if (!session) return;
      sessions.delete(host);
      if (owners.get(host.cardId) === host) owners.delete(host.cardId);
      session.release(store);
    },
    add(host, anchor) {
      views.get(host)?.add(anchor);
    },
    refresh(host) {
      sessions.get(host)?.consumer.refresh();
    },
    overlayState(host) {
      const session = sessionOf(host);
      const view = views.get(host);
      const stored = session.stored();
      return {
        destination: view?.destination() ?? stored.destination,
        sidebarMode: sidebars.get(host)?.mode() ?? stored.sidebarMode,
        railOpen: view?.railOpen() ?? stored.railOpen,
        lists: session.lists(),
        todos: session.todos(),
      };
    },
  };
  return runtime;
}
