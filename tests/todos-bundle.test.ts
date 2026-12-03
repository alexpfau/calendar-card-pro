/**
 * `todos.js`, the card's third bundle, and how the card reaches it (spec §20.1): the URL beside
 * the card, one load per URL and kit version, the refusal of a mismatched module, the module's
 * own `install` and `attachStyles`, its strings, the build keeping it, and that a card without
 * lists never asks for it.
 */

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

import { css, html, nothing, svg } from 'lit';
import { Directive, directive } from 'lit/directive.js';
import { classMap } from 'lit/directives/class-map.js';
import { repeat } from 'lit/directives/repeat.js';
import { styleMap } from 'lit/directives/style-map.js';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';

import { distFiles } from '../rollup.config.mjs';
import { VERSION } from '../src/config/constants';
import { setTodoLeaves, todoLeavesOf } from '../src/rendering/todo-seam';
import * as TodoModule from '../src/todos/index';
import { KIT_VERSION, type TodoModule as Module, type TodoKit } from '../src/todos/kit';
import { todoStrings } from '../src/todos/strings';
import { intlLocales } from '../src/translations/intl-locales';
import * as Loader from '../src/utils/todos-loader';

// The card's own import of the loader is this mock, which runs the real one unless a test says
// otherwise, so a test can count what the card asks for.
vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return { ...original, loadTodos: vi.fn(original.loadTodos) };
});

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  deprecation: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

const kit = (): TodoKit => ({
  lit: { html, svg, css, nothing, repeat, classMap, styleMap, directive, Directive },
  Logger: { warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
  menu: { press: vi.fn(), closeOnPressOutside: vi.fn(), closeMenu: vi.fn(), closeMenus: vi.fn() },
  languageMark: () => '',
  translations: () => ({}) as never,
  linkText: () => [],
  intlLocales,
  formatTime: () => '',
  supportsColorMix: () => true,
  entityColors: () => new Map(),
  label: () => nothing,
  search: { fold: (text) => ({ text }), monthHeading: () => '' },
});

/** A module as `todos.js` exports one, with its install counted. */
function fakeModule(overrides: Partial<Module> = {}): Module {
  return {
    VERSION: VERSION.CURRENT,
    KIT_VERSION,
    install: vi.fn(() => ({}) as ReturnType<Module['install']>),
    ...overrides,
  };
}

let url = 0;
/** A URL no other test has loaded, since loads are kept for the page. */
const fresh = () => `https://example.test/hacsfiles/ccp/todos-dev.js?v=${(url += 1)}`;

/**
 * The kit's contract, by kit version: `src/todos/kit.ts` as the compiler reads it, comments,
 * layout and the version's own number aside. A change to it is a new kit version, so that a card
 * and a `todos.js` built on either side of it refuse each other rather than one calling what the
 * other lacks (backlog item 675): raise `KIT_VERSION` and add its entry here. Never edit an entry
 * already written. Types `kit.ts` imports from other modules are not read.
 */
const KIT_SHAPES: Readonly<Record<number, string>> = {
  32: '4ea32b1037e68716',
};

/** `kit.ts`'s declarations, printed without comments and its version masked, hashed. */
function kitShape(): string {
  const source = readFileSync('src/todos/kit.ts', 'utf8');
  const file = ts.createSourceFile('kit.ts', source, ts.ScriptTarget.Latest, false);
  const printed = ts.createPrinter({ removeComments: true }).printFile(file);
  return createHash('sha256')
    .update(printed.replace(/KIT_VERSION = \d+/, 'KIT_VERSION = N'))
    .digest('hex')
    .slice(0, 16);
}

describe('the kit version', () => {
  it('is raised with every change to the kit, each version’s shape its own', () => {
    expect(
      KIT_SHAPES[KIT_VERSION],
      `kit.ts changed under KIT_VERSION ${KIT_VERSION}: raise it, and add its shape`,
    ).toBe(kitShape());
    const shapes = Object.values(KIT_SHAPES);
    expect(new Set(shapes).size).toBe(shapes.length);
  });
});

describe('the URL of todos.js', () => {
  it('sits beside the card and carries its query, so it is fetched afresh with the card', () => {
    expect(
      Loader.todosModuleUrl('https://ha.test/hacsfiles/ccp/calendar-card-pro-dev.js?hacstag=42'),
    ).toBe('https://ha.test/hacsfiles/ccp/todos-dev.js?hacstag=42');
    expect(Loader.todosModuleUrl('https://ha.test/local/ccp/calendar-card-pro-dev.js')).toBe(
      'https://ha.test/local/ccp/todos-dev.js',
    );
  });
});

describe('loading todos.js', () => {
  it('loads and installs once per URL, however many cards ask', async () => {
    const module = fakeModule();
    const load = vi.fn(async () => module);
    const where = fresh();
    const [first, second] = await Promise.all([
      Loader.loadTodos(where, load, kit),
      Loader.loadTodos(where, load, kit),
    ]);
    expect(first).toBe(second);
    expect(load).toHaveBeenCalledTimes(1);
    expect(module.install).toHaveBeenCalledTimes(1);
  });

  it('loads a dev and a production file apart', async () => {
    const load = vi.fn(async () => fakeModule());
    await Loader.loadTodos(fresh(), load, kit);
    await Loader.loadTodos(fresh().replace('todos-dev.js', 'todos.js'), load, kit);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['another card version', { VERSION: '0.0.1' }],
    ['another kit version', { KIT_VERSION: KIT_VERSION + 1 }],
  ])('refuses a module of %s, and installs nothing', async (_name, overrides) => {
    const module = fakeModule(overrides);
    await expect(Loader.loadTodos(fresh(), async () => module, kit)).rejects.toThrow(/refused/);
    expect(module.install).not.toHaveBeenCalled();
  });

  it('tries again after a load that failed', async () => {
    const where = fresh();
    const load = vi
      .fn<(href: string) => Promise<Module>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue(fakeModule());
    await expect(Loader.loadTodos(where, load, kit)).rejects.toThrow('offline');
    await Promise.resolve();
    await expect(Loader.loadTodos(where, load, kit)).resolves.toBeDefined();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('tries again under a URL of its own, the card’s query kept, as WebKit refuses a failed one (backlog item 646)', async () => {
    const where = fresh();
    const load = vi
      .fn<(href: string) => Promise<Module>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue(fakeModule());
    for (let attempt = 0; attempt < 2; attempt += 1) {
      await expect(Loader.loadTodos(where, load, kit)).rejects.toThrow('offline');
      await Promise.resolve();
    }
    await expect(Loader.loadTodos(where, load, kit)).resolves.toBeDefined();
    expect(load.mock.calls.map(([href]) => href)).toEqual([
      where,
      `${where}&todos_retry=1`,
      `${where}&todos_retry=2`,
    ]);
    // Loaded, every card asking for it is given the same runtime, fetching nothing more.
    await Loader.loadTodos(where, load, kit);
    expect(load).toHaveBeenCalledTimes(3);
  });
});

describe('the module', () => {
  it('carries the card’s version and kit version, and installs once', () => {
    expect(TodoModule.VERSION).toBe(VERSION.CURRENT);
    expect(TodoModule.KIT_VERSION).toBe(KIT_VERSION);
    expect(TodoModule.install(kit())).toBe(TodoModule.install(kit()));
  });

  it('adds its stylesheet to a root once, after the sheets it holds, replacing none', () => {
    const runtime = TodoModule.install(kit());
    const host = document.createElement('div');
    const root = host.attachShadow({ mode: 'open' });
    const own = new CSSStyleSheet();
    root.adoptedStyleSheets = [own];
    runtime.attachStyles(root);
    runtime.attachStyles(root);
    expect(root.adoptedStyleSheets).toEqual([own, runtime.styles.styleSheet]);
  });

  it('takes its stylesheet off a root again, and only its own', () => {
    const runtime = TodoModule.install(kit());
    const root = document.createElement('div').attachShadow({ mode: 'open' });
    const own = new CSSStyleSheet();
    root.adoptedStyleSheets = [own];
    runtime.attachStyles(root);
    runtime.detachStyles(root);
    runtime.detachStyles(root);
    expect(root.adoptedStyleSheets).toEqual([own]);
    runtime.attachStyles(root);
    expect(root.adoptedStyleSheets).toEqual([own, runtime.styles.styleSheet]);
    const styleSheet = vi.spyOn(runtime.styles, 'styleSheet', 'get').mockReturnValue(undefined);
    const bare = document.createElement('div').attachShadow({ mode: 'open' });
    runtime.attachStyles(bare);
    runtime.detachStyles(bare);
    expect(bare.querySelectorAll('style')).toHaveLength(0);
    styleSheet.mockRestore();
  });

  it('falls back to one style element where constructable sheets are missing, as on iOS 15', () => {
    const runtime = TodoModule.install(kit());
    const styleSheet = vi.spyOn(runtime.styles, 'styleSheet', 'get').mockReturnValue(undefined);
    const root = document.createElement('div').attachShadow({ mode: 'open' });
    runtime.attachStyles(root);
    runtime.attachStyles(root);
    expect([...root.querySelectorAll('style')].map((style) => style.textContent)).toEqual([
      runtime.styles.cssText,
    ]);
    styleSheet.mockRestore();
  });

  it('answers its strings in a card language, its base language, else English', () => {
    expect(todoStrings('en').unavailable).toBe('Unavailable');
    expect(todoStrings('zh-TW')).toBe(todoStrings('zh-tw'));
    expect(todoStrings('de-AT')).toBe(todoStrings('de'));
    expect(todoStrings('xx')).toBe(todoStrings('en'));
  });
});

describe('the build', () => {
  it('keeps todos.js through a watch rebuild of the card alone', () => {
    expect(distFiles()).toContain('todos-dev.js');
  });
});

describe('the card asking for todos.js', () => {
  interface Card extends HTMLElement {
    setConfig(config: Record<string, unknown>): void;
  }

  async function configure(config: Record<string, unknown>) {
    await import('../src/calendar-card-pro');
    const load = vi.mocked(Loader.loadTodos);
    load.mockClear();
    load.mockImplementation(() => new Promise(() => {}));
    const card = document.createElement('calendar-card-pro-dev') as Card;
    card.setConfig({ type: 'custom:calendar-card-pro', entities: ['calendar.anna'], ...config });
    const calls = [...load.mock.calls];
    load.mockReset();
    load.mockImplementation(
      (await vi.importActual<typeof Loader>('../src/utils/todos-loader')).loadTodos,
    );
    return calls;
  }

  it('never asks without a valid list', async () => {
    for (const config of [
      {},
      { todo_lists: [] },
      { todo_lists: ['calendar.family'] },
      { todos: { sidebar: 'open' } },
      { overlay: { todo_lists: ['todo.chores'] } },
      { view: 'todos' },
    ]) {
      expect(await configure(config)).toEqual([]);
    }
  });

  it('asks once per configuration with a list, from beside its own module', async () => {
    const calls = await configure({ todo_lists: ['todo.chores'] });
    expect(calls).toHaveLength(1);
    expect(calls[0][0]).toMatch(/\/src\/todos-dev\.js$/);
  });

  it('hands the layouts the leaves of the runtime it loads', async () => {
    const leaves = { grid: () => html`<i>to-dos</i>` };
    await import('../src/calendar-card-pro');
    const load = vi.mocked(Loader.loadTodos);
    load.mockImplementation(() =>
      Promise.resolve({ leaves, attachStyles() {}, strings: () => ({}) } as never),
    );
    const card = document.createElement('calendar-card-pro-dev') as Card;
    card.setConfig({
      type: 'custom:calendar-card-pro',
      entities: ['calendar.anna'],
      todo_lists: ['todo.chores'],
    });
    await Promise.resolve();
    await Promise.resolve();
    expect(todoLeavesOf([{ todos: ['x'] }])).toBe(leaves);
    setTodoLeaves(undefined);
    load.mockReset();
    load.mockImplementation(
      (await vi.importActual<typeof Loader>('../src/utils/todos-loader')).loadTodos,
    );
  });

  it('adopts nothing from a load that lands once the lists are gone', async () => {
    await import('../src/calendar-card-pro');
    const load = vi.mocked(Loader.loadTodos);
    let land: (runtime: never) => void = () => {};
    load.mockImplementation(() => new Promise((resolve) => (land = resolve)));
    const runtime = { leaves: undefined, attachStyles: vi.fn(), strings: () => ({}) };
    const card = document.createElement('calendar-card-pro-dev') as Card;
    const config = { type: 'custom:calendar-card-pro', entities: ['calendar.anna'] };
    card.setConfig({ ...config, todo_lists: ['todo.chores'] });
    document.body.appendChild(card);
    card.setConfig(config);
    land(runtime as never);
    await Promise.resolve();
    await Promise.resolve();
    expect(card.shadowRoot).not.toBeNull();
    expect(runtime.attachStyles).not.toHaveBeenCalled();
    card.remove();
    load.mockReset();
    load.mockImplementation(
      (await vi.importActual<typeof Loader>('../src/utils/todos-loader')).loadTodos,
    );
  });

  it('draws nothing for a load that lands while the card is detached, and draws once back', async () => {
    await import('../src/calendar-card-pro');
    const load = vi.mocked(Loader.loadTodos);
    let land: (runtime: never) => void = () => {};
    load.mockImplementation(() => new Promise((resolve) => (land = resolve)));
    const runtime = { leaves: undefined, attachStyles: vi.fn(), strings: () => ({}) };
    const card = document.createElement('calendar-card-pro-dev') as Card & {
      updateComplete: Promise<unknown>;
      isUpdatePending: boolean;
    };
    card.setConfig({
      type: 'custom:calendar-card-pro',
      entities: ['calendar.anna'],
      todo_lists: ['todo.chores'],
    });
    document.body.appendChild(card);
    await card.updateComplete;
    card.remove();
    land(runtime as never);
    await Promise.resolve();
    await Promise.resolve();
    expect(runtime.attachStyles).not.toHaveBeenCalled();
    expect(card.isUpdatePending).toBe(false);
    document.body.appendChild(card);
    expect(runtime.attachStyles).toHaveBeenCalledWith(card.shadowRoot);
    expect(card.isUpdatePending).toBe(true);
    card.remove();
    load.mockReset();
    load.mockImplementation(
      (await vi.importActual<typeof Loader>('../src/utils/todos-loader')).loadTodos,
    );
  });
});
