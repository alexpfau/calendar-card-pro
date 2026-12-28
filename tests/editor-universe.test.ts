/**
 * The universe, held to the gate corpus it no longer walks.
 *
 * Every page asks which fields a layout has, gated ones included. The corpus answers it by building
 * some 1,250 cards, which used to run on the first press in an editor just opened. Now each gate says
 * which fields it withholds, and only the cards those name are built. So every answer here is held to
 * the whole walk: the same fields in the same workspaces, each with the same node.
 */

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { V8_HAND } from './helpers/editor-v8-cards';
import { CalendarCardProEditor } from '../src/rendering/editor/element';
import {
  type FieldId,
  type IndexedField,
  buildFieldIndex,
  entityFieldIndex,
  entrySchema,
  schemaCtx,
} from '../src/rendering/editor/field-index';
import { corpus } from '../src/rendering/editor/gates';
import { placed } from '../src/rendering/editor/pages';
import * as Routing from '../src/rendering/editor/routing';
import { universeIndex, writersIn } from '../src/rendering/editor/universe';
import { type EditorWorkspace, WORKSPACES } from '../src/rendering/editor/workspace';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  deprecation: vi.fn(),
}));

if (!customElements.get('universe-editor')) {
  customElements.define('universe-editor', class extends CalendarCardProEditor {});
}

/** A field's node and paths as text, functions by their source. */
const told = (field: IndexedField): string =>
  JSON.stringify([field.node, field.dataPath, field.labelPath, field.configKeys], (_key, value) =>
    typeof value === 'function' ? String(value) : value,
  );

/** Every field the corpus builds in a workspace, in each form it takes there: a label's control follows its type. */
function walked(workspace: EditorWorkspace): ReadonlyMap<FieldId, ReadonlySet<string>> {
  const fields = new Map<FieldId, Set<string>>();
  const seen = new Set<IndexedField>();
  const add = (from: ReadonlyMap<FieldId, IndexedField>): void => {
    for (const [id, field] of from) {
      if (seen.has(field)) continue;
      seen.add(field);
      fields.set(id, (fields.get(id) ?? new Set()).add(told(field)));
    }
  };
  for (const { config, workspace: at } of corpus()) {
    if (at !== workspace) continue;
    const ctx = schemaCtx(config, workspace, 'en');
    add(buildFieldIndex(ctx).fields);
    for (const entry of config.entities ?? [])
      add(entityFieldIndex(entrySchema(entry, ctx)).fields);
  }
  return fields;
}

const WALKED = new Map(WORKSPACES.map((workspace) => [workspace, walked(workspace)]));
const EVERY_ID = [
  ...new Set([...placed().keys(), ...[...WALKED.values()].flatMap((each) => [...each.keys()])]),
];

describe('the universe is the gate corpus’s', () => {
  it.each(WORKSPACES)('has each field of %s, and no other, when asked for it', (workspace) => {
    const full = WALKED.get(workspace)!;
    expect(full.size).toBeGreaterThan(150);
    const { fields } = universeIndex('en', workspace);
    const wrong = EVERY_ID.filter((id) => {
      const field = fields.get(id);
      return field === undefined ? full.has(id) : !full.get(id)?.has(told(field));
    });
    expect(wrong).toEqual([]);
  });

  it.each(WORKSPACES)('lists the same fields for %s', (workspace) => {
    const listed = [...universeIndex('en', workspace).fields.keys()].sort();
    expect(listed).toEqual([...WALKED.get(workspace)!.keys()].sort());
  });

  it.each(WORKSPACES)('says by its id what each field of %s writes', (workspace) => {
    const writers = new Map(writersIn(workspace).map((writer) => [writer.id, writer]));
    const wrong = [...universeIndex('en', workspace).fields].filter(([id, field]) => {
      const writer = writers.get(id);
      return (
        JSON.stringify([writer?.dataPath, writer?.name, writer?.configKeys]) !==
        JSON.stringify([field.dataPath, field.node.name, field.configKeys])
      );
    });
    expect(wrong.map(([id]) => id)).toEqual([]);
  });

  it('is asked for nowhere by walking the corpus', () => {
    const at = join(__dirname, '../src/rendering/editor');
    const calling = readdirSync(at, { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.ts'))
      .flatMap((file) =>
        readFileSync(join(at, file), 'utf8')
          .split('\n')
          .filter((line) => /\bcorpus\(\)/.test(line) && !/^\s*\*|^export function/.test(line))
          .map((line) => `${file}: ${line.trim()}`),
      );
    expect(calling).toEqual([]);
  });
});

describe('what a page asks many times over', () => {
  afterEach(() => document.body.replaceChildren());

  const editorOf = (card: object): CalendarCardProEditor => {
    const editor = document.createElement('universe-editor') as CalendarCardProEditor;
    editor.setConfig(structuredClone(card) as never);
    return editor;
  };

  it('reads one option as the whole form holds it', () => {
    const wrong = new Set<string>();
    let asked = 0;
    const weather = { entity: 'weather.home', position: 'both', event: { font_size: '12px' } };
    const more = { ...V8_HAND[0], weather, days_to_show: 5, narrow: { view: 'month' } };
    for (const card of [...V8_HAND, more]) {
      const { _config: config } = editorOf(card) as unknown as { _config: never };
      for (const workspace of WORKSPACES) {
        const form = Routing.workspaceFormData(config, workspace);
        // A copy, which nothing kept for the form answers for.
        const copy = { ...(config as object) } as never;
        for (const name of Object.keys(form).filter(Routing.isPlainOption)) {
          asked++;
          const one = Routing.shownOption(copy, workspace, name);
          if (JSON.stringify(one) !== JSON.stringify(form[name])) wrong.add(`${workspace} ${name}`);
        }
      }
    }
    expect(asked).toBeGreaterThan(10_000);
    expect([...wrong]).toEqual([]);
  });

  it('works a card out once for all the options of a page', () => {
    const { _config: config } = editorOf(V8_HAND[0]) as unknown as { _config: object };
    let read = 0;
    const counted = Object.defineProperty({ ...config }, 'title', {
      enumerable: true,
      get: () => void read++,
    }) as never;
    const options = ['event_font_size', 'show_location', 'day_spacing', 'show_past_events'];
    Routing.shownOption(counted, 'month', options[0]);
    const once = read;
    expect(once).toBeGreaterThan(0);
    for (const option of options) Routing.shownOption(counted, 'month', option);
    expect(read).toBe(once);
  });

  it('keeps the search’s index from one letter to the next', async () => {
    const editor = editorOf(V8_HAND[0]);
    const inside = editor as unknown as {
      _filter: { query: string };
      _indexKept?: { index: unknown };
    };
    editor.hass = {
      states: {},
      language: 'en',
      locale: { language: 'en' },
      callWS: () => new Promise(() => {}),
      localize: () => '',
      connection: { subscribeMessage: () => new Promise(() => {}) },
    } as never;
    document.body.append(editor);
    const type = async (query: string): Promise<unknown> => {
      inside._filter = { query };
      editor.requestUpdate();
      await editor.updateComplete;
      return inside._indexKept?.index;
    };
    const first = await type('font');
    expect(first).toBeDefined();
    expect(await type('font s')).toBe(first);
  });
});
