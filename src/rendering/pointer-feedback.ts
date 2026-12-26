/**
 * The card's answers to the pointer, and how a card turns them off (`hover_highlight`,
 * `press_animation`).
 *
 * Every control the card draws answers the pointer as Home Assistant's own cards do: a wash while
 * the pointer is over it, a deeper one or a ripple while it is pressed. Those answers are written
 * as several hundred rules across the card's stylesheets, the seams', `todos.js`'s and the
 * dialogs', each drawn on a state: `:hover`, or `[data-ring-hover]`, the hover a dense to-do line
 * draws only over its ring (`todos/ring.ts`); `:active`, or `[data-add-pressed]`, a day held
 * under a press that adds an event there. So a card that turns an answer off does not edit those
 * rules: it adopts a copy of each stylesheet in which that state never matches, in its own shadow
 * root and in every dialog it opens. The copy says exactly what the card draws with the pointer
 * nowhere over it, or with nothing pressed, rule for rule: `.row:hover` never matches, and
 * `.row:not(:hover)` always does. A rule drawn on a press keeps its hovers, as the pointer is on
 * what it presses: a dense to-do line says by `[data-ring-hover]` whether a press is on its ring,
 * which washes the ring's disc, or on the line, which washes the line.
 *
 * The state is replaced by an attribute nothing sets, which weighs what a pseudo-class does, so no
 * rule in the copy wins or loses a tie it did not before. A card with both answers on adopts the
 * sheets it always did, untouched. The keyboard's focus ring is never a pointer state, and stays.
 *
 * Home Assistant's ripple, drawn over a card with a tap of its own, takes its strengths from the
 * card's custom properties instead (`generateCustomPropertiesObject`), since its rules live in a
 * shadow root of its own.
 */

import type { CSSResultGroup, CSSResultOrNative } from 'lit';

/** Which answers to the pointer a card draws. */
export interface PointerFeedback {
  /** Whether what is under the pointer is highlighted. */
  readonly hover: boolean;
  /** Whether a press washes, ripples or deepens what it lands on. */
  readonly press: boolean;
}

/** Both answers, as every card draws them unless told otherwise. */
export const FULL_FEEDBACK: PointerFeedback = { hover: true, press: true };

/**
 * The two answers a configuration asks for. Anything but `false` keeps an answer, as the options'
 * defaults do.
 *
 * @param config - The card's configuration, or the part of it holding the two options
 * @returns The answers
 */
export function pointerFeedback(config: {
  hover_highlight?: unknown;
  press_animation?: unknown;
}): PointerFeedback {
  const hover = config.hover_highlight !== false;
  const press = config.press_animation !== false;
  return hover && press ? FULL_FEEDBACK : { hover, press };
}

/**
 * Every part of a selector that draws what is under the pointer. A new hover drawn on anything
 * else would stay on when `hover_highlight` is off, which `tests/pointer-feedback.test.ts` fails
 * on.
 */
export const HOVER_STATES = /:hover(?![\w-])|\[data-ring-hover\]/g;

/** Every part of a selector that draws a press, as `HOVER_STATES` for `press_animation`. */
export const PRESS_STATES = /:active(?![\w-])|\[data-add-pressed\]/g;

/**
 * What a state is replaced with: an attribute the card never sets, so it never matches, and it
 * weighs one attribute, as a pseudo-class does.
 */
export const NEVER_MATCHES = '[data-calendar-card-unmatched]';

/**
 * The hovers that show something rather than highlight it, which `hover_highlight` keeps: a
 * To-dos row's (i), the way a mouse opens a to-do's details, drawn only while its row is hovered or
 * holds focus, with the slide that makes room for it under a fine pointer (DESIGN A35: the faces
 * moving inward and the body's end fading, in either direction, and without motion for the
 * keyboard, which asks where the pointer is not); and the events area's thin
 * scrollbar, drawn only under the pointer. Turned off, a mouse would lose the one and the other.
 * Matched whole and by their words alone, so the production build's collapsed whitespace still
 * matches.
 */
export const REVEALS: ReadonlyArray<string> = [
  '.todo-row:hover > .todo-info',
  '.todo-view-surface .todo-row:hover > .todo-info',
  '.todo-view-surface .todo-row:hover:not([data-info-held]) > .todo-info::after',
  '.todo-view-surface .todo-row:hover > .todo-faces-hold > .todo-faces',
  '.todo-view-surface .todo-row:dir(rtl):hover > .todo-faces-hold > .todo-faces',
  '.todo-view-surface .todo-row:hover > .todo-body',
  '.todo-view-surface .todo-row:dir(rtl):hover > .todo-body',
  '.todo-view-surface .todo-row:focus-within:not(:hover) > .todo-info',
  '.todo-view-surface .todo-row:focus-within:not(:hover) > .todo-faces-hold > .todo-faces',
  '.todo-view-surface .todo-row[data-info-still]:not(:hover) > .todo-info',
  '.todo-view-surface .todo-row[data-info-still]:not(:hover) > .todo-faces-hold > .todo-faces',
  '.content-container:hover',
];

/**
 * A selector as `REVEALS` compares it: without its comments, and with no whitespace but the one
 * space of a descendant combinator.
 *
 * @param selector - One selector of a list
 * @returns Its words
 */
export function selectorWords(selector: string): string {
  return selector
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*([>+~(),])\s*/g, '$1')
    .trim();
}

const KEPT = new Set(REVEALS.map(selectorWords));

/**
 * A selector list's own selectors, split at its top-level commas, each as written.
 *
 * @param list - The selector list
 * @returns Its selectors and the commas between them, which joined give the list back
 */
function splitList(list: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < list.length; i++) {
    const char = list[i];
    if (char === '/' && list[i + 1] === '*') {
      const close = list.indexOf('*/', i + 2);
      i = close < 0 ? list.length : close + 1;
    } else if (char === '"' || char === "'") {
      let end = i + 1;
      while (end < list.length && list[end] !== char) end += list[end] === '\\' ? 2 : 1;
      i = end;
    } else if (char === '(' || char === '[') depth++;
    else if (char === ')' || char === ']') depth--;
    else if (char === ',' && depth === 0) {
      parts.push(list.slice(start, i), ',');
      start = i + 1;
    }
  }
  parts.push(list.slice(start));
  return parts;
}

/** At-rules holding rules rather than declarations, whose own rules' selectors are read too. */
const GROUPING_RULES = /^@(?:media|supports|layer|container|scope|document|starting-style)\b/i;

/**
 * A stylesheet's text with every selector passed through `rewrite`, and everything else as it
 * was: declarations, an at-rule's prelude, comments and strings. Enough of CSS for the card's own
 * stylesheets, which nest no rules inside a style rule: a nested rule is kept as written.
 *
 * @param text - The stylesheet's text
 * @param rewrite - What to make of a selector, given as written, comments and whitespace included
 * @returns The text
 */
export function rewriteSelectors(text: string, rewrite: (selector: string) => string): string {
  // What each open block holds: rules (the top, or a grouping at-rule's) or anything else.
  const blocks: boolean[] = [];
  let out = '';
  let prelude = '';
  const inRules = () => blocks.length === 0 || blocks[blocks.length - 1];
  const emit = (chunk: string) => {
    if (inRules()) prelude += chunk;
    else out += chunk;
  };
  let i = 0;
  while (i < text.length) {
    const char = text[i];
    if (char === '/' && text[i + 1] === '*') {
      const close = text.indexOf('*/', i + 2);
      const end = close < 0 ? text.length : close + 2;
      emit(text.slice(i, end));
      i = end;
      continue;
    }
    if (char === '"' || char === "'") {
      let end = i + 1;
      while (end < text.length && text[end] !== char) end += text[end] === '\\' ? 2 : 1;
      end = Math.min(end + 1, text.length);
      emit(text.slice(i, end));
      i = end;
      continue;
    }
    if (inRules()) {
      if (char === '{') {
        const head = prelude.replace(/\/\*[\s\S]*?\*\//g, '').trim();
        if (head.startsWith('@')) {
          out += `${prelude}{`;
          blocks.push(GROUPING_RULES.test(head));
        } else {
          out += `${rewrite(prelude)}{`;
          blocks.push(false);
        }
        prelude = '';
      } else if (char === ';' || char === '}') {
        out += prelude + char;
        prelude = '';
        if (char === '}') blocks.pop();
      } else {
        prelude += char;
      }
    } else {
      if (char === '{') blocks.push(false);
      else if (char === '}') blocks.pop();
      out += char;
    }
    i += 1;
  }
  return out + prelude;
}

/**
 * A stylesheet's text as a card with these answers draws it: each state turned off never matches.
 *
 * @param text - The stylesheet's text
 * @param feedback - The answers the card draws
 * @returns The text, unchanged where both answers are on
 */
export function withoutPointerStates(text: string, feedback: PointerFeedback): string {
  if (feedback.hover && feedback.press) return text;
  return rewriteSelectors(text, (list) =>
    splitList(list)
      .map((selector) => {
        if (selector === ',') return selector;
        let next = selector;
        if (
          !feedback.hover &&
          !KEPT.has(selectorWords(selector)) &&
          !new RegExp(PRESS_STATES.source).test(selector)
        ) {
          next = next.replace(HOVER_STATES, NEVER_MATCHES);
        }
        if (!feedback.press) next = next.replace(PRESS_STATES, NEVER_MATCHES);
        return next;
      })
      .join(''),
  );
}

/** Each stylesheet's source text, for the sheets the card knows it adopts. */
const sources = new WeakMap<CSSStyleSheet, string>();
/** Each stylesheet's copies, by the answers they draw. */
const copies = new WeakMap<CSSStyleSheet, Map<string, CSSStyleSheet>>();
/** The stylesheet each copy was made from. */
const originals = new WeakMap<CSSStyleSheet, CSSStyleSheet>();

/** Each `<style>` element's own text, where constructable stylesheets are missing. */
const styleTexts = new WeakMap<HTMLStyleElement, string>();
/** The answers each `<style>` element was last drawn with (`keyOf`), so it is rewritten once. */
const styleKeys = new WeakMap<HTMLStyleElement, string>();
/** The roots holding a copy, which are the only ones a card with both answers has to look at. */
const gated = new WeakSet<ShadowRoot>();

/**
 * The stylesheet a sheet stands for: the one it is a copy of, or itself, so a sheet a card adopts
 * and later lets go of is found among the root's sheets whichever answers drew it.
 *
 * @param sheet - A stylesheet a root holds
 * @returns The original
 */
export function originalOf(sheet: CSSStyleSheet): CSSStyleSheet {
  return originals.get(sheet) ?? sheet;
}

/**
 * Notes the source text of stylesheets a gated root may hold, so a copy is made from what was
 * written rather than from the browser's reading of it. A sheet never noted is copied from its
 * rules as the browser serializes them, which drops only what that browser could not read anyway.
 *
 * @param styles - The stylesheets, as Lit holds them
 */
export function noteSources(styles: CSSResultGroup | undefined): void {
  if (!styles) return;
  if (Array.isArray(styles)) {
    for (const each of styles) noteSources(each as CSSResultGroup);
    return;
  }
  const style = styles as CSSResultOrNative;
  if (style instanceof CSSStyleSheet) return;
  const sheet = style.styleSheet;
  if (sheet && !sources.has(sheet)) sources.set(sheet, style.cssText);
}

/**
 * The key a set of answers is copied under, empty where both are on.
 *
 * @param feedback - The answers
 * @returns The key
 */
function keyOf(feedback: PointerFeedback): string {
  return `${feedback.hover ? '' : 'h'}${feedback.press ? '' : 'p'}`;
}

/**
 * A stylesheet as a card with these answers adopts it, made once and shared by every such card.
 *
 * @param sheet - The stylesheet as written
 * @param feedback - The answers, not both on
 * @returns The copy
 */
function copyOf(sheet: CSSStyleSheet, feedback: PointerFeedback): CSSStyleSheet {
  let byKey = copies.get(sheet);
  if (!byKey) copies.set(sheet, (byKey = new Map()));
  const key = keyOf(feedback);
  let copy = byKey.get(key);
  if (!copy) {
    const text =
      sources.get(sheet) ?? Array.from(sheet.cssRules, (rule) => rule.cssText).join('\n');
    copy = new CSSStyleSheet();
    copy.replaceSync(withoutPointerStates(text, feedback));
    originals.set(copy, sheet);
    byKey.set(key, copy);
  }
  return copy;
}

/**
 * Draws a shadow root's stylesheets with these answers: each sheet it adopts swapped for its copy,
 * or back for the sheet as written, and each `<style>` it holds rewritten in place where the
 * browser has no constructable stylesheets. Called again whenever the root may have taken a sheet
 * since, it changes only what differs; a root never drawn without an answer is not touched.
 *
 * A sheet is taken off a root by its own identity (`releaseTodoSeams`, `todos.js`'s
 * `detachStyles`), so a root holding copies is drawn with both answers before one is taken off.
 *
 * @param root - The shadow root
 * @param feedback - The answers
 */
export function applyPointerFeedback(root: ShadowRoot, feedback: PointerFeedback): void {
  const full = feedback.hover && feedback.press;
  if (full && !gated.has(root)) return;
  if (full) gated.delete(root);
  else gated.add(root);
  const sheets = root.adoptedStyleSheets;
  if (sheets?.length) {
    let changed = false;
    const next = sheets.map((sheet) => {
      const original = originals.get(sheet) ?? sheet;
      const wanted = full ? original : copyOf(original, feedback);
      if (wanted !== sheet) changed = true;
      return wanted;
    });
    if (changed) root.adoptedStyleSheets = next;
  }
  const key = keyOf(feedback);
  for (const style of Array.from(root.children)) {
    if (!(style instanceof HTMLStyleElement) || (styleKeys.get(style) ?? '') === key) continue;
    let text = styleTexts.get(style);
    if (text === undefined) styleTexts.set(style, (text = style.textContent ?? ''));
    style.textContent = withoutPointerStates(text, feedback);
    styleKeys.set(style, key);
  }
}
