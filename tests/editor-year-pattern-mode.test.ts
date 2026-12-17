/**
 * A calendar's year options show what the card does by default, and the custom ones only when
 * chosen (backlog item 744, after 736).
 *
 * Year Pattern is a dropdown: Default (`YEAR=…`) stores nothing, and Custom reveals the pattern
 * field and, under it, Read Year From, folded on Description. Whether Custom is chosen is read
 * from `year_pattern` being set, so no key of its own reaches the YAML. Choosing Default again
 * removes `year_pattern` and `year_field` together, and a pattern emptied while it is typed is held
 * as `year_pattern: ''`, which the card ignores, so the field does not vanish under the cursor.
 *
 * Each test fails with a defect it exists for planted, against an unmutated control: the control
 * drawn with the custom fields whatever is chosen, the mode never derived from the YAML (so a
 * stored pattern opens on Default), the mode stored as a key of its own, a switch back to Default
 * that leaves the pattern or the field behind, a held empty pattern dropped, Read Year From left
 * open or absent under Custom, Read Year From's option label naming the wrong field (its folded
 * words are that label, as the form data always holds Description, so `unset.ts` has no case for
 * it), and an option
 * another calendar's mode decides.
 */

import { afterEach, describe, expect, it } from 'vitest';

import {
  type EditorElement,
  changeField,
  entry,
  factsOf,
  formOf,
  lastConfig,
  mountEditor,
  openPageOf,
  stateWordOf,
  storedEntries,
  unfoldAll,
  valueOf,
} from './helpers/editor-host';
import * as Config from '../src/config/config';
import * as Entities from '../src/rendering/editor/entities';
import * as EntitySchema from '../src/rendering/editor/schemas/entity';

const VERSION = Config.CURRENT_CONFIG_VERSION;
const ANNA = 'calendar.anna';
const BEN = 'calendar.ben';
const MODE = 'calendar:year_pattern_mode';
const PATTERN = 'calendar:year_pattern';
const FIELD = 'calendar:year_field';

afterEach(() => {
  document.body.replaceChildren();
});

/**
 * Mounts the editor, and hands every configuration it reports back to it, as Home Assistant does.
 *
 * @param entities - The calendars
 * @returns The editor
 */
async function mount(entities: unknown[]): Promise<EditorElement> {
  const editor = await mountEditor({ config_version: VERSION, entities }, { every: true });
  editor.addEventListener('config-changed', (event) => {
    const reported = (event as CustomEvent<{ config: Record<string, unknown> }>).detail.config;
    editor.setConfig(structuredClone(reported));
  });
  return editor;
}

/**
 * Whether a calendar's page draws a field.
 *
 * @param editor - Editor element
 * @param id - The field
 * @param owner - The calendar
 * @returns Whether a form holds it
 */
function drawn(editor: EditorElement, id: string, owner = entry(0)): boolean {
  try {
    return formOf(editor, id, owner) !== undefined;
  } catch {
    return false;
  }
}

/**
 * The entries a last write left in the configuration.
 *
 * @param editor - Editor element
 * @returns The calendar entries, in entry spelling
 */
function entities(editor: EditorElement): unknown[] {
  return storedEntries(lastConfig(editor));
}

describe('A calendar with no year pattern', () => {
  it('shows Default and draws neither custom field', async () => {
    const editor = await mount([{ entity: ANNA, color: '#f00' }]);
    await openPageOf(editor, MODE, entry(0));
    expect(valueOf(editor, MODE, entry(0))).toBe('default');
    expect(drawn(editor, MODE)).toBe(true);
    expect(drawn(editor, PATTERN)).toBe(false);
    expect(drawn(editor, FIELD)).toBe(false);
  });

  it('writes nothing of the year options until Custom is chosen', async () => {
    const editor = await mount([{ entity: ANNA }]);
    await changeField(editor, 'calendar:name', 'Anna', entry(0));
    expect(JSON.stringify(entities(editor))).not.toContain('year_');
  });
});

describe('Choosing Custom', () => {
  it('draws the pattern field and Read Year From, folded on Description', async () => {
    const editor = await mount([{ entity: ANNA }]);
    await changeField(editor, MODE, 'custom', entry(0));
    expect(drawn(editor, PATTERN)).toBe(true);
    expect(
      editor.shadowRoot
        ?.querySelector(
          `[data-setting="${CSS.escape(FIELD)}"] > .setting-head.folds .setting-value`,
        )
        ?.textContent?.trim(),
    ).toBe('Description');
    expect(stateWordOf(editor, FIELD)).toBe('Default');
    expect(factsOf(editor, FIELD).join(' ')).not.toMatch(/title/i);
    await unfoldAll(editor);
    expect(valueOf(editor, FIELD, entry(0))).toBe('description');
  });

  it('holds the empty pattern as written, and keeps no key for the mode', async () => {
    const editor = await mount([{ entity: ANNA }]);
    await changeField(editor, MODE, 'custom', entry(0));
    expect(entities(editor)).toEqual([{ entity: ANNA, year_pattern: '' }]);
    expect(JSON.stringify(entities(editor))).not.toContain('year_pattern_mode');
    expect(valueOf(editor, MODE, entry(0))).toBe('custom');
  });

  it('stores the pattern typed, and Event Title once picked', async () => {
    const editor = await mount([{ entity: ANNA }]);
    await changeField(editor, MODE, 'custom', entry(0));
    await changeField(editor, PATTERN, 'born (\\d{4})', entry(0));
    await changeField(editor, FIELD, 'title', entry(0));
    expect(entities(editor)).toEqual([
      { entity: ANNA, year_pattern: 'born (\\d{4})', year_field: 'title' },
    ]);
  });
});

describe('A stored pattern', () => {
  it('opens on Custom, with the pattern and Description', async () => {
    const editor = await mount([{ entity: ANNA, year_pattern: 'b (\\d{4})' }]);
    await openPageOf(editor, MODE, entry(0));
    expect(valueOf(editor, MODE, entry(0))).toBe('custom');
    await unfoldAll(editor);
    expect(valueOf(editor, PATTERN, entry(0))).toBe('b (\\d{4})');
    expect(valueOf(editor, FIELD, entry(0))).toBe('description');
  });

  it('opens on Custom when the pattern is empty', async () => {
    const editor = await mount([{ entity: ANNA, year_pattern: '' }]);
    await openPageOf(editor, MODE, entry(0));
    expect(valueOf(editor, MODE, entry(0))).toBe('custom');
  });

  it('leaves the other calendar on Default', async () => {
    const editor = await mount([{ entity: ANNA, year_pattern: 'x(\\d{4})' }, { entity: BEN }]);
    await openPageOf(editor, MODE, entry(1));
    expect(valueOf(editor, MODE, entry(1))).toBe('default');
    expect(drawn(editor, PATTERN, entry(1))).toBe(false);
  });
});

describe('Choosing Default again', () => {
  it('removes the pattern and the field', async () => {
    const editor = await mount([
      { entity: ANNA, color: '#f00', year_pattern: 'b (\\d{4})', year_field: 'title' },
    ]);
    await changeField(editor, MODE, 'default', entry(0));
    expect(entities(editor)).toEqual([{ entity: ANNA, color: '#f00' }]);
    expect(valueOf(editor, MODE, entry(0))).toBe('default');
    expect(drawn(editor, PATTERN)).toBe(false);
  });

  it('changes only the calendar it was chosen on', async () => {
    const editor = await mount([
      { entity: ANNA, year_pattern: 'a(\\d{4})' },
      { entity: BEN, year_pattern: 'b(\\d{4})', year_field: 'title' },
    ]);
    await changeField(editor, MODE, 'default', entry(0));
    expect(entities(editor)).toEqual([
      ANNA,
      { entity: BEN, year_pattern: 'b(\\d{4})', year_field: 'title' },
    ]);
  });
});

describe('The form data', () => {
  it('reads Custom from any string pattern, and Default from none', () => {
    expect(EntitySchema.yearPatternModeOf(undefined)).toBe('default');
    expect(EntitySchema.yearPatternModeOf('')).toBe('custom');
    expect(EntitySchema.yearPatternModeOf('(\\d{4})')).toBe('custom');
  });

  it('never lets a field of the mode that is off reach the YAML', () => {
    const previous = { entity: ANNA, year_pattern: 'x', year_field: 'title' as const };
    const data = {
      ...Entities.toEntityFormData(previous as never, [previous] as never),
      [EntitySchema.YEAR_PATTERN_MODE]: 'default',
    };
    expect(Entities.fromEntityFormData(ANNA, data, previous as never)).toBe(ANNA);

    const custom = Entities.fromEntityFormData(
      ANNA,
      {
        ...data,
        [EntitySchema.YEAR_PATTERN_MODE]: 'custom',
        year_pattern: 'x',
        year_field: 'title',
      },
      previous as never,
    );
    expect(custom).toEqual({ entity: ANNA, year_pattern: 'x', year_field: 'title' });
  });
});

describe('A year field stored without a pattern', () => {
  it('stays through an edit to some other field', () => {
    const previous = { entity: ANNA, year_field: 'title' as const };
    const data = Entities.toEntityFormData(previous as never, [previous] as never);
    expect(Entities.fromEntityFormData(ANNA, { ...data, name: 'Anna' }, previous as never)).toEqual(
      {
        entity: ANNA,
        name: 'Anna',
        year_field: 'title',
      },
    );
  });

  it('goes when Default is chosen over a custom pattern, and comes back with Custom', () => {
    const previous = { entity: ANNA, year_pattern: 'x', year_field: 'title' as const };
    const data = Entities.toEntityFormData(previous as never, [previous] as never);
    expect(
      Entities.fromEntityFormData(
        ANNA,
        { ...data, [EntitySchema.YEAR_PATTERN_MODE]: 'default' },
        previous as never,
      ),
    ).toBe(ANNA);

    const held = { entity: ANNA, year_field: 'title' as const };
    const chosen = Entities.fromEntityFormData(
      ANNA,
      {
        ...Entities.toEntityFormData(held as never, [held] as never),
        [EntitySchema.YEAR_PATTERN_MODE]: 'custom',
        year_pattern: 'x',
        year_field: 'title',
      },
      held as never,
    );
    expect(chosen).toEqual({ entity: ANNA, year_pattern: 'x', year_field: 'title' });
  });
});

describe('The search row for the mode', () => {
  it('names the pattern as its YAML option, the line the mode stands for', async () => {
    const { searchIndex } = await import('./helpers/search-index');
    const index = searchIndex({ ...Config.DEFAULT_CONFIG, entities: [{ entity: ANNA }] } as never, {
      workspace: 'list',
    });
    const row = index.find(({ target }) => 'id' in target && target.id === MODE);
    expect(row?.yamlPath).toBe('entities[0].year_pattern');
  });
});
