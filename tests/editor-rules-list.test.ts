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

afterEach(() => document.body.replaceChildren());

type Editor = Awaited<ReturnType<typeof mountEditor>>;

interface Internals {
  _undo(): void;
  _redo(): void;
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

async function opened(config: Record<string, unknown> = card()): Promise<Editor> {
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
async function openRow(editor: Editor, at: number): Promise<HTMLElement & { data: object }> {
  const row = rows(editor)[at];
  if (row.querySelector('[data-rule-fields]') === null) {
    await press(editor, row.querySelector<HTMLElement>('.cal-body'));
  }
  return rows(editor)[at].querySelector('[data-rule-fields] ha-form') as HTMLElement & {
    data: object;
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

async function ruleLabelForm(editor: Editor, at: number) {
  await openRow(editor, at);
  type Form = HTMLElement & {
    data: Record<string, unknown>;
    schema: Array<{ name: string; selector: unknown }>;
  };
  return [...rows(editor)[at].querySelectorAll<Form>('[data-rule-fields] ha-form')].find((form) =>
    form.schema.some((node) => node.name === 'label_mode'),
  );
}

describe('advanced rule labels', () => {
  it('picks a person and types a picture path without rewriting an unrelated key', async () => {
    const original = {
      words: 'gym',
      label: '🏊',
      style_note: ['keep'],
      color: 'var(--cyan-color)',
    };
    const editor = await opened(card([original]));
    const form = async () => (await ruleLabelForm(editor, 0))!;
    await send(editor, await form(), { label_mode: 'image', label: '' });
    await send(editor, await form(), { label_image_source: 'person', label: '' });
    expect(reportsOf(editor)).toHaveLength(0);
    expect((await form()).schema.find((node) => node.name === 'label')?.selector).toEqual({
      entity: { filter: { domain: 'person' } },
    });
    await send(editor, await form(), { label: 'person.anna' });
    expect(storedRules(editor)).toEqual([{ ...original, label: 'person.anna' }]);

    const count = reportsOf(editor).length;
    await send(editor, await form(), { label_image_source: 'custom', label: '' });
    expect(reportsOf(editor)).toHaveLength(count);
    await send(editor, await form(), { label: '/local/portrait.svg' });
    expect(storedRules(editor)).toEqual([{ ...original, label: '/local/portrait.svg' }]);
    expect((storedEntries(lastConfig(editor))[0] as { label: string }).label).toBe('👪');
  });

  it('writes Follow Home Assistant onto the moved rule and restores its held source on Undo', async () => {
    const editor = await opened(card([SWIM, MEETING]));
    const form = (await ruleLabelForm(editor, 1))!;
    await press(editor, action(editor, 1, 'up'));
    await send(editor, form, { label_icon_source: 'home_assistant' });
    expect(storedRules(editor)).toEqual([{ ...MEETING, label: 'home-assistant' }, SWIM]);
    expect((await ruleLabelForm(editor, 0))!.schema.some((node) => node.name === 'label')).toBe(
      false,
    );
    (editor as unknown as Internals)._undo();
    await editor.updateComplete;
    expect(storedRules(editor)).toEqual([MEETING, SWIM]);
    expect((await ruleLabelForm(editor, 0))!.data).toMatchObject({
      label_icon_source: 'custom',
      label: 'mdi:briefcase',
    });

    const stale = (await ruleLabelForm(editor, 0))!;
    await press(editor, action(editor, 0, 'remove'));
    (editor as unknown as Internals)._undo();
    await editor.updateComplete;
    const count = reportsOf(editor).length;
    await send(editor, stale, { label_icon_source: 'home_assistant' });
    expect(reportsOf(editor)).toHaveLength(count);
    expect((await ruleLabelForm(editor, 0))!.data).toMatchObject({
      label_icon_source: 'custom',
      label: 'mdi:briefcase',
    });
  });

  it.each([[['mdi:run', '  ⚽  ']], [{ unknown: 'label' }], ['other:run']])(
    'does not rewrite a YAML-kept label (%j) through Match Words',
    async (label) => {
      const original = { words: 'gym', label };
      const editor = await opened(card([original]));
      expect(await ruleLabelForm(editor, 0)).toBeUndefined();
      expect(reportsOf(editor)).toHaveLength(0);
      const form = [...rows(editor)[0].querySelectorAll('ha-form')].find((node) =>
        (node as HTMLElement & { schema: Array<{ name: string }> }).schema.some(
          (field) => field.name === 'match',
        ),
      ) as HTMLElement & { data: object };
      await send(editor, form, { match: 'start' });
      expect(storedRules(editor)).toEqual([{ ...original, match: 'start' }]);
    },
  );
});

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
    const color = '{{ states("sensor.accent") }}';
    const editor = await opened(card([{ ...SWIM, color }, MEETING]));
    const form = await openRow(editor, 0);
    await send(editor, form, { words: 'pool' });
    expect(storedRules(editor)).toEqual([{ words: 'pool', label: 'mdi:swim', color }, MEETING]);
    await send(editor, await openRow(editor, 0), { label: '', match: 'whole_words' });
    expect(storedRules(editor)).toEqual([{ words: 'pool', color, match: 'whole_words' }, MEETING]);
  });

  it('moves a rule, and a change its form sends late still reaches it', async () => {
    const editor = await opened();
    const meeting = await openRow(editor, 1);
    await press(editor, action(editor, 1, 'up'));
    expect(storedRules(editor)).toEqual([MEETING, SWIM]);
    expect(titles(editor)).toEqual(['meeting', 'swim']);
    await send(editor, meeting, { words: 'team meeting' });
    expect(storedRules(editor)).toEqual([{ ...MEETING, words: 'team meeting' }, SWIM]);
  });

  it('removes a rule with a line to undo it, and a late change from it writes nothing', async () => {
    const editor = await opened();
    const swim = await openRow(editor, 0);
    await press(editor, action(editor, 0, 'remove'));
    expect(storedRules(editor)).toEqual([MEETING]);
    expect(root(editor).querySelector('[data-rules]')?.textContent).toContain('Removed swim');
    const reports = reportsOf(editor).length;
    await send(editor, swim, { words: 'red' });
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
    await send(editor, swim, { words: 'red' });
    expect(reportsOf(editor)).toHaveLength(reports);
    // Its row drawn again writes as before.
    await send(editor, await openRow(editor, 0), { words: 'pool' });
    expect(storedRules(editor)).toEqual([{ ...SWIM, words: 'pool' }, MEETING]);
  });

  it('picks a rule color, holds invalid Custom text, and restores the authored color on Undo', async () => {
    const color = 'var(--training-color)';
    const editor = await opened(card([{ ...SWIM, color }, MEETING]));
    await openRow(editor, 0);
    const panel = () => rows(editor)[0].querySelector<HTMLElement>('.color-control')!;
    const choose = (choice: string) => press(editor, panel().querySelector(`label${choice} input`));
    await press(editor, panel().querySelector('.color-toggle'));
    const custom = () =>
      panel().querySelector('.color-custom ha-form') as HTMLElement & { data: object };
    expect(custom().data).toEqual({ color });
    const n = reportsOf(editor).length;
    await send(editor, custom(), { color: 'accent' });
    expect(panel().querySelector('[role="status"]')?.textContent).toContain('Not a color');
    expect(reportsOf(editor)).toHaveLength(n);
    await choose('[data-color-row="follow-ha"]');
    expect(storedRules(editor)).toEqual([{ ...SWIM, color: 'home-assistant' }, MEETING]);
    await choose('[data-color-row="follow-card"]');
    expect(storedRules(editor)).toEqual([SWIM, MEETING]);
    (editor as unknown as Internals)._undo();
    (editor as unknown as Internals)._undo();
    await editor.updateComplete;
    expect(storedRules(editor)).toEqual([{ ...SWIM, color }, MEETING]);
  });

  it.each([
    ['home-assistant', '#222222', '#222222'],
    [undefined, 'home-assistant', '#111111'],
  ])(
    'paints rule color %s over calendar color %s without a registry color',
    async (ruleColor, calendarColor, painted) => {
      const editor = await opened({
        ...card([{ ...SWIM, color: ruleColor }], { color: calendarColor }),
        accent_color: '#111111',
      });
      await openRow(editor, 0);
      expect(rows(editor)[0].querySelector('.color-toggle .color-dot')?.getAttribute('style')).toBe(
        `--dot: ${painted}`,
      );
      expect(lastConfig(editor)).toBeUndefined();
    },
  );

  it('a delayed Custom edit follows the rule across a move but cannot write after removal and Undo', async () => {
    const editor = await opened(card([SWIM, { ...MEETING, color: '#123456' }]));
    await openRow(editor, 1);
    await press(editor, rows(editor)[1].querySelector('.color-toggle'));
    const form = rows(editor)[1].querySelector('.color-custom ha-form') as HTMLElement & {
      data: object;
    };
    await press(editor, action(editor, 1, 'up'));
    await send(editor, form, { color: '#654321' });
    expect(storedRules(editor)).toEqual([{ ...MEETING, color: '#654321' }, SWIM]);
    await press(editor, action(editor, 0, 'remove'));
    (editor as unknown as Internals)._undo();
    await editor.updateComplete;
    const n = reportsOf(editor).length;
    await send(editor, form, { color: '#abcdef' });
    expect(reportsOf(editor)).toHaveLength(n);
    expect(storedRules(editor)).toEqual([{ ...MEETING, color: '#654321' }, SWIM]);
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

  it('keeps a label the row cannot edit as written', async () => {
    const editor = await opened(card([{ words: 'gym', label: ['person.anna', 'mdi:run'] }]));
    await openRow(editor, 0);
    await press(editor, rows(editor)[0].querySelector('.color-toggle'));
    await press(editor, rows(editor)[0].querySelector('[data-swatch="teal"] input'));
    expect(storedRules(editor)).toEqual([
      { words: 'gym', label: ['person.anna', 'mdi:run'], color: 'var(--teal-color)' },
    ]);
    expect(rows(editor)[0].textContent).toContain('kept as written in YAML');
  });

  // Cleared, a path or an icon name would each read as another type than the one being edited.
  it.each(['', '/local/pictures/seed.png', 'mdi:run'])(
    'holds Text while its label becomes %j, and stores it as typed',
    async (typed) => {
      const editor = await opened(card([{ words: 'gym', label: '👪' }]));
      await send(editor, await openRow(editor, 0), { label: typed });
      expect(storedRules(editor)).toEqual([
        typed === '' ? { words: 'gym' } : { words: 'gym', label: typed },
      ]);
      expect((await openRow(editor, 0)).data).toMatchObject({ label_mode: 'text', label: typed });
      (editor as unknown as Internals)._undo();
      await editor.updateComplete;
      expect(storedRules(editor)).toEqual([{ words: 'gym', label: '👪' }]);
      expect((await openRow(editor, 0)).data).toMatchObject({ label_mode: 'text', label: '👪' });
    },
  );

  it('brings back the type a label was edited under on Undo and Redo', async () => {
    const editor = await opened(card([{ words: 'gym', label: '👪' }]));
    await send(editor, await openRow(editor, 0), { label: '/local/pictures/seed.png' });
    await send(editor, await openRow(editor, 0), { label_mode: 'icon' });
    (editor as unknown as Internals)._undo();
    await editor.updateComplete;
    expect(storedRules(editor)).toEqual([{ words: 'gym', label: '👪' }]);
    expect((await openRow(editor, 0)).data).toMatchObject({ label_mode: 'text', label: '👪' });
    (editor as unknown as Internals)._redo();
    await editor.updateComplete;
    expect((await openRow(editor, 0)).data).toMatchObject({
      label_mode: 'text',
      label: '/local/pictures/seed.png',
    });
  });

  it('holds the label type across a color change made between a label edit and Undo', async () => {
    const path = '/local/pictures/seed.png';
    const teal = 'var(--teal-color)';
    const editor = await opened(card([{ words: 'gym', label: '👪' }]));
    await send(editor, await openRow(editor, 0), { label: path });
    await press(editor, rows(editor)[0].querySelector('.color-toggle'));
    await press(editor, rows(editor)[0].querySelector('[data-swatch="teal"] input'));
    expect(storedRules(editor)).toEqual([{ words: 'gym', label: path, color: teal }]);
    await send(editor, await openRow(editor, 0), { label_mode: 'icon' });
    // The color is its own step, and every step brings back the type held when it was made.
    for (const [step, label, color] of [
      ['_undo', path, undefined],
      ['_undo', '👪', undefined],
      ['_redo', path, undefined],
      ['_redo', path, teal],
    ] as const) {
      (editor as unknown as Internals)[step]();
      await editor.updateComplete;
      expect(storedRules(editor)).toEqual([{ words: 'gym', label, ...(color && { color }) }]);
      expect((await openRow(editor, 0)).data).toMatchObject({ label_mode: 'text', label });
    }
  });

  it('keeps a newly chosen type when a closed form sends a change late', async () => {
    const editor = await opened(card([{ words: 'gym', label: '👪' }]));
    const closed = await openRow(editor, 0);
    await press(editor, rows(editor)[0].querySelector<HTMLElement>('.cal-body'));
    await send(editor, await openRow(editor, 0), { label_mode: 'icon' });
    await send(editor, closed, { words: 'pool' });
    expect(storedRules(editor)).toEqual([{ words: 'pool', label: '👪' }]);
    expect((await openRow(editor, 0)).data).toMatchObject({ label_mode: 'icon' });
  });

  it('gives a pasted rule the control its own label reads as', async () => {
    const run = { words: 'run', label: 'mdi:run' };
    const editor = await mountEditor({
      config_version: Config.CURRENT_CONFIG_VERSION,
      profiles: [
        {
          name: 'Family',
          calendars: [
            { entity: 'calendar.family', rules: [run] },
            { entity: 'calendar.anna', rules: [{ words: 'gym', label: '👪' }] },
          ],
        },
      ],
    });
    const [from, to] = keysOf(editor, 'entry');
    await goEntry(editor, to);
    await send(editor, await openRow(editor, 0), { words: 'swim' });
    const internals = editor as unknown as {
      _copyEntry(key: number): void;
      _pasteEntry(key: number): void;
    };
    internals._copyEntry(from);
    internals._pasteEntry(to);
    await editor.updateComplete;
    expect((await openRow(editor, 0)).data).toMatchObject({
      label_mode: 'icon',
      label: 'mdi:run',
    });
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
