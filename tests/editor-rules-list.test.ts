/**
 * A calendar entry's rules in the editor (`rules.ts`, `views/rules.ts`): the list under Name &
 * Look, its rows keyed as the toolbar's own buttons are, each change one undo step, and Fold Into
 * Rules on a profile's page. The rows are the editor's own rather than registry fields, so search
 * finds the section through a row of its own.
 */
import { afterEach, describe, expect, it } from 'vitest';

import {
  chooseResult,
  goEntry,
  goOverview,
  keysOf,
  lastConfig,
  mountEditor,
  ownerOfEntryKey,
  reportsOf,
  resultRows,
  searchFor,
  storedEntries,
} from './helpers/editor-host';
import * as Config from '../src/config/config';
import { wordPattern } from '../src/utils/word-match';

afterEach(() => document.body.replaceChildren());

type Editor = Awaited<ReturnType<typeof mountEditor>>;

interface Internals {
  _undo(): void;
}

const SWIM = { words: 'swim', label: 'mdi:swim' };
const MEETING = { words: 'meeting', label: 'mdi:briefcase' };

/** A card with one calendar and its rules. */
function card(rules: unknown[] = [SWIM, MEETING], extra: Record<string, unknown> = {}) {
  return {
    config_version: Config.CURRENT_CONFIG_VERSION,
    profiles: [
      {
        name: 'Family',
        color: '#00897b',
        calendars: [{ entity: 'calendar.family', label: '👪', rules, ...extra }],
      },
    ],
  };
}

const root = (editor: Editor) => editor.shadowRoot!;
const rows = (editor: Editor) => [...root(editor).querySelectorAll<HTMLElement>('.rule-row')];
const titles = (editor: Editor) =>
  rows(editor).map((row) => row.querySelector('.cal-title')?.textContent?.trim());

/** The rules the editor last reported for the calendar's first entry. */
function storedRules(editor: Editor): unknown {
  const [entry] = storedEntries(lastConfig(editor)) as Array<Record<string, unknown>>;
  return typeof entry === 'string' ? undefined : entry.rules;
}

async function opened(config = card()): Promise<Editor> {
  const editor = await mountEditor(config);
  await goEntry(editor, keysOf(editor, 'entry')[0]);
  return editor;
}

async function press(editor: Editor, control: HTMLElement | null | undefined): Promise<void> {
  expect(control, 'the control is drawn').toBeTruthy();
  control!.click();
  await editor.updateComplete;
}

/** Opens a rule's row and returns its form. */
async function openRow(
  editor: Editor,
  at: number,
): Promise<HTMLElement & { data: Record<string, unknown>; error?: Record<string, string> }> {
  const row = rows(editor)[at];
  if (row.querySelector('[data-rule-fields]') === null) {
    await press(editor, row.querySelector<HTMLElement>('.cal-body'));
  }
  return rows(editor)[at].querySelector('[data-rule-fields] ha-form') as HTMLElement & {
    data: Record<string, unknown>;
    error?: Record<string, string>;
  };
}

async function send(editor: Editor, form: HTMLElement & { data: object }, change: object) {
  form.dispatchEvent(
    new CustomEvent('value-changed', {
      detail: { value: { ...form.data, ...change } },
      bubbles: true,
      composed: true,
    }),
  );
  await editor.updateComplete;
}

const action = (editor: Editor, at: number, move: 'up' | 'down' | 'remove') =>
  move === 'remove'
    ? rows(editor)[at].querySelector<HTMLElement>('.button-actions .destructive')
    : rows(editor)[at].querySelector<HTMLElement>(`[data-move="${move}"]`);

describe('the rules list', () => {
  it('draws a row per rule under Name & Look, with Add Rule after them', async () => {
    const editor = await opened();
    expect(root(editor).querySelector('[data-rules] .rules-title')?.textContent).toBe(
      'Label & Color by Words',
    );
    expect(titles(editor)).toEqual(['swim', 'meeting']);
    expect(root(editor).querySelector('[data-focus="add-rule"]')).not.toBeNull();
  });

  it('adds a rule, open for its words, as one step Undo takes back', async () => {
    const editor = await opened();
    await press(editor, root(editor).querySelector('[data-focus="add-rule"]'));
    expect(storedRules(editor)).toEqual([SWIM, MEETING, { words: '' }]);
    expect(titles(editor)).toEqual(['swim', 'meeting', 'No words yet']);
    expect(rows(editor)[2].querySelector('[data-rule-fields]')).not.toBeNull();
    (editor as unknown as Internals)._undo();
    await editor.updateComplete;
    expect(storedRules(editor)).toEqual([SWIM, MEETING]);
  });

  it('writes only what a form changed, and empties a field by leaving it out', async () => {
    const editor = await opened();
    const form = await openRow(editor, 0);
    await send(editor, form, { words: ['pool'], color: ' teal ' });
    expect(storedRules(editor)).toEqual([
      { words: 'pool', label: 'mdi:swim', color: 'teal' },
      MEETING,
    ]);
    await send(editor, await openRow(editor, 0), { label: '', match: 'whole_words' });
    expect(storedRules(editor)).toEqual([
      { words: 'pool', color: 'teal', match: 'whole_words' },
      MEETING,
    ]);
  });

  it('moves a rule, and a change its form sends late still reaches it', async () => {
    const editor = await opened();
    const meeting = await openRow(editor, 1);
    await press(editor, action(editor, 1, 'up'));
    expect(storedRules(editor)).toEqual([MEETING, SWIM]);
    expect(titles(editor)).toEqual(['meeting', 'swim']);
    await send(editor, meeting, { color: 'navy' });
    expect(storedRules(editor)).toEqual([{ ...MEETING, color: 'navy' }, SWIM]);
  });

  it('removes a rule with a line to undo it, and a late change from it writes nothing', async () => {
    const editor = await opened();
    const swim = await openRow(editor, 0);
    await press(editor, action(editor, 0, 'remove'));
    expect(storedRules(editor)).toEqual([MEETING]);
    expect(root(editor).querySelector('[data-rules]')?.textContent).toContain('Removed swim');
    const reports = reportsOf(editor).length;
    await send(editor, swim, { color: 'red' });
    expect(reportsOf(editor)).toHaveLength(reports);
    (editor as unknown as Internals)._undo();
    await editor.updateComplete;
    expect(storedRules(editor)).toEqual([SWIM, MEETING]);
  });

  it('keeps a form drawn before a removal from writing once Undo brings the rule back', async () => {
    const editor = await opened();
    const swim = await openRow(editor, 0);
    await press(editor, action(editor, 0, 'remove'));
    (editor as unknown as Internals)._undo();
    await editor.updateComplete;
    expect(storedRules(editor)).toEqual([SWIM, MEETING]);
    const reports = reportsOf(editor).length;
    await send(editor, swim, { color: 'red' });
    expect(reportsOf(editor)).toHaveLength(reports);
    // Its row drawn again writes as before.
    await send(editor, await openRow(editor, 0), { color: 'teal' });
    expect(storedRules(editor)).toEqual([{ ...SWIM, color: 'teal' }, MEETING]);
  });

  it('keeps a rule the card cannot read as written, with no form to write over it', async () => {
    const editor = await opened(card([['swim', 'mdi:swim'], SWIM]));
    await press(editor, rows(editor)[0].querySelector<HTMLElement>('.cal-body'));
    expect(rows(editor)[0].querySelector('ha-form')).toBeNull();
    expect(rows(editor)[0].textContent).toContain('kept as written in YAML');
  });

  it('closes its rows on a change from outside, and a form left open writes nothing', async () => {
    const editor = await opened();
    const swim = await openRow(editor, 0);
    editor.setConfig(card([MEETING, SWIM]));
    await editor.updateComplete;
    await goEntry(editor, keysOf(editor, 'entry')[0]);
    expect(root(editor).querySelectorAll('[data-rule-fields]')).toHaveLength(0);
    const before = JSON.stringify(lastConfig(editor));
    await send(editor, swim, { color: 'red' });
    expect(JSON.stringify(lastConfig(editor))).toBe(before);
  });

  it('says a private calendar keeps its look', async () => {
    const editor = await opened(card([SWIM], { private: true }));
    expect(root(editor).querySelector('.rules-note')?.textContent).toContain('do nothing');
  });

  it('marks a rule whose words the card cannot read', async () => {
    const editor = await opened(card([{ words: '(swim', label: 'mdi:swim' }]));
    expect(rows(editor)[0].querySelector('.cal-summary')?.textContent).toContain(
      'Not words the card can read',
    );
  });

  it('writes literal alternatives at the top level and undoes the word edit in one step', async () => {
    const original = { words: 'bike', match: 'whole_words', label: 'mdi:bike' };
    const editor = await opened(card([original]));
    const form = await openRow(editor, 0);
    expect(form.data).toMatchObject({ words_mode: 'literal', words: ['bike'] });
    expect(reportsOf(editor)).toHaveLength(0);
    await send(editor, form, { words: ['bike', ''] });
    expect(form.data.words).toEqual(['bike', '']);
    expect(reportsOf(editor)).toHaveLength(0);
    await send(editor, form, { words: ['bike', '#pick up', 'A|B (1)+'] });
    const saved = (storedRules(editor) as Array<{ words: string }>)[0];
    const matches = wordPattern(saved.words, 'whole_words');
    expect(matches.test('plan#pick up today')).toBe(true);
    expect(matches.test('A|B (1)+level')).toBe(true);
    expect(matches.test('bikeshed')).toBe(false);
    const pattern = String.raw`bike|#pick up|A\|B \(1\)\+`;
    expect(storedRules(editor)).toEqual([{ ...original, words: pattern }]);
    (editor as unknown as Internals)._undo();
    await editor.updateComplete;
    expect(storedRules(editor)).toEqual([original]);
  });

  it.each([String.raw`^A\|B|(?:Tennis|Swimming)$`, '(swim', String.raw`cycling\/running`])(
    'round-trips the exact pattern %s through format changes and unrelated edits',
    async (words) => {
      const original = { words, label: 'mdi:swim' };
      const editor = await opened(card([original]));
      let form = await openRow(editor, 0);
      if (form.data.words_mode === 'literal') {
        await send(editor, form, { words_mode: 'regex' });
        form = await openRow(editor, 0);
      }
      expect(form.data).toMatchObject({ words_mode: 'regex', words });
      expect(form.error?.words !== undefined).toBe(words === '(swim');
      expect(reportsOf(editor)).toHaveLength(0);
      await send(editor, form, { match: 'start' });
      expect(storedRules(editor)).toEqual([{ ...original, match: 'start' }]);
      await send(editor, form, { words: 'pool' });
      expect(storedRules(editor)).toEqual([{ ...original, words: 'pool', match: 'start' }]);
      expect((await openRow(editor, 0)).data.words_mode).toBe('regex');
      (editor as unknown as Internals)._undo();
      await editor.updateComplete;
      expect(storedRules(editor)).toEqual([{ ...original, match: 'start' }]);
    },
  );

  it('keeps a label the row cannot edit as written', async () => {
    const editor = await opened(card([{ words: 'gym', label: ['person.anna', 'mdi:run'] }]));
    const form = await openRow(editor, 0);
    await send(editor, form, { color: 'teal' });
    expect(storedRules(editor)).toEqual([
      { words: 'gym', label: ['person.anna', 'mdi:run'], color: 'teal' },
    ]);
    expect(rows(editor)[0].textContent).toContain('kept as written in YAML');
  });
});

describe('search', () => {
  it.each(['keyword', 'label by word', 'rules', 'Label & Color'])(
    'finds the rules section for "%s"',
    async (query) => {
      const editor = await mountEditor(card());
      await searchFor(editor, query);
      const key = `result:calendar:rules:${keysOf(editor, 'entry')[0]}`;
      expect(resultRows(editor).map((row) => row.key)).toContain(key);
    },
  );

  it('opens the entry page at the section', async () => {
    const editor = await mountEditor(card());
    await searchFor(editor, 'keyword');
    await chooseResult(editor, `result:calendar:rules:${keysOf(editor, 'entry')[0]}`);
    await editor.updateComplete;
    expect(root(editor).querySelector('[data-rules]')).not.toBeNull();
  });
});

describe('Fold Into Rules', () => {
  const table = {
    config_version: Config.CURRENT_CONFIG_VERSION,
    filter_duplicates: true,
    profiles: [
      {
        name: 'Family',
        color: '#00897b',
        calendars: [
          { entity: 'calendar.family', allowlist: 'swim', label: 'mdi:swim' },
          { entity: 'calendar.family', allowlist: 'meeting', label: 'mdi:briefcase' },
          { entity: 'calendar.family', blocklist: 'swim|meeting' },
        ],
      },
    ],
  };

  async function profilePage(editor: Editor): Promise<void> {
    await goOverview(editor);
    const owner = ownerOfEntryKey(editor, keysOf(editor, 'entry')[0]);
    await press(editor, root(editor).querySelector(`[data-focus="profile-row:${owner}"]`));
  }

  it('is offered on the profile page and folds as one step Undo takes back', async () => {
    const editor = await mountEditor(table);
    const kept = keysOf(editor, 'entry')[2];
    await profilePage(editor);
    const offer = root(editor).querySelector('[data-fold-offer]');
    expect(offer?.textContent).toContain('These 3 entries');
    await press(editor, offer?.querySelector('button'));
    expect(storedEntries(lastConfig(editor))).toEqual([
      { entity: 'calendar.family', rules: [SWIM, MEETING] },
    ]);
    expect(keysOf(editor, 'entry')).toEqual([kept]);
    expect(root(editor).querySelector('[data-fold-offer]')).toBeNull();
    (editor as unknown as Internals)._undo();
    await editor.updateComplete;
    expect(storedEntries(lastConfig(editor))).toHaveLength(3);
  });

  it('is not offered for a calendar listed once', async () => {
    const editor = await mountEditor(card());
    await profilePage(editor);
    expect(root(editor).querySelector('[data-fold-offer]')).toBeNull();
  });
});
