/**
 * The editor's own controls on a touch screen: no gray tap highlight on top of their own press.
 *
 * A phone paints the browser's gray tap highlight on whatever a finger lands on, and the card
 * turns it off for its own controls and gives each one a press of its own (`tap-highlight.test.ts`).
 * The editor drew a wash on a few controls and left the highlight on, so a press showed both on
 * those and only the gray on the rest. This test holds the editor to the same rules:
 *
 * 1. No press on anything the editor draws is highlighted in a color, in either engine's choice
 *    of element (Chromium follows the hand cursor, WebKit on iOS follows what answers a click).
 *    The property inherits across shadow roots, and nothing above the editor turns it off for
 *    Home Assistant's own elements, so it is set on the editor's own elements and handed back to
 *    the page's value on `ha-form` and the conditions editor.
 * 2. Every control the editor draws itself, on every page it can open, in every layout's
 *    workspace, and in the preferences menu and Quick Setup, answers a press with exactly one
 *    wash. A control a native radio sits invisibly inside counts through its visible label.
 *    Home Assistant's own elements (`ha-form`, its selectors) are out of reach: they answer for
 *    themselves.
 * 3. Where a control answers hover and press both, the press is the fill that paints: the
 *    hover rule's specificity is matched, and the press rule comes after it.
 * 4. A press never dims a link's text, or its focus ring with it, and its wash is weak enough
 *    that the text keeps its contrast against the pressed background.
 *
 * `-webkit-tap-highlight-color` and `:active` are neither of them something happy-dom computes,
 * so both are read from the stylesheet as written and the press is modeled the way
 * `tap-highlight.test.ts` models it, a data attribute standing in for `:active`.
 */
import { afterAll, afterEach, describe, expect, it } from 'vitest';

import { type Declaration, declarations } from './helpers/css-declarations';
import {
  changeField,
  editLayout,
  fakeHass,
  goEntry,
  goOverview,
  goPage,
  keysOf,
  mountEditor,
  prefItem,
  unfoldAll,
} from './helpers/editor-host';
import * as Config from '../src/config/config';
import { VIEWS } from '../src/config/views';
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
    if (rules.length) {
      const value = rules[rules.length - 1].value;
      // `initial` hands the element back to the browser, as the page would have it.
      return value === 'initial' ? "the page's" : value;
    }
  }
  return "the page's";
}

/** An element, as a failure names it; one in the toolbar's button list says so. */
const named = (element: Element) =>
  `${element.closest('.button-list') ? 'toolbar ' : ''}${element.tagName.toLowerCase()}${element.classList.length ? `.${[...element.classList].join('.')}` : ''}`;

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
/**
 * The labels a native radio or checkbox sits invisibly inside: the label is what a finger lands
 * on and what the reader sees, so it is the control.
 */
const LABEL_CONTROL =
  'label.chip-choice, label.display-choice, label.color-row, label.color-swatch';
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

type Specificity = [number, number, number];

/** Split a selector list at its top-level commas. */
function splitList(list: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < list.length; i += 1) {
    const char = list[i];
    if (char === '(' || char === '[') depth += 1;
    else if (char === ')' || char === ']') depth -= 1;
    else if (char === ',' && depth === 0) {
      parts.push(list.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(list.slice(start).trim());
  return parts.filter((part) => part !== '');
}

/** Order two tuples the way the cascade does, most significant entry first. */
function compare(a: readonly number[], b: readonly number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const difference = (a[i] ?? 0) - (b[i] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

/**
 * Selectors Level 4 specificity for the shapes this stylesheet uses: `:is()`, `:not()` and
 * `:has()` count their most specific argument, `:where()` counts nothing.
 *
 * @param selector - One complex selector
 * @returns Its specificity
 */
function specificity(selector: string): Specificity {
  const result: Specificity = [0, 0, 0];
  const most = (list: string): Specificity =>
    splitList(list)
      .map(specificity)
      .reduce<Specificity>((best, next) => (compare(next, best) > 0 ? next : best), [0, 0, 0]);
  let i = 0;
  const name = (): string => {
    const match = /^-?[\w-]+/.exec(selector.slice(i));
    i += match ? match[0].length : 0;
    return match ? match[0].toLowerCase() : '';
  };
  const args = (): string | undefined => {
    if (selector[i] !== '(') return undefined;
    const start = i + 1;
    let depth = 0;
    for (; i < selector.length; i += 1) {
      if (selector[i] === '(') depth += 1;
      else if (selector[i] === ')' && (depth -= 1) === 0) break;
    }
    i += 1;
    return selector.slice(start, i - 1);
  };
  while (i < selector.length) {
    const char = selector[i];
    if (char === '#') {
      i += 1;
      name();
      result[0] += 1;
    } else if (char === '.') {
      i += 1;
      name();
      result[1] += 1;
    } else if (char === '[') {
      i = selector.indexOf(']', i) + 1;
      result[1] += 1;
    } else if (char === ':' && selector[i + 1] === ':') {
      i += 2;
      name();
      args();
      result[2] += 1;
    } else if (char === ':') {
      i += 1;
      const pseudo = name();
      const inner = args();
      if (pseudo === 'where') continue;
      if (['before', 'after'].includes(pseudo)) result[2] += 1;
      else if (['is', 'not', 'has'].includes(pseudo) && inner !== undefined) {
        const [a, b, c] = most(inner);
        result[0] += a;
        result[1] += b;
        result[2] += c;
      } else result[1] += 1;
    } else if (/[A-Za-z_]/.test(char)) {
      name();
      result[2] += 1;
    } else {
      i += 1;
    }
  }
  return result;
}

/** The attribute that stands in for `:hover` below. */
const HOVERED = 'data-test-hovered';
const FILL = /^background(-color|-image)?$/;
/** At-rules that change what a rule paints for a reader a press never reaches. */
const NOT_A_FILL_CASCADE = /forced-colors|^@supports not\b/;

/** One fill the stylesheet paints on hover, on press, or always. */
interface Fill {
  selector: string;
  model: string;
  specificity: Specificity;
  index: number;
  hover: boolean;
  press: boolean;
}

/**
 * Every background the stylesheet sets, with the selector as happy-dom can match it, `:hover`
 * and `:active` standing in as attributes. A rule for a pseudo-element paints another element
 * and is left out.
 */
const FILLS: Fill[] = (declarations(SHEET) as Declaration[]).flatMap((d) => {
  if (!FILL.test(d.property) || d.at.some((prelude) => NOT_A_FILL_CASCADE.test(prelude))) return [];
  return d.selectors
    .filter((selector) => !/::|:(before|after)\b/.test(selector))
    .map((selector) => ({
      selector,
      model: selector
        .replace(/:hover\b/g, `[${HOVERED}]`)
        .replace(/:active\b/g, `[${PRESSED}]`)
        .replace(/:not\(:disabled\)/g, '')
        .replace(/:not\(([^()]+)\)/g, (_all, list: string) =>
          list
            .split(',')
            .map((part) => `:not(${part.trim()})`)
            .join(''),
        ),
      specificity: specificity(selector),
      index: d.index,
      hover: /:hover\b/.test(selector),
      press: /:active\b/.test(selector),
    }));
});

/**
 * The elements, among a control, the ones around it and the ones inside it, on which a hover
 * fill and a press fill both apply and the hover's is the one that paints.
 *
 * @param control - A control the editor draws
 * @returns Each such element and the rule that won
 */
function hoverBeatsPress(control: Element): string[] {
  const chain: Element[] = [];
  for (let at: Element | null = control; at; at = at.parentElement) chain.push(at);
  const candidates = [...chain, ...control.querySelectorAll('*')];
  for (const element of chain) {
    element.setAttribute(HOVERED, '');
    element.setAttribute(PRESSED, '');
  }
  try {
    const lost: string[] = [];
    for (const element of candidates) {
      const applying = FILLS.filter((fill) => matches(element, fill.model));
      if (!applying.some((fill) => fill.press)) continue;
      const winner = applying.reduce((best, next) =>
        (compare(next.specificity, best.specificity) || next.index - best.index) > 0 ? next : best,
      );
      if (!winner.press) lost.push(`${named(element)}: ${winner.selector}`);
    }
    return lost;
  } finally {
    for (const element of chain) {
      element.removeAttribute(HOVERED);
      element.removeAttribute(PRESSED);
    }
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
  workspaces: Set<string>;
  places: Set<string>;
  hoverWins: Set<string>;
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
    const isControl =
      (element.matches(CONTROL) && !element.matches(ANSWERS_ITSELF)) ||
      element.matches(LABEL_CONTROL);
    if (!isControl) continue;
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
    for (const lost of hoverBeatsPress(element)) found.hoverWins.add(lost);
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
  workspaces: new Set(),
  places: new Set(),
  hoverWins: new Set(),
});

/** Every page the editor opens from its overview, as the overview lists them. */
const navPages = (editor: Element): string[] =>
  [...editor.shadowRoot!.querySelectorAll('[data-focus^="nav:"]')].map((row) =>
    row.getAttribute('data-focus')!.slice('nav:'.length),
  );

/** The card the survey mounts: two calendars, one of them twice, a colored one and a button. */
const CARD = {
  config_version: Config.CURRENT_CONFIG_VERSION,
  entities: [
    { entity: 'calendar.anna', color: 'teal' },
    { entity: 'calendar.ben' },
    { entity: 'calendar.ben', name: 'Ben, again' },
  ],
  toolbar: { show: true, buttons: [{ label: 'Open the calendar' }] },
};

/**
 * Opens every color control on the open place, so its rows and swatches are there to survey.
 *
 * @param editor - The editor
 */
async function openColors(editor: Element & { updateComplete: Promise<unknown> }): Promise<void> {
  for (const toggle of [
    ...editor.shadowRoot!.querySelectorAll<HTMLElement>('.color-toggle[aria-expanded="false"]'),
  ]) {
    toggle.click();
    await editor.updateComplete;
  }
}

/**
 * Surveys the overview with its preferences menu open, every Whole Card page, every entry's page
 * of a card, and the overview again in each layout's workspace.
 *
 * @param found - The tally to add to
 * @param layouts - The layouts whose workspaces are visited
 */
async function surveyCard(found: Found, layouts: readonly string[]): Promise<void> {
  const editor = await mountEditor(structuredClone(CARD), { hass: fakeHass(), every: true });
  await new Promise((resolve) => setTimeout(resolve));
  await goOverview(editor);
  await unfoldAll(editor);
  survey(editor, found);
  found.places.add('overview');
  // The menu stays open after it is asked for; its items are controls of the overview.
  if (await prefItem(editor, 'yaml')) {
    survey(editor, found);
    found.places.add('menu');
    await goOverview(editor);
  }
  for (const page of navPages(editor)) {
    await goPage(editor, page);
    await unfoldAll(editor);
    await openColors(editor);
    survey(editor, found);
  }
  for (const key of keysOf(editor, 'entry')) {
    await goEntry(editor, key);
    await unfoldAll(editor);
    await openColors(editor);
    survey(editor, found);
  }
  // A layout's own topics, which Whole Card's pages do not hold.
  await editLayout(editor, 'month');
  const topics = navPages(editor);
  expect(topics.length).toBeGreaterThan(2);
  for (const topic of topics) {
    await goPage(editor, topic);
    await unfoldAll(editor);
    await openColors(editor);
    survey(editor, found);
    found.places.add('layout topic');
  }
  await goOverview(editor);
  // Stored Settings, where each row offers its Edit.
  (editor.shadowRoot!.querySelector('[data-focus="more:audit"]') as HTMLElement).click();
  await editor.updateComplete;
  await editor.updateComplete;
  survey(editor, found);
  found.places.add('stored settings');
  await goOverview(editor);
  // Starting Layout has one choice for both of Agenda's views.
  for (const layout of layouts.filter((each) => each !== 'column')) {
    await changeField(editor, 'card:starting_layout', layout === 'list' ? 'agenda' : layout);
    found.workspaces.add(layout);
    await goOverview(editor);
    survey(editor, found);
  }
  editor.remove();
}

/**
 * Surveys Quick Setup's story step and its calendars step on an editor of their own, because
 * stepping through it writes the card.
 *
 * @param found - The tally to add to
 */
async function surveyQuickSetup(found: Found): Promise<void> {
  const editor = await mountEditor(
    {
      config_version: Config.CURRENT_CONFIG_VERSION,
      entities: ['calendar.anna', 'calendar.ben'],
    },
    { hass: fakeHass({ states: { 'calendar.anna': {}, 'calendar.ben': {} } }) },
  );
  // Home Assistant answers each write with the editor's own value.
  editor.addEventListener('config-changed', (event) =>
    editor.setConfig(structuredClone((event as CustomEvent).detail.config)),
  );
  const root = editor.shadowRoot!;
  // happy-dom's activeElement getter throws on a focused node that left the document.
  const press = async (selector: string) => {
    const target = root.querySelector<HTMLButtonElement>(selector);
    if (target === null || target.disabled) throw new Error(`Quick Setup offers no ${selector}.`);
    (document.activeElement as HTMLElement | null)?.blur?.();
    target.click();
    await editor.updateComplete;
    await new Promise((resolve) => setTimeout(resolve));
  };
  await new Promise((resolve) => setTimeout(resolve));
  await press('[data-quick-setup-open]');
  survey(editor, found);
  found.places.add('quick setup: story');
  await press('[data-story]');
  while (root.querySelector('[data-quick-setup-next]') !== null) {
    await press('[data-quick-setup-next]');
    survey(editor, found);
    found.places.add(
      `quick setup: ${root.querySelector<HTMLElement>('[data-quick-setup]')?.dataset.quickSetup}`,
    );
  }
  await press('[data-quick-setup-cancel]').catch(() => undefined);
  editor.remove();
}

const SPLIT_STATES = {
  'calendar.ben': { entity_id: 'calendar.ben', state: 'off', attributes: { friendly_name: 'Ben' } },
  'calendar.anna': {
    entity_id: 'calendar.anna',
    state: 'off',
    attributes: { friendly_name: 'Anna' },
  },
};

/** Ben's upcoming events as Home Assistant's REST answer gives them: one all-day, two timed. */
function upcoming(): unknown[] {
  const now = new Date();
  const day = (offset: number): string => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  };
  const at = (offset: number, hour: number): string =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, hour).toISOString();
  return [
    { summary: 'Soccer Tournament', start: { date: day(1) }, end: { date: day(2) } },
    { summary: 'Dentist', start: { dateTime: at(1, 16) }, end: { dateTime: at(1, 17) } },
    { summary: 'Soccer Training', start: { dateTime: at(2, 17) }, end: { dateTime: at(2, 18) } },
  ];
}

/**
 * Surveys the panel a split leaves, on an editor of its own, because a split writes the card.
 *
 * @param found - The tally to add to
 */
async function surveySplit(found: Found): Promise<void> {
  const editor = await mountEditor(
    {
      config_version: Config.CURRENT_CONFIG_VERSION,
      entities: [{ entity: 'calendar.ben', accent_color: 'var(--blue-color)' }, 'calendar.anna'],
    },
    { hass: fakeHass({ states: SPLIT_STATES, callApi: async () => upcoming() }) },
  );
  await goEntry(editor, keysOf(editor, 'entry')[0]);
  const press = async (focus: string) => {
    const target = editor.shadowRoot!.querySelector<HTMLElement>(`[data-focus="${focus}"]`);
    if (target === null) throw new Error(`Split offers no ${focus}.`);
    (document.activeElement as HTMLElement | null)?.blur?.();
    target.click();
    await editor.updateComplete;
  };
  const settle = async () => {
    for (let turn = 0; turn < 5; turn++) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      await editor.updateComplete;
    }
  };
  await press('split-row');
  await press('split-next');
  await press('split-next');
  await settle();
  await press('split-apply');
  if (editor.shadowRoot!.querySelector('.split-done-row') === null) {
    throw new Error('The split left no rows to survey.');
  }
  survey(editor, found);
  found.places.add('split');
  editor.remove();
}

/**
 * Surveys a card with to-do lists: the overview with its profile rows, the pages v7 adds, each
 * list's profile page, and a list's own page, opened from its profile's as a user opens it.
 *
 * @param found - The tally to add to
 */
async function surveyTodos(found: Found): Promise<void> {
  const editor = await mountEditor(
    {
      config_version: Config.CURRENT_CONFIG_VERSION,
      profiles: [
        { id: 'anna', calendars: ['calendar.anna'] },
        { id: 'chores', todo_lists: ['todo.chores'] },
        { id: 'groceries', todo_lists: ['todo.groceries'] },
      ],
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
    await openColors(editor);
    survey(editor, found);
  }
  const open = async (focus: string) => {
    const target = editor.shadowRoot!.querySelector<HTMLElement>(`[data-focus="${focus}"]`);
    if (target === null) throw new Error(`The editor draws no ${focus}.`);
    target.click();
    await editor.updateComplete;
    await editor.updateComplete;
  };
  for (const [profile, list] of [
    ['chores', 'todo.chores'],
    ['groceries', 'todo.groceries'],
  ] as const) {
    await goOverview(editor);
    await open(`profile-row:${profile}`);
    await unfoldAll(editor);
    survey(editor, found);
    found.places.add('profile page');
    await open(`child:list:${list}`);
    expect(editor.shadowRoot!.querySelector(`.todo-list-page`)).not.toBeNull();
    await unfoldAll(editor);
    await openColors(editor);
    survey(editor, found);
    found.places.add('to-do list page');
  }
  editor.remove();
}

// One walk of every place serves the tests that read it, a part at a time, so that no one test waits
// for all of it.
const surveyed = fresh();
const WALKS = {
  'a card’s pages': () => surveyCard(surveyed, VIEWS),
  'Quick Setup': () => surveyQuickSetup(surveyed),
  'Split This Calendar': () => surveySplit(surveyed),
  'to-do lists’ pages': () => surveyTodos(surveyed),
};
const walked = new Map<string, Promise<void>>();
const walk = (part: keyof typeof WALKS): Promise<void> => {
  if (!walked.has(part)) walked.set(part, WALKS[part]());
  return walked.get(part)!;
};
async function surveyEverywhere() {
  for (const part of Object.keys(WALKS) as Array<keyof typeof WALKS>) await walk(part);
  return surveyed;
}

describe('the editor on a touch screen', { timeout: 60_000 }, () => {
  it('knows every layout it can be drawn for', () => {
    expect(WORKSPACES.length).toBeGreaterThan(2);
  });

  it.each(Object.keys(WALKS) as Array<keyof typeof WALKS>)('is walked through %s', async (part) => {
    const before = surveyed.controls;
    await walk(part);
    expect(surveyed.controls).toBeGreaterThan(before);
  });

  it('draws no tap highlight color on anything it draws', async () => {
    const found = await surveyEverywhere();
    expect(found.pressed['Chromium']).toBeGreaterThan(100);
    expect(found.pressed['WebKit on iOS']).toBeGreaterThan(100);
    expect([...found.colored]).toEqual([]);
  });

  it('gives every control it draws one press of its own', async () => {
    const found = await surveyEverywhere();
    expect(found.controls).toBeGreaterThan(40);
    expect([...found.names].length).toBeGreaterThan(10);
    expect([...found.silent]).toEqual([]);
    expect([...found.doubled]).toEqual([]);
  });

  it('paints the press, not the hover, where a control is both hovered and pressed', async () => {
    const found = await surveyEverywhere();
    expect([...found.hoverWins]).toEqual([]);
  });

  it('gives a press the specificity of the hover it follows, and a later place', () => {
    const pairs: Array<[Fill, Fill]> = [];
    for (const hover of FILLS.filter((fill) => fill.hover && !fill.press)) {
      const key = hover.selector.replace(/:hover\b/g, ':active');
      const press = FILLS.find((fill) => fill.selector === key);
      if (press) pairs.push([hover, press]);
    }
    expect(pairs.length).toBeGreaterThan(5);
    for (const [hover, press] of pairs) {
      const order = compare(press.specificity, hover.specificity) || press.index - hover.index;
      expect(order, `${press.selector} after ${hover.selector}`).toBeGreaterThan(0);
    }
    const calRow = FILLS.find((fill) =>
      /^\.cal-block \.cal-row:has\(> \.cal-body:active\)$/.test(fill.selector),
    );
    expect(calRow?.specificity).toEqual([0, 4, 0]);
    const toolbarRow = FILLS.find((fill) =>
      /^\.button-list \.cal-row:has\(> \.cal-body:active\)$/.test(fill.selector),
    );
    expect(toolbarRow?.specificity).toEqual([0, 4, 0]);
  });

  it('answers a link’s press without dimming it or washing out its text', () => {
    const rules = (declarations(SHEET) as Declaration[]).filter((d) =>
      d.selectors.some((s) => /^\.(docs-link|link):active$/.test(s)),
    );
    // Opacity would dim the text and take the focus ring with it.
    expect(rules.filter((d) => d.property === 'opacity')).toEqual([]);
    expect(rules.some((d) => d.property === 'text-decoration')).toBe(true);
    const wash = rules.find((d) => d.property === 'background');
    const alpha = Number(/,\s*([\d.]+)\)$/.exec(wash?.value ?? '')?.[1]);
    expect(alpha).toBeGreaterThan(0);

    // The text is the primary color; the wash lies under it on a surface the dialog draws.
    const channel = (value: number): number => {
      const unit = value / 255;
      return unit <= 0.03928 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
    };
    const luminance = (rgb: number[]): number =>
      0.2126 * channel(rgb[0]) + 0.7152 * channel(rgb[1]) + 0.0722 * channel(rgb[2]);
    const ratio = (a: number[], b: number[]): number => {
      const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
      return (hi + 0.05) / (lo + 0.05);
    };
    const primary = [3, 169, 244];
    const lie = (surface: number[]): number[] =>
      surface.map((v, i) => Math.round(primary[i] * alpha + v * (1 - alpha)));
    for (const [name, surface] of [
      ['dark dialog', [28, 28, 28]],
      ['raised dark surface', [42, 42, 42]],
      ['light dialog', [255, 255, 255]],
    ] as Array<[string, number[]]>) {
      const before = ratio(primary, surface);
      const after = ratio(primary, lie(surface));
      // A wash may not take more than a tenth of the contrast the text had without it, and on a
      // dark surface, where the text passes, it may not take it below 4.5:1.
      expect(after / before, name).toBeGreaterThan(0.9);
      if (before >= 4.5) expect(after, name).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('keeps a split row’s text readable on the tint and the wash stacked', () => {
    const rules = declarations(SHEET) as Declaration[];
    const of = (selector: string, property: string): string | undefined =>
      rules.find((d) => d.selectors.includes(selector) && d.property === property)?.value;
    const alphaOf = (value: string | undefined): number =>
      Number(/,\s*([\d.]+)\)$/.exec(value ?? '')?.[1]);
    const tintAlpha = alphaOf(of('.split-done', 'background'));
    const washAlpha = alphaOf(of('.split-done-row:active', 'background'));
    expect(tintAlpha).toBeGreaterThan(0);
    expect(washAlpha).toBeGreaterThan(0);
    // The row is pressed with the same fill as every other control, so its text is not asked to
    // clear a deeper stack than the one the rest of the editor already answers with.
    expect(washAlpha).toBeLessThanOrEqual(0.14);

    const channel = (value: number): number => {
      const unit = value / 255;
      return unit <= 0.03928 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
    };
    const luminance = (rgb: number[]): number =>
      0.2126 * channel(rgb[0]) + 0.7152 * channel(rgb[1]) + 0.0722 * channel(rgb[2]);
    const ratio = (a: number[], b: number[]): number => {
      const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
      return (hi + 0.05) / (lo + 0.05);
    };
    const primary = [3, 169, 244];
    const lay = (surface: number[], alpha: number): number[] =>
      surface.map((v, i) => Math.round(primary[i] * alpha + v * (1 - alpha)));

    // Home Assistant's default themes: the dialog surface, then primary and secondary text.
    const themes: Array<[string, number[], number[], number[]]> = [
      ['dark', [28, 28, 28], [225, 225, 225], [155, 155, 155]],
      ['light', [255, 255, 255], [33, 33, 33], [114, 114, 114]],
    ];
    const pressedSummary = of('.split-done-row:active .cal-summary', 'color');
    for (const [name, surface, text, secondary] of themes) {
      const stack = lay(lay(surface, tintAlpha), washAlpha);
      const summary = pressedSummary === 'var(--primary-text-color)' ? text : secondary;
      expect(ratio(summary, stack), `${name} summary`).toBeGreaterThanOrEqual(4.5);
      expect(ratio(text, stack), `${name} title`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('surveys the places and the controls that once had no press of their own', async () => {
    const found = await surveyEverywhere();
    // Every layout's row was reached, with the shared one besides.
    expect(found.workspaces.size).toBe(VIEWS.length - 1);
    expect([...found.places]).toEqual(
      expect.arrayContaining([
        'overview',
        'menu',
        'layout topic',
        'stored settings',
        'split',
        'quick setup: story',
        'quick setup: calendars',
        'profile page',
        'to-do list page',
      ]),
    );
    for (const name of [
      'button.menu-item',
      'button.story-tile',
      'label.chip-choice',
      'label.color-row',
      'label.color-swatch',
      'button.audit-edit',
      'button.cal-body.split-done-row',
      'toolbar button.cal-body',
    ]) {
      expect([...found.names]).toContain(name);
    }
  });

  it('leaves Home Assistant’s own controls the page’s tap highlight', async () => {
    const editor = await mountEditor(structuredClone(CARD), { hass: fakeHass(), every: true });
    await goOverview(editor);
    const forms = [...editor.shadowRoot!.querySelectorAll('ha-form')];
    expect(forms.length).toBeGreaterThan(0);
    for (const form of forms) {
      // A control Home Assistant draws inside the form is reached through the form's root.
      const inner = form
        .attachShadow({ mode: 'open' })
        .appendChild(document.createElement('button'));
      expect(highlightColor(form, editor)).toBe("the page's");
      expect(highlightColor(inner, editor)).toBe("the page's");
    }
    const own = editor.shadowRoot!.querySelector('[data-focus="back-top"], .nav-row')!;
    expect(highlightColor(own, editor)).toBe('transparent');
  });

  it('reads press rules from the stylesheet, so an empty one cannot pass', () => {
    expect(PRESS_SELECTORS.length).toBeGreaterThan(5);
    expect(HIGHLIGHT_RULES.length).toBeGreaterThan(0);
  });
});
