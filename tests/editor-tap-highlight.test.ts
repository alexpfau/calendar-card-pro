/**
 * The editor's own controls on a touch screen: no gray tap highlight on top of their own press.
 *
 * A phone paints the browser's gray tap highlight on whatever a finger lands on, and the card
 * turns it off for its own controls and gives each one a press of its own (`tap-highlight.test.ts`).
 * The editor drew a wash on a few controls and left the highlight on, so a press showed both on
 * those and only the gray on the rest. This test holds the editor to the same two rules:
 *
 * 1. No press on anything the editor draws is highlighted in a color, in either engine's choice
 *    of element (Chromium follows the hand cursor, WebKit on iOS follows what answers a click).
 * 2. Every control the editor draws itself, on every page it can open, answers a press with
 *    exactly one wash. Home Assistant's own elements (`ha-form`, its selectors) are out of
 *    reach: they answer for themselves.
 *
 * `-webkit-tap-highlight-color` and `:active` are neither of them something happy-dom computes,
 * so both are read from the stylesheet as written and the press is modeled the way
 * `tap-highlight.test.ts` models it, a data attribute standing in for `:active`.
 */
import { afterAll, afterEach, describe, expect, it } from 'vitest';

import { type Declaration, declarations } from './helpers/css-declarations';
import {
  changeField,
  fakeHass,
  goEntry,
  goOverview,
  goPage,
  keysOf,
  mountEditor,
  unfoldAll,
} from './helpers/editor-host';
import * as Config from '../src/config/config';
import styles from '../src/rendering/editor/styles';
import { WORKSPACES } from '../src/rendering/editor/workspace';

/**
 * Every element listening for a click, as WebKit on iOS reads it to choose what a tap highlights.
 * Recorded from here on, before the editor draws anything; Lit binds `@click` through this method,
 * on the prototype happy-dom's elements inherit it from.
 */
const CLICK_LISTENERS = new WeakMap<EventTarget, number>();
const CLICK_EVENTS = new Set(['click', 'mousedown', 'mouseup']);
let LISTENING: { addEventListener: EventTarget['addEventListener'] } =
  document.createElement('div');
while (!Object.prototype.hasOwnProperty.call(LISTENING, 'addEventListener')) {
  LISTENING = Object.getPrototypeOf(LISTENING);
}
const TARGET = LISTENING as EventTarget;
const nativeAdd = TARGET.addEventListener;
const nativeRemove = TARGET.removeEventListener;
TARGET.addEventListener = function (this: EventTarget, type: string, ...rest) {
  if (CLICK_EVENTS.has(type) && rest[0]) {
    CLICK_LISTENERS.set(this, (CLICK_LISTENERS.get(this) ?? 0) + 1);
  }
  return nativeAdd.call(this, type, ...rest);
} as EventTarget['addEventListener'];
TARGET.removeEventListener = function (this: EventTarget, type: string, ...rest) {
  if (CLICK_EVENTS.has(type) && rest[0]) {
    CLICK_LISTENERS.set(this, Math.max(0, (CLICK_LISTENERS.get(this) ?? 0) - 1));
  }
  return nativeRemove.call(this, type, ...rest);
} as EventTarget['removeEventListener'];
afterAll(() => {
  TARGET.addEventListener = nativeAdd;
  TARGET.removeEventListener = nativeRemove;
});

afterEach(() => {
  document.body.innerHTML = '';
  localStorage.clear();
});

/** The editor's own stylesheet, as written. */
const SHEET = styles.cssText;

/**
 * The rules of a stylesheet's text that set the tap highlight, in source order.
 *
 * @param cssText - The stylesheet
 * @returns Each rule's selectors and the value it sets
 */
function highlightRules(cssText: string): Array<{ selectors: string[]; value: string }> {
  return [...cssText.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}@;]+)\{([^{}]*)\}/g)].flatMap(
    ([, prelude, body]) => {
      const value = /-webkit-tap-highlight-color\s*:\s*([^;]+)/.exec(body)?.[1].trim();
      return value ? [{ selectors: prelude.split(',').map((part) => part.trim()), value }] : [];
    },
  );
}

const HIGHLIGHT_RULES = highlightRules(SHEET);

/** Whether an element matches a selector, a selector happy-dom cannot parse matching nothing. */
function matches(element: Element, selector: string): boolean {
  try {
    return element.matches(selector);
  } catch {
    return false;
  }
}

/** The element's parent in the flat tree: its slot, its parent, or its shadow root's host. */
function flatParent(element: Element): Element | null {
  const parent = element.assignedSlot ?? element.parentElement;
  if (parent) return parent;
  const root = element.parentNode;
  return root instanceof ShadowRoot ? root.host : null;
}

const cursorOf = (element: Element) => getComputedStyle(element).cursor;

/**
 * The element Chromium highlights for a press on `target`: the nearest element that sets a
 * cursor, if that is a hand, and then each parent while it still shows one.
 *
 * @param target - The element under the finger
 * @returns The highlighted element, or null
 */
function highlighted(target: Element): Element | null {
  let element: Element | null = target;
  while (element && cursorOf(element) === 'auto') element = flatParent(element);
  if (!element || cursorOf(element) !== 'pointer') return null;
  for (let parent = flatParent(element); parent && cursorOf(parent) === 'pointer';) {
    element = parent;
    parent = flatParent(parent);
  }
  return element;
}

/** What WebKit treats as answering a click without a listener of its own. */
const CLICKABLE = 'a[href], button, input, select, textarea, label, summary';

/**
 * The element WebKit on iOS highlights for a press on `target`: the nearest one, itself
 * included, that answers a click, as a control does or by listening for one.
 *
 * @param target - The element under the finger
 * @returns The highlighted element, or null
 */
function highlightedOnIos(target: Element): Element | null {
  for (let at: Element | null = target; at; at = flatParent(at)) {
    if (matches(at, CLICKABLE) || (CLICK_LISTENERS.get(at) ?? 0) > 0) return at;
  }
  return null;
}

const ENGINES: ReadonlyArray<readonly [string, (target: Element) => Element | null]> = [
  ['Chromium', highlighted],
  ['WebKit on iOS', highlightedOnIos],
];

/**
 * Whether a rule's selector matches an element from inside its own shadow root, as `:host` does.
 */
function matchesAsHost(element: Element, selector: string): boolean {
  if (selector === ':host') return true;
  const inner = /^:host\((.+)\)$/.exec(selector)?.[1];
  return inner !== undefined && matches(element, inner);
}

/**
 * The tap highlight color an element takes: at each element up the flat tree, what the
 * editor's stylesheet gives it, else what it gives the editor as a host. Above the editor it is
 * the page's, the browser's gray unless Home Assistant sets one.
 *
 * @param element - Any element the editor draws
 * @param editor - The editor
 * @returns The color as written, or `the page's`
 */
function highlightColor(element: Element, editor: Element): string {
  for (let at: Element | null = element; at; at = flatParent(at)) {
    const root = at.getRootNode();
    const rules = HIGHLIGHT_RULES.filter((rule) =>
      rule.selectors.some((sel) =>
        root instanceof ShadowRoot && root.host === editor
          ? matches(at!, sel)
          : at === editor && matchesAsHost(at, sel),
      ),
    );
    if (rules.length) return rules[rules.length - 1].value;
  }
  return "the page's";
}

/** An element, as a failure names it. */
const named = (element: Element) =>
  `${element.tagName.toLowerCase()}${element.classList.length ? `.${[...element.classList].join('.')}` : ''}`;

/** Every element below `root`, through every shadow root in it. */
function deepElements(root: ParentNode): Element[] {
  return [...root.querySelectorAll('*')].flatMap((element) => [
    element,
    ...(element.shadowRoot ? deepElements(element.shadowRoot) : []),
  ]);
}

/**
 * Every press on an element below the editor that either engine highlights, and the ones it
 * would highlight in a color. Home Assistant's own elements are not the editor's to color, so a
 * press inside one is read at the element the engine picks, and one that lands outside the
 * editor's own shadow root is left out.
 *
 * @param editor - The editor
 * @returns How many presses each engine highlights, and every colored highlight
 */
function presses(editor: Element): { pressed: Record<string, number>; colored: string[] } {
  const pressed: Record<string, number> = {};
  const colored = new Set<string>();
  for (const element of deepElements(editor.shadowRoot!)) {
    for (const [engine, highlight] of ENGINES) {
      const node = highlight(element);
      if (!node || node.getRootNode() !== editor.shadowRoot) continue;
      pressed[engine] = (pressed[engine] ?? 0) + 1;
      const color = highlightColor(node, editor);
      if (color !== 'transparent') colored.add(`${engine}: ${named(node)} (${color})`);
    }
  }
  return { pressed, colored: [...colored] };
}

/**
 * What a control is: a native one, or an element whose role makes it one. A field that takes
 * text, a select and a checkbox are left out below: each answers a press with what the browser
 * draws for it.
 */
const CONTROL = [
  'button',
  'a[href]',
  'input',
  'select',
  'textarea',
  'summary',
  ...['button', 'link', 'checkbox', 'switch', 'tab', 'radio', 'option'].map(
    (role) => `[role="${role}"]`,
  ),
  ...['menuitem', 'menuitemcheckbox', 'menuitemradio'].map((role) => `[role="${role}"]`),
].join(', ');
const ANSWERS_ITSELF =
  'input:not([type="button"], [type="submit"], [type="reset"], [type="image"]), select, textarea';
const OUT_OF_REACH = '[hidden], [inert], [aria-hidden="true"]';

/** The attribute that stands in for `:active` below. */
const PRESSED = 'data-test-pressed';
const ACTIVE = /:active\b/;

/** A declaration that draws something a reader sees, rather than taking it away. */
const PAINTS =
  /^(background(-color|-image)?|box-shadow|color|opacity|text-decoration(-line)?|outline(-color)?|border(-color)?|filter|transform)$|^--.*(wash|press)/;
const DRAWS_NOTHING = /^(none|0|0px|transparent|initial|inherit|unset)$/;

/** At-rules a current touch screen does not read: a real pointer's hover and forced colors. */
const NOT_ON_TOUCH = /\(hover: ?hover\)|forced-colors|^@supports not\b/;

/**
 * Every selector of the editor's stylesheet that paints a press a touch screen sees. A `:not()`
 * with a list is written as a chain of them, and `:not(:disabled)` is left out, because
 * happy-dom matches a selector holding both of those and the pressed attribute whether or not
 * the attribute is there. The survey skips a disabled control before it asks.
 */
const PRESS_SELECTORS = (() => {
  const selectors = new Set<string>();
  for (const d of declarations(SHEET) as Declaration[]) {
    if (!PAINTS.test(d.property) || DRAWS_NOTHING.test(d.value)) continue;
    if (d.at.some((prelude) => NOT_ON_TOUCH.test(prelude))) continue;
    for (const selector of d.selectors) {
      if (!ACTIVE.test(selector)) continue;
      selectors.add(
        selector
          .replace(new RegExp(ACTIVE.source, 'g'), `[${PRESSED}]`)
          .replace(/::?(before|after)$/, '')
          .replace(/:not\(:disabled\)/g, '')
          .replace(/:not\(([^()]+)\)/g, (_all, list: string) =>
            list
              .split(',')
              .map((part) => `:not(${part.trim()})`)
              .join(''),
          ),
      );
    }
  }
  return [...selectors];
})();

/**
 * What a press on a control draws: marks it and every element around it as pressed, as
 * `:active` does, then collects each element a press rule now paints, the control, one around it
 * or one inside it, which it did not paint before.
 *
 * @param control - A control the editor draws
 * @returns The elements the press paints
 */
function pressAnswers(control: Element): Element[] {
  const chain: Element[] = [];
  for (let at: Element | null = control; at; at = at.parentElement) chain.push(at);
  const candidates = [...chain, ...control.querySelectorAll('*')];
  const before = PRESS_SELECTORS.map((selector) => candidates.filter((c) => matches(c, selector)));
  for (const element of chain) element.setAttribute(PRESSED, '');
  try {
    const painted = new Set<Element>();
    PRESS_SELECTORS.forEach((selector, at) => {
      for (const c of candidates)
        if (!before[at].includes(c) && matches(c, selector)) painted.add(c);
    });
    return [...painted];
  } finally {
    for (const element of chain) element.removeAttribute(PRESSED);
  }
}

/** What one survey of a place found. */
interface Found {
  controls: number;
  names: Set<string>;
  silent: Set<string>;
  doubled: Set<string>;
  pressed: Record<string, number>;
  colored: Set<string>;
}

/**
 * Every control the editor draws on its open place, a finger can reach and that does not answer
 * a press itself, and the ones of them a press draws nothing on, or draws on more than once.
 *
 * @param editor - The editor
 * @param found - The tally to add to
 */
function survey(editor: Element, found: Found): void {
  const root = editor.shadowRoot!;
  for (const element of [...root.querySelectorAll('*')]) {
    if (!element.matches(CONTROL) || element.matches(ANSWERS_ITSELF)) continue;
    if (element.matches(':disabled, [aria-disabled="true"]') || element.closest(OUT_OF_REACH)) {
      continue;
    }
    const style = getComputedStyle(element);
    if (style.display === 'none' || style.visibility === 'hidden') continue;
    if (style.pointerEvents === 'none') continue;
    found.controls += 1;
    found.names.add(named(element));
    const painted = pressAnswers(element);
    if (!painted.length) found.silent.add(named(element));
    if (painted.length > 1) {
      found.doubled.add(`${named(element)}: ${painted.map(named).join(', ')}`);
    }
  }
  const { pressed, colored } = presses(editor);
  for (const [engine, count] of Object.entries(pressed)) {
    found.pressed[engine] = (found.pressed[engine] ?? 0) + count;
  }
  for (const color of colored) found.colored.add(color);
}

const fresh = (): Found => ({
  controls: 0,
  names: new Set(),
  silent: new Set(),
  doubled: new Set(),
  pressed: {},
  colored: new Set(),
});

/** Every page the editor opens from its overview, as the overview lists them. */
const navPages = (editor: Element): string[] =>
  [...editor.shadowRoot!.querySelectorAll('[data-focus^="nav:"]')].map((row) =>
    row.getAttribute('data-focus')!.slice('nav:'.length),
  );

/**
 * Surveys the overview, every Whole Card page and every entry's page of a card, and a layout's
 * topic pages.
 *
 * @param found - The tally to add to
 * @param layouts - The layouts whose topic pages are visited
 */
async function surveyCard(found: Found, layouts: readonly string[]): Promise<void> {
  const editor = await mountEditor(
    {
      config_version: Config.CURRENT_CONFIG_VERSION,
      entities: [
        { entity: 'calendar.anna', color: 'teal' },
        { entity: 'calendar.ben' },
        { entity: 'calendar.ben', name: 'Ben, again' },
      ],
      toolbar: { buttons: [{ label: 'Open the calendar' }] },
    },
    { hass: fakeHass(), every: true },
  );
  await new Promise((resolve) => setTimeout(resolve));
  await goOverview(editor);
  await unfoldAll(editor);
  survey(editor, found);
  for (const page of navPages(editor)) {
    await goPage(editor, page);
    await unfoldAll(editor);
    survey(editor, found);
  }
  for (const key of keysOf(editor, 'entry')) {
    await goEntry(editor, key);
    await unfoldAll(editor);
    survey(editor, found);
  }
  for (const layout of layouts) {
    await changeField(editor, 'view', layout).catch(() => undefined);
    await goOverview(editor);
    survey(editor, found);
  }
}

describe('the editor on a touch screen', () => {
  it('knows every layout it can be drawn for', () => {
    expect(WORKSPACES.length).toBeGreaterThan(2);
  });

  it('draws no tap highlight color on anything it draws', async () => {
    const found = fresh();
    await surveyCard(found, []);
    expect(found.pressed['Chromium']).toBeGreaterThan(100);
    expect(found.pressed['WebKit on iOS']).toBeGreaterThan(100);
    expect([...found.colored]).toEqual([]);
  });

  it('gives every control it draws one press of its own', async () => {
    const found = fresh();
    await surveyCard(found, []);
    expect(found.controls).toBeGreaterThan(40);
    expect([...found.names].length).toBeGreaterThan(10);
    expect([...found.silent]).toEqual([]);
    expect([...found.doubled]).toEqual([]);
  });

  it('reads press rules from the stylesheet, so an empty one cannot pass', () => {
    expect(PRESS_SELECTORS.length).toBeGreaterThan(5);
    expect(HIGHLIGHT_RULES.length).toBeGreaterThan(0);
  });
});
