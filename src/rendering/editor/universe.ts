/**
 * The universe: every card and calendar field the editor can build in a workspace, gated or not.
 *
 * It is what the gate corpus (`gates.ts` › `corpus`) builds between all of its states. So a field in
 * the universe but not present is gated, and a field outside the universe belongs to another layout.
 *
 * The corpus itself is never walked here: some 1,250 cards, of which a layout gets a new field from
 * about 30, and it would run on somebody's first press. A gate says which fields it withholds, so a
 * field is on the fresh card's panel, else on the one its own gate opens, else on a card with to-do
 * lists. `tests/editor-universe.test.ts` holds the answers to the whole walk, field by field.
 *
 * A module of its own because it reads both: the gates open through the builders `field-index.ts`
 * indexes, so the universe cannot live in either without the two importing each other. The build fails
 * on an import cycle (`rollup.config.mjs` › `failOnCycle`).
 */

import {
  type FieldId,
  type FieldIndex,
  type IndexedField,
  entityFieldIndex,
  entrySchema,
  keysWritten,
  panelFieldIndex,
  parseFieldId,
  schemaCtx,
} from './field-index';
import {
  ENTRY_GATES,
  GATES,
  type Gate,
  applyFieldEdit,
  freshConfig,
  freshTodoConfig,
  openingEdits,
} from './gates';
import { placed } from './pages';
import { PANELS, type SchemaCtx } from './panels';
import * as Workspace from './workspace';
import type * as Types from '../../config/types';
import { VIEWS } from '../../config/view';

/** The scope of a calendar entry's fields, whose form is no panel. */
const ENTRY = 'calendar';
const SCOPES: ReadonlyArray<string> = [...PANELS.map((panel) => panel.id), ENTRY];

/** One of the cards the universe is read from. */
interface Card {
  readonly key: string;
  /** The panels it can add a field to. */
  readonly scopes: ReadonlyArray<string>;
  /** What its gate withholds, all it can add; none where that isn't said. */
  readonly fields: ReadonlyArray<FieldId>;
  /** The card, or undefined where the workspace doesn't offer what opens it. */
  readonly open: (workspace: Workspace.EditorWorkspace) => Types.Config | undefined;
}

const scopesOf = (gate: Gate): string[] => {
  const scopes = new Set(gate.fields.map((id) => parseFieldId(id).scope));
  return SCOPES.filter((scope) => scopes.has(scope));
};

/** One object, so the edits that open the gates share what is derived from it. */
let fresh: Types.Config | undefined;
const freshCard = (): Types.Config => (fresh ??= freshConfig(VIEWS[0]));

/** A card with to-do lists beside its calendar, which builds every field one with lists alone does. */
const todoCard = (workspace: Workspace.EditorWorkspace): Types.Config =>
  freshTodoConfig('mixed', Workspace.baseViewForWorkspace(workspace));

/** The cards on the way to a gate, by the edits made: many gates begin with the same one. */
const steps = new Map<string, Types.Config | undefined>();

/** The fresh card after some edits made in a workspace, or undefined where it doesn't offer one. */
function opening(
  workspace: Workspace.EditorWorkspace,
  edits: ReturnType<typeof openingEdits>,
): Types.Config | undefined {
  if (edits.length === 0) return freshCard();
  const key = JSON.stringify([workspace, edits]);
  if (!steps.has(key)) {
    const before = opening(workspace, edits.slice(0, -1));
    const [id, value] = edits[edits.length - 1];
    steps.set(key, before && applyFieldEdit(before, workspace, id, value));
  }
  return steps.get(key);
}

/** In the corpus's order: the fresh card, each gate opened from it, then the cards with to-do lists. */
const CARDS: ReadonlyArray<Card> = [
  { key: 'fresh', scopes: SCOPES, fields: [], open: freshCard },
  ...[...Object.entries(GATES), ...Object.entries(ENTRY_GATES)].flatMap(([name, gate]) =>
    Array.from({ length: Math.max(1, gate.anyOf?.length ?? 0) }, (_, branch): Card => ({
      key: `${name} ${branch}`,
      scopes: scopesOf(gate),
      fields: gate.fields,
      open: (workspace) => opening(workspace, openingEdits(gate, branch)),
    })),
  ),
  { key: 'to-do lists', scopes: SCOPES, fields: [], open: todoCard },
  {
    key: 'to-do lists, toolbar',
    scopes: SCOPES,
    fields: [],
    open: (workspace) => applyFieldEdit(todoCard(workspace), workspace, 'card:toolbar.show', true),
  },
];

/** The cards each gated field may be on, by its own gates. */
const OPENED = new Map<FieldId, Card[]>();
for (const [name, gate] of [...Object.entries(GATES), ...Object.entries(ENTRY_GATES)]) {
  const cards = CARDS.filter(({ key }) => key.startsWith(`${name} `));
  for (const id of gate.fields) OPENED.set(id, [...(OPENED.get(id) ?? []), ...cards]);
}
// What a card with to-do lists alone draws.
for (const id of placed().keys()) {
  const { dataPath, name } = parseFieldId(id);
  if (dataPath[0] === 'todos' || name === 'todos' || name === 'day_line_mode') {
    OPENED.set(id, [...(OPENED.get(id) ?? []), ...CARDS.slice(-2)]);
  }
}

/** The cards opened so far, by workspace: no language is in them. */
const opened = new Map<string, Types.Config | undefined>();

function configOf(card: Card, workspace: Workspace.EditorWorkspace): Types.Config | undefined {
  const key = `${workspace} ${card.key}`;
  if (!opened.has(key)) opened.set(key, card.open(workspace));
  return opened.get(key);
}

/** A workspace's fields, each built once it is asked for, and all of them once they are listed. */
class Universe implements ReadonlyMap<FieldId, IndexedField> {
  private readonly _found = new Map<FieldId, IndexedField | undefined>();
  private readonly _panels = new Map<string, ReadonlyMap<FieldId, IndexedField>>();
  private readonly _ctxs = new Map<Card, SchemaCtx | undefined>();
  private _all: ReadonlyMap<FieldId, IndexedField> | undefined;

  constructor(
    private readonly _language: string,
    private readonly _workspace: Workspace.EditorWorkspace,
  ) {}

  get(id: FieldId): IndexedField | undefined {
    if (this._all) return this._all.get(id);
    if (!this._found.has(id)) this._found.set(id, this._find(id));
    return this._found.get(id);
  }

  has(id: FieldId): boolean {
    return this.get(id) !== undefined;
  }

  private _find(id: FieldId): IndexedField | undefined {
    const { scope } = parseFieldId(id);
    if (!SCOPES.includes(scope)) return undefined;
    for (const card of [CARDS[0], ...(OPENED.get(id) ?? [])]) {
      const field = this._panel(card, scope).get(id);
      if (field) return field;
    }
    return undefined;
  }

  /** One panel, or a calendar's form, as built on one of the cards. */
  private _panel(card: Card, scope: string): ReadonlyMap<FieldId, IndexedField> {
    const key = `${card.key} ${scope}`;
    let fields = this._panels.get(key);
    if (fields === undefined) this._panels.set(key, (fields = this._build(card, scope)));
    return fields;
  }

  private _ctx(card: Card): SchemaCtx | undefined {
    if (!this._ctxs.has(card)) {
      const config = configOf(card, this._workspace);
      this._ctxs.set(card, config && schemaCtx(config, this._workspace, this._language));
    }
    return this._ctxs.get(card);
  }

  private _build(card: Card, scope: string): ReadonlyMap<FieldId, IndexedField> {
    const ctx = this._ctx(card);
    if (ctx === undefined) return new Map();
    if (scope !== ENTRY) return panelFieldIndex(ctx, scope).fields;
    const [entry] = ctx.rawConfig!.entities;
    return entry === undefined ? new Map() : entityFieldIndex(entrySchema(entry, ctx)).fields;
  }

  private get _whole(): ReadonlyMap<FieldId, IndexedField> {
    if (this._all) return this._all;
    const all = new Map<FieldId, IndexedField>();
    for (const card of CARDS) {
      if (card.fields.length > 0 && card.fields.every((id) => all.has(id))) continue;
      for (const scope of card.scopes) {
        for (const [id, field] of this._panel(card, scope)) {
          // By its own gate first, as it is found alone: a control can differ from choice to choice.
          if (!all.has(id)) all.set(id, this._find(id) ?? field);
        }
      }
    }
    return (this._all = all);
  }

  get size(): number {
    return this._whole.size;
  }

  forEach(...args: Parameters<ReadonlyMap<FieldId, IndexedField>['forEach']>): void {
    this._whole.forEach(...args);
  }

  entries() {
    return this._whole.entries();
  }

  keys() {
    return this._whole.keys();
  }

  values() {
    return this._whole.values();
  }

  [Symbol.iterator]() {
    return this._whole[Symbol.iterator]();
  }
}

/** What a field writes in a workspace, told by its id. */
export interface Writer {
  readonly id: FieldId;
  readonly dataPath: ReadonlyArray<string>;
  readonly name: string;
  readonly configKeys: ReadonlyArray<string>;
}

const writers = new Map<Workspace.EditorWorkspace, ReadonlyArray<Writer>>();

/**
 * Every card and calendar field some page draws, with what it writes in a workspace, whether or not it
 * is offered there: nothing is built for it, so ask the universe for the few that matter.
 *
 * @param workspace - Editing workspace
 * @returns The fields, in the page registry's order
 */
export function writersIn(workspace: Workspace.EditorWorkspace): ReadonlyArray<Writer> {
  let known = writers.get(workspace);
  if (known === undefined) {
    known = [...placed().keys()].flatMap((id): Writer[] => {
      const { scope, dataPath, name } = parseFieldId(id);
      if (!SCOPES.includes(scope)) return [];
      return [{ id, dataPath, name, configKeys: keysWritten(id, workspace) }];
    });
    writers.set(workspace, known);
  }
  return known;
}

/** Universes already begun, by language and workspace. */
const universes = new Map<string, FieldIndex>();

/**
 * The universe for a workspace: every card and calendar field some card builds there, the fresh one
 * and every gate opened by edits made in this workspace.
 *
 * Opened through routing rather than by raw patches, so a value Grid or Columns defaults
 * differently lands in that layout's own block, and Grid's location fields open there.
 * Toolbar buttons are not in it: each button is a row of four ungated fields.
 *
 * Asking for a field costs a panel or two; listing them costs a hundred, so list them only for what
 * shows them all.
 *
 * @param language - Language the nodes are labeled in
 * @param workspace - Editing workspace
 * @returns Fields by id
 */
export function universeIndex(language: string, workspace: Workspace.EditorWorkspace): FieldIndex {
  const cacheKey = `${language}\u0000${workspace}`;
  let known = universes.get(cacheKey);
  if (known === undefined) {
    universes.set(cacheKey, (known = { fields: new Universe(language, workspace) }));
  }
  return known;
}
