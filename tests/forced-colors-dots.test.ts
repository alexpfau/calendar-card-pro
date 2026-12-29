/**
 * Forced colors drop every author fill, and with it a calendar's, a list's or a profile's color dot
 * and the tints that set one chip apart from another (backlog item 874). Each such mark is drawn
 * again in system colors, and a state the tint alone carried is said another way.
 *
 * Read from the stylesheets' text: happy-dom emulates no forced colors, so what is drawn there was
 * measured in Chromium (`forcedColors: 'active'`); this pins what is written.
 */

import { type CSSResult, css } from 'lit';
import { describe, expect, it } from 'vitest';

import { type Declaration, declarations } from './helpers/css-declarations';
import editorStyles from '../src/rendering/editor/styles';
import { EventPopover } from '../src/rendering/event-popover';
import { identityStyles } from '../src/rendering/identity-styles';
import { cardStyles } from '../src/rendering/styles';
import { todoStyles } from '../src/todos/styles';

const FORCED = '@media (forced-colors: active)';

/**
 * What a selector declares in forced colors, as `property: value` lines.
 *
 * @param sheet - The stylesheet's declarations
 * @param selector - One selector, exactly as written
 * @returns Its declarations there
 */
function forced(sheet: readonly Declaration[], selector: string): string[] {
  return sheet
    .filter((each) => each.at.includes(FORCED) && each.selectors.includes(selector))
    .map((each) => `${each.property}: ${each.value}`);
}

const card = declarations(cardStyles.cssText);
const identity = declarations(identityStyles.cssText);
const popover = declarations((EventPopover.styles as CSSResult).cssText);
const todos = declarations(todoStyles(css).cssText);
const editor = declarations(editorStyles.cssText);

describe('forced colors keep color dots and chip states (backlog item 874)', () => {
  it('draws a dot whose fill its markup sets as a disc in the text color over it', () => {
    for (const [sheet, dot] of [
      [popover, '.dot'],
      [todos, '.todo-add-dot'],
    ] as const) {
      expect(forced(sheet, dot)).toEqual(['position: relative']);
      expect(forced(sheet, `${dot}::after`)).toEqual([
        "content: ''",
        'position: absolute',
        'inset: 0',
        'border-radius: 50%',
        'forced-color-adjust: none',
        'background: CanvasText',
      ]);
    }
  });

  it('grays the List Switcher’s overdue dot with its avatar, and keeps it in system colors', () => {
    const off = '.todo-sb-choice-off .todo-sb-choice-overdue';
    const plain = (selector: string) =>
      todos
        .filter((each) => !each.at.length && each.selectors.includes(selector))
        .filter((each) => each.property === 'background')
        .map((each) => each.value);
    expect(plain(off)).toEqual(['var(--secondary-text-color)']);
    expect(plain('.todo-sb-choice-overdue')).toEqual([
      'var(--calendar-card-todo-overdue, var(--todo-dot-ink))',
    ]);
    expect(forced(todos, off)).toEqual(['background: ButtonText', 'forced-color-adjust: none']);
    // Its name and its number with it, and the one shown in one line of the selection's color.
    for (const words of ['.todo-sb-choice-count', '.todo-sb-choice-name']) {
      const from = words.endsWith('count') ? ' ' : ' > ';
      expect(forced(todos, `.todo-sb-choice-off${from}${words}`)).toEqual(['color: GrayText']);
    }
    const shown = ".todo-sb-choice[aria-pressed='true'] .todo-sb-choice-face";
    expect(forced(todos, shown)).toEqual(['outline: none']);
    expect(forced(todos, `${shown}::after`)).toEqual(['border-color: Highlight']);
  });

  it('draws Only’s dot in the text color, as a list’s dot is', () => {
    expect(forced(identity, '.legend-only-dot')).toEqual([
      'forced-color-adjust: none',
      'background: CanvasText',
    ]);
    expect(forced(todos, '.todo-dot')).toEqual([
      'forced-color-adjust: none',
      'background: CanvasText',
      'box-shadow: none',
    ]);
  });

  it('edges a shown chip solid and a hidden one dashed and gray, as a person’s chip is', () => {
    expect(forced(card, '.legend-chip')).toContain('border: 1px solid ButtonText');
    expect(forced(card, '.legend-chip.hidden-calendar')).toEqual([
      'border-style: dashed',
      'border-color: GrayText',
      'color: GrayText',
    ]);
    // The edge's pixel goes back to the target, and the pointer's and the press's outlines stay
    // inside the edge.
    expect(forced(card, '.legend-chip::before')).toEqual([
      'inset-block: -11px',
      'inset-inline: -3px',
    ]);
    expect(forced(card, '.large-controls .legend-chip::before')).toEqual([
      'inset-block: -7px',
      'inset-inline: -5px',
    ]);
    expect(forced(card, '.legend-chip:hover:not(:focus-visible)')).toContain(
      'outline-offset: -2px',
    );
    expect(forced(card, '.legend-chip:active:not(:focus-visible)')).toContain(
      'outline-offset: -4px',
    );
  });

  it('keeps a swatch’s color where the color is the choice or the value shown', () => {
    expect(forced(editor, '.color-dot')).toEqual([
      'forced-color-adjust: none',
      'border-color: CanvasText',
    ]);
    expect(forced(editor, '.move-swatch')).toEqual(forced(editor, '.color-dot'));
    expect(forced(editor, '.color-swatch:has(input:checked) .color-dot')).toEqual([
      'outline-color: Highlight',
    ]);
    expect(forced(editor, '.split-part-head .cal-dot')).toEqual(
      forced(editor, '.quick-setup-swatches .cal-dot'),
    );
    expect(forced(editor, '.quick-setup-swatches .cal-dot')).toEqual([
      'background: var(--cal-dot, var(--primary-color))',
      'box-shadow: 0 0 0 1px CanvasText',
    ]);
  });

  it('draws a dot that only marks a calendar beside its name as a disc in the text color', () => {
    expect(forced(editor, '.cal-dot')).toEqual([
      'forced-color-adjust: none',
      'background: CanvasText',
    ]);
  });

  it('outlines the chosen choice chip in the selection’s color, not over a focus ring', () => {
    expect(
      forced(editor, '.chip-choice:has(input:checked):not(:has(input:focus-visible))'),
    ).toEqual(['outline: 2px solid Highlight', 'outline-offset: -2px']);
  });
});
