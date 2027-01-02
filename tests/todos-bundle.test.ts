/**
 * `todos.js`, the card's third bundle, and how the card reaches it (spec §20.1): the URL beside
 * the card, one load per URL and kit version, the refusal of a mismatched module, the module's
 * own `install` and `attachStyles`, its strings, the build keeping it, and that a card without
 * lists never asks for it.
 */

import { resolve } from 'node:path';

import { css, html, nothing, svg } from 'lit';
import { Directive, directive } from 'lit/directive.js';
import { classMap } from 'lit/directives/class-map.js';
import { repeat } from 'lit/directives/repeat.js';
import { styleMap } from 'lit/directives/style-map.js';
import { describe, expect, it, vi } from 'vitest';

import { distFiles } from '../rollup.config.mjs';
import { kitShape } from './helpers/kit-shape';
import { UI, VERSION } from '../src/config/constants';
import { resolveAvatar } from '../src/rendering/avatar-shape';
import { ChipStrip } from '../src/rendering/chip-strip';
import { choiceStyles, renderChoice } from '../src/rendering/choice-menu';
import { renderDateField, renderTimeField } from '../src/rendering/date-field';
import { fadeEdges, measureEdges } from '../src/rendering/edge-fade';
import { setTodoLeaves, todoLeavesOf } from '../src/rendering/todo-seam';
import * as TodoModule from '../src/todos/index';
import { KIT_VERSION, type TodoModule as Module, type TodoKit } from '../src/todos/kit';
import { todoStrings } from '../src/todos/strings';
import { intlLocales } from '../src/translations/intl-locales';
import { arriveFrom, switchSide } from '../src/utils/switch-motion';
import * as Loader from '../src/utils/todos-loader';
import * as Zone from '../src/utils/zone';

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
  menu: {
    press: vi.fn(),
    closeOnPressOutside: vi.fn(),
    closeMenu: vi.fn(),
    closeMenus: vi.fn(),
    choice: renderChoice,
    choiceStyles,
  },
  dateField: renderDateField,
  timeField: renderTimeField,
  arriveFrom,
  switchSide,
  swipe: {
    distance: UI.SWIPE_MIN_DISTANCE,
    ratio: UI.SWIPE_MIN_SLOPE_RATIO,
    edge: UI.SWIPE_EDGE_GUARD,
  },
  strip: { make: (itemClass) => new ChipStrip(itemClass) },
  fade: { edges: fadeEdges, measure: measureEdges },
  avatarShape: resolveAvatar,
  languageMark: () => '',
  dashboardDirection: () => undefined,
  titleDirection: () => undefined,
  translations: () => ({}) as never,
  todoLanguage: () => undefined,
  keyFingerprint: () => '',
  linkText: () => [],
  linkPlainText: () => [],
  intlLocales,
  zone: Zone,
  formatTime: () => '',
  isolateClockReadings: (text: string) => text,
  dayTime: () => '',
  supportsColorMix: () => true,
  entityColors: () => new Map(),
  label: () => nothing,
  picture: () => html``,
  holdPicture: () => {},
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

const REPO = resolve(__dirname, '..');

/**
 * The kit's contract, by kit version: every declaration `src/todos/kit.ts` holds or reaches
 * through a type of this repository's own, as the type checker reads it (`helpers/kit-shape.ts`).
 * A change to it is a new kit version, so that a card and a `todos.js` built on either side of it
 * refuse each other rather than one calling what the other lacks (backlog item 675): raise
 * `KIT_VERSION` and add its entry here.
 *
 * An entry holds the readings of its contract, each the hash a reader of it produced, and a
 * reading is only ever appended: a written one never changes, so that a contract that changed
 * under a version cannot be hidden by rewriting its entry (backlog item 677). A new reading is
 * for a new reader, not a new contract: the TypeScript the repository builds with, or a change to
 * how `helpers/kit-shape.ts` reads. `node scripts/kit-shape.mjs <base>` reads the contract of an
 * earlier commit with the reader in this tree, so that the two can be compared and the new
 * reading recorded as one of the same contract. A reading no reader produces any more stays as
 * the record of what it was.
 */
const KIT_SHAPES: Readonly<Record<number, readonly string[]>> = {
  32: ['6264cb4f2989ec10'],
  // The printer's text, declaration trees, and the trees with resolved references and inference.
  // The kit was the same at v7.0.0-beta.1 under all three readers.
  33: ['7cc1514290b720f8', 'a8dc05c10cbdf44b', '0360c7ebf625b90c'],
  // Today's Overdue disclosure strings (backlog item 595).
  34: ['e06395333ea0e694'],
  // The to-do strings arrive in the card's language file, handed over unread (backlog item 686).
  35: ['56201a0f69b83556'],
  // A card's add-row drafts are kept by a token the overlay's frame shares (RV1 finding 60).
  36: ['5ca89c7d3c9003ee'],
  // The to-do Details renderer places the shell's exit after its focus heading.
  37: ['684a1f5918d364e0'],
  // Contents arrive as one block, without an outgoing copy (backlog item 704).
  38: ['b78b4a6e80e12820'],
  // The host hands over the home's weekend, which the date menu's This Weekend reads (RV2 11).
  39: ['2ff6e9daf0706dbe'],
  // To-dos destinations can arrive along the vertical axis (backlog item 712).
  40: ['fa05f15753d62e73'],
  // The sidebar uses the calendar pager's touch thresholds (backlog item 710).
  41: ['8c08a4c953c88b83'],
  // Scheduled's and Completed's section strings (backlog item 720).
  42: ['1c3b6b47312260fd'],
  // Grid opens a search pick's Day Panel from what holds the to-do on its day.
  43: ['83765d62a357657b'],
  // The Day Panel owns the live region for check-offs made in it.
  44: ['41cf76b541122b96'],
  // The dock and rail share a resize controller, and Full Size inherits the opener's width.
  45: ['e83394dbea1323ae'],
  46: ['903da285e19b9c3c'],
  47: ['05fa2ac960c5249a'],
  // Linked list colors follow their opener's calendar templates.
  48: ['559f3f6aac3dc460'],
  // The card's language file carries the group-source string (backlog item 735).
  49: ['02b7c5883dbe33de'],
  // The language file carries the strings of editing a to-do in place (backlog item 755).
  50: ['b734fe1d6e867b34'],
  // The card's clock-reading layout, so a to-do's 12-hour time reads whole beside right-to-left
  // words as an event's does.
  51: ['ff6e19f343efa533'],
  // A list may hide while empty, and the card asks which lists do for its lanes (#1365).
  52: ['fc16e2221178df9e'],
  // Calendar-day leaves read the layout's label switch and the dashboard's direction.
  53: ['2b52a512670ccffc'],
  54: ['6e67547dcb64b3e1'],
  // v7.1's: the card's language file no longer carries the group-source string. Kept as history;
  // v7.2 still carries it, for a shared space's From line.
  55: ['432157882c6dffb5'],
  // Lists take the look of the identity they belong to, and the card hands over its identities.
  56: ['7ed41cb3e0157951'],
  // The card hands over whom its to-dos can be assigned to (backlog item 817).
  57: ['455f6782d4d50782'],
  // The card's language file carries the filter button's name while its chips scroll.
  58: ['24ac30d4c3ca4f12'],
  // The card hands over whose to-dos its filter shows, Only's among them (backlog item 823).
  59: ['797491ce35d8da77'],
  // The roster names each person, her picture and whose a person's list is, and the kit draws
  // pictures as the card does (backlog item 817).
  60: ['537db12e1db99bbf'],
  // The resolved `todos.priority` may be unset, for priority to follow assigning (backlog item 817).
  61: ['3f79432b4614e451'],
  // v7.2 merged with v7.1's 100: the hover pill's lane room joins v7.2's identity kit.
  62: ['a03f9ef0501ecd7f'],
  // Every profile is in the roster, by its id, with its avatar; the card hands over its profiles
  // with the lists under each, and each one's avatar size (backlog item 821).
  63: ['19418c6bf91f5cc0'],
  // The to-do strings gain the details' List row, Which list?, an assignee's None, not assigned
  // in a row's words, and the warning a move loses its assignee and priority (DESIGN §3, §4).
  64: ['728cd379be72b834'],
  // The to-do strings gain "Add to-do", the add row's and the add form's title field, which the
  // chrome hands the card for +'s name (backlog item 836).
  65: ['04530b648dc1344c'],
  // The menu gains the one dropdown every popover choice opens and its look, and a menu its
  // alignment to its button's end (backlog item 843).
  66: ['51d23441765bda94'],
  // A choice may take several options, its menu staying open between them, an option that closes
  // it, and a tooltip on its button: Assigned to takes any number of profiles (backlog item 849).
  67: ['6a00763c252f43d8'],
  // A merged duplicate carries each calendar's own copy, which its details open, and the card's
  // strings gain the add form's words for a new event on several calendars (backlog item 861).
  68: ['91122388d3555bda'],
  // v7.2 takes v7.1's Wide Month track for the to-do leaves (kit 101, backlog item 830) beside its
  // own contract at 68.
  69: ['0259525539dcf5ea'],
  // The card's strings gain the filter's Profiles heading and its disclosure's name (A23).
  70: ['130a852540ab5d59'],
  // A search result carries who it is for, as its row draws them: an event's profiles, a to-do's
  // assignees or its list's profile; the host says whether the layout on screen shows labels (A43).
  71: ['3213f196494e5b5f'],
  // The card's one holder of avatar pictures, which the to-dos hold theirs with; an avatar names
  // the person it draws, held as theirs until Home Assistant gives them another (backlog item 850).
  72: ['2e611f73de091c87'],
  // The card's time-zone layer, so to-dos read days in the card's zone (backlog item 900).
  73: ['858d72c6ee424583'],
  // The List Switcher: the block shown alone, held by the card, its row's strip, and what an avatar
  // as written draws (backlog item 904).
  74: ['f59494a178ca5df9'],
  // To-do forms and inline rows use the card's date field and picker.
  75: ['6dfa0a861f56e434'],
  76: ['395d06225205c34f'],
  // Grid shows the to-do an add form is adding (`TodoPopoverSession.preview`), titled "New to-do"
  // until it has one (backlog item 930).
  77: ['43f866b2d229ee8c'],
  // A due's day and time come from the card's own words for an event's (backlog item 932).
  78: ['8678bb1dc7d9c622'],
  // A press on Grid drags a to-do to another due date (backlog item 1129).
  79: ['466e4c3dfcf3005a'],
  // A to-do's due time is chosen in the card's own time picker (backlog item 1139).
  80: ['903cf8ae6ceae3eb'],
  // Grid lays its timed to-dos out among its events (backlog item 1160).
  81: ['2c01a7fddbe3d14c'],
  // Where a day is narrow, its to-dos leave its events' titles their room (backlog item 1160).
  82: ['71b9c1a7801d40d2'],
  // v7.1 patch kits start at 100 so they never collide with v7.2.
  100: ['d338b5442bc21ab0'],
  // Wide Month tells the to-do leaves which timed track it yielded (backlog item 830).
  101: ['b7b0c1772895e098'],
  // v8.0 kits start at 200 so they never collide with v7.3's.
  // A picture can be read as decoration and keep its words for where it fails (backlog item 783).
  200: ['2a779b8ed3459228'],
  // The card's strings, which the kit hands over, say what the filter hides (backlog item 782).
  201: ['b4b1d77cba7836f7'],
  // The to-do surfaces fade through the card's one fade, and the strip marks no sides of its own
  // (backlog item 765).
  202: ['bb70b43654bd1a16'],
  // A row says which day of its trip it is (backlog item 771).
  203: ['0707f57d85143e54'],
  // The card's strings, which the kit hands over, name what opens a day (backlog item 772).
  204: ['dc65be8f2e8df79d'],
  // A short month grid's busy days end their last to-do's line with "+N", and the card's strings say
  // how many of what it counts have ended (backlog item 775).
  205: ['483beb7c4ccdf782'],
  // A to-do is a snippet of a Summary's day, and the strings count what has ended (backlog item
  // 769).
  206: ['4a831e0a5ce79ace'],
  // The Day List beside a small month brings words of its own (backlog item 775).
  207: ['05202fd20e4c5017'],
  // The card's strings name the modes, and the mode menu is a kind of menu (backlog item 763).
  208: ['a28968f43260cf66'],
  // The strings name Agenda's Summary for the mode menu (backlog item 769).
  209: ['996aa80bc6fda1de'],
  // A day's rows may be drawn in runs, one in each of List's columns it goes through, the leaves say
  // what a row draws, and the card's strings gain the words for that (backlog item 768).
  210: ['e45e6136e4e9ab85'],
  // The lists the filter hides are the filter's own choices, no longer a to-do choice.
  211: ['ceb374976b23d448'],
  // An event says whether the card keeps its title to itself (backlog item 769).
  212: ['421c37d84d269464'],
  // The card says when the page the calendar was asked for is loaded (backlog item 938).
  213: ['a5994a43ab7c30b5'],
  // The strings name the menu's switch for List's columns (backlog item 768).
  214: ['425408d5b925b297'],
  // An event over several days stands once in Agenda's Summary, and says where (backlog item 769).
  215: ['aeb7eaedc85fec6b'],
  // A day's date stays whole over the lanes that scroll under it (backlog item 773).
  216: ['cc206bcb281312ac'],
  // The calendar on screen can be a year (backlog item 777).
  217: ['8f49da7c76313f7c'],
  // The card's words for a year as a list of dates (backlog item 780).
  218: ['759ea26bfac0dace'],
  // Grid's to-dos leave out what their lane's header shows, and the lists say whether a lane
  // still waits for one (backlog item 773).
  219: ['63c1338c3b26a2f1'],
  // One day's lanes divide Grid's all-day band, and count their own overdue to-dos (backlog item 773).
  220: ['59960c387809866b'],
  // A month day's to-dos say which lines they hold, and count a tinted day without a name (item 781).
  221: ['e10beef1829dcf32'],
  // The Day List's end has no line of its own (backlog item 776), and the card's strings say what the
  // filter hides at full size (787).
  222: ['95d138c80916e9df'],
  // The card's strings name Year's months side by side (backlog item 779), and Grid's to-dos hold the
  // last row of a short band, beside its count (changed default 32).
  223: ['72811c0941e4348a'],
  // The card's words for the button that folds a small month to one week, and shows it whole.
  224: ['f37af0ae95bdd0ae'],
  // Its words where those are a card's own number of weeks, and a fade that covers no more than what is
  // seen of the next row.
  225: ['9562ad8e74f5693b'],
  // Grid's band has "+N more" on a row of its own again, so no to-do stands beside it (backlog item 969).
  228: ['f39ac327b59836fe'],
  // A narrow day's to-dos say their titles and whose they are, and a fade may end short at the
  // inline end as at the start (backlog item 784).
  229: ['1a128d9d8eb8969f'],
  // A sidebar that goes from under focus says so (`TodoSurfaceHandle.dispose`), and the picker is told
  // whether a key opens it (`TodoHost.openDatePicker`, backlog item 784). Who has no lane of their own
  // on this device, a lane of theirs for the rest, and how many of a day's to-dos have a date alone (970).
  // A write asks the card to judge the viewer's conditions before it reads whom it goes to, and an add
  // reads its fields again as it goes (953); a list that failed is asked for again on its own (942).
  250: ['fcf9e2283d8a8231'],
  // The words of the keyboard's own controls, and the role of a named area that scrolls (784).
  251: ['5b33bed327363d37'],
  252: ['0884f275aee7fc24'],
  // The line under List in Columns in the mode menu (backlog item 990).
  253: ['51ea2add18da7b16'],
  // A date field takes the date format someone wrote in their profile (backlog item 921).
  254: ['b7f831506edd62f7'],
  // How far List's endless columns looked for events, at either end (backlog item 989).
  255: ['3fe21e7495f53662'],
  // The fade writes the ground on a box around its region too, for a button beside it (backlog item 1015).
  256: ['4d3d71028f7a6a38'],
  // The word for the calendars a new event did go to, once its add form was left behind.
  257: ['902e84bbe60b0dcf'],
  // Column List's name and line, where List in Columns had them.
  258: ['264515eb05e893ed'],
  // A row's notes with their web addresses found, a word of them unchanged.
  259: ['78dbd2c9db3c0953'],
  // What a fade cuts at its end, and how far it reaches beside a focus ring.
  260: ['3d3340896d114766'],
  // The text scale of a to-do that begins a List day, which its date is level with.
  261: ['e9e0024d67060122'],
  // Grid's "+N more" can count events that are over, with no row kept for it (backlog item 1035).
  262: ['a366e165ba238dc0'],
  // Whether a day's titles scroll, by the configuration its event rows are drawn with (1038).
  263: ['a4e6cc4e79e97c6a'],
  // Whether Grid's timed titles scroll, for its to-dos' markers (backlog item 1041).
  265: ['80d5c1041d464249'],
  // Two more words of the card's own, and how long the fade is at either end of Grid's hours (backlog
  // item 1051). 266 was held for another branch.
  267: ['ef5ea947ce9f4946'],
  // A to-do is dragged on Grid, and the message about a drop may undo it (backlog item 1129).
  268: ['d7027fad83935cc8'],
  // A due's time and Pick a Time… open the card's time picker (`TodoHost.openTimePicker`, backlog
  // item 1139).
  269: ['e0e579d5262e88cb'],
  // What lies beside those in view without being scrolled past, as Grid's days do (backlog item 1119).
  270: ['bbe4d7fce9962510'],
  // Grid lays its timed to-dos out among its events (backlog item 1160).
  271: ['1e1b354f314eddba'],
};

describe('the kit version', () => {
  it('is raised with every change to the kit’s contract, each version’s shape its own', () => {
    const shape = kitShape(REPO);
    expect(
      KIT_SHAPES[KIT_VERSION],
      `The kit's contract reads ${shape} under KIT_VERSION ${KIT_VERSION}. If it changed, raise ` +
        'KIT_VERSION and add its entry to KIT_SHAPES. If it did not, and only how it is read ' +
        'did (TypeScript, or helpers/kit-shape.ts), read the commit before with `node ' +
        'scripts/kit-shape.mjs <base>`: where that reads the same, append this reading to the ' +
        'version’s entry. Never change a reading already written.',
    ).toContain(shape);
    const shapes = Object.values(KIT_SHAPES).flat();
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

  it('answers its strings in a card language, else English, as the card does', () => {
    expect(todoStrings('en').unavailable).toBe('Unavailable');
    expect(todoStrings('zh-TW')).toBe(todoStrings('zh-tw'));
    expect(todoStrings('de-AT')).toBe(todoStrings('en'));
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
