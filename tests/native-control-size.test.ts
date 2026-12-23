/**
 * A native control the card draws itself states its own size, both ways.
 *
 * WebKit on iOS gives every radio button and checkbox `width: 16px; height: 16px` in its own
 * stylesheet (`html.css`, under `WTF_PLATFORM_IOS_FAMILY`), which no other platform does. A radio
 * button stretched over its row by `inset: 0` alone therefore covered the row on a Mac and was a
 * 16px box in the row's corner on an iPhone: "Which events do you want to update?" drew its rings
 * at the rows' top edge, and the choice's outline and the focus ring around that box.
 *
 * Read from the stylesheets' text: happy-dom lays nothing out, and no engine a test can run here
 * carries the iOS sheet. So the rule is held for the whole family rather than for that one input.
 */

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { type CSSResult, css } from 'lit';
import { describe, expect, it, vi } from 'vitest';

import { type Declaration, declarations } from './helpers/css-declarations';
import { DATE_PICKER_TAG } from '../src/rendering/date-picker';
import { DAY_PANEL_TAG } from '../src/rendering/day-panel';
import editorStyles from '../src/rendering/editor/styles';
import { EVENT_POPOVER_TAG } from '../src/rendering/event-popover';
import { identityStyles } from '../src/rendering/identity-styles';
import { OVERLAY_TAG } from '../src/rendering/overlay';
import { SEARCH_PANEL_TAG } from '../src/rendering/search-panel';
import { cardStyles } from '../src/rendering/styles';
import { todoSeamStyles } from '../src/rendering/todo-styles';
import { todoStyles } from '../src/todos/styles';
import '../src/calendar-card-pro';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

/** A style rule: its selectors and what it declares. */
interface Rule {
  readonly selector: string;
  readonly values: ReadonlyMap<string, string>;
}

/** Every stylesheet the card, `todos.js`, the editor and the panels adopt, each once. */
const SHEETS: readonly string[] = [
  ...new Set(
    [
      cardStyles,
      identityStyles,
      todoSeamStyles,
      todoStyles(css),
      editorStyles,
      ...[EVENT_POPOVER_TAG, DATE_PICKER_TAG, DAY_PANEL_TAG, SEARCH_PANEL_TAG, OVERLAY_TAG].flatMap(
        (tag) =>
          (customElements.get(tag) as unknown as { elementStyles: CSSResult[] }).elementStyles,
      ),
    ].map((sheet) => sheet.cssText),
  ),
];

/** A sheet's style rules, a rule's declarations together. */
function rules(sheet: string): Rule[] {
  const grouped = new Map<string, Declaration[]>();
  for (const each of declarations(sheet)) {
    const key = [...each.at, each.selectors.join(', ')].join(' | ');
    grouped.set(key, [...(grouped.get(key) ?? []), each]);
  }
  return [...grouped.values()].flatMap((group) =>
    group[0].selectors.map((selector) => ({
      selector,
      values: new Map(group.map(({ property, value }) => [property, value])),
    })),
  );
}

const RULES = SHEETS.flatMap(rules);

const states = (rule: Rule, ...properties: string[]): boolean =>
  properties.some((property) => {
    const value = rule.values.get(property);
    return value !== undefined && value !== 'auto';
  });

/** Whether a rule sizes its box both ways; `flex` sizes a field along its row. */
const sized = (rule: Rule): boolean =>
  states(rule, 'width', 'inline-size', 'flex') && states(rule, 'height', 'block-size');

/** Whether a rule draws a control in place of the browser's own drawing. */
const drawn = (rule: Rule): boolean =>
  rule.values.get('appearance') === 'none' && !rule.selector.includes('::');

/** Whether a rule stretches its box between two opposite edges. */
const stretched = (rule: Rule): boolean =>
  states(rule, 'inset', 'inset-inline', 'inset-block') ||
  (states(rule, 'left', 'inset-inline-start') && states(rule, 'right', 'inset-inline-end')) ||
  (states(rule, 'top', 'inset-block-start') && states(rule, 'bottom', 'inset-block-end'));

/** Whether a rule's subject is a form control by its element name. */
const isControl = (rule: Rule): boolean =>
  /(^|[\s>+~])(input|select|textarea)(?![\w-])[^\s>+~]*$/.test(rule.selector) &&
  !rule.selector.includes('::');

describe('a native control the card draws itself', () => {
  it('states its size both ways', () => {
    const controls = RULES.filter(drawn);

    // Pinned, so a control that is renamed, added or no longer read shows up here.
    expect(controls.map((rule) => rule.selector).sort()).toEqual([
      '.field-input',
      '.legend-menu-check',
      '.scope input',
      '.switch',
      '.todo-ring',
    ]);
    expect(controls.filter((rule) => !sized(rule)).map((rule) => rule.selector)).toEqual([]);
  });

  it('is never stretched by its insets alone', () => {
    const controls = RULES.filter((rule) => isControl(rule) && stretched(rule));

    expect(controls.map((rule) => rule.selector)).toContain('.scope input');
    expect(controls.filter((rule) => !sized(rule)).map((rule) => rule.selector)).toEqual([]);
  });

  it('reads every stylesheet that draws one', () => {
    const src = join(import.meta.dirname, '../src');
    const written = readdirSync(src, { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.ts'))
      .flatMap(
        (file) => readFileSync(join(src, file), 'utf8').match(/^\s*appearance: none;/gm) ?? [],
      );
    const read = SHEETS.flatMap((sheet) => sheet.match(/^\s*appearance: none;/gm) ?? []);

    expect(read).toHaveLength(written.length);
  });
});
