/**
 * A calendar entry's rules in the editor (`rules.ts`, `views/rules.ts`): the list under Name &
 * Look, its rows keyed as the toolbar's own buttons are, each change one undo step, and Fold Into
 * Rules on a profile's page. The rows are the editor's own rather than registry fields, so search
 * finds the section through a row of its own.
 */
import { afterEach, describe, expect, it } from 'vitest';

import {
  chooseResult,
  fakeHass,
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
import { editableWordTerms } from '../src/rendering/editor/rules';
import { wordPattern } from '../src/utils/word-match';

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
const wordsToggle = (editor: Editor, at: number) =>
  rows(editor)[at].querySelector<HTMLButtonElement>('.word-mode');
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
async function openRow(
  editor: Editor,
  at: number,
  form = 'words',
): Promise<
  HTMLElement & {
    data: Record<string, unknown>;
    error?: Record<string, string>;
    schema: Array<{ name: string; selector: unknown }>;
  }
> {
  const row = rows(editor)[at];
  if (row.querySelector('[data-rule-fields]') === null) {
    await press(editor, row.querySelector<HTMLElement>('.cal-body'));
  }
  return rows(editor)[at].querySelector(`ha-form[data-rule-${form}]`) as HTMLElement & {
    data: Record<string, unknown>;
    error?: Record<string, string>;
    schema: Array<{ name: string; selector: unknown }>;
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
  const form = await openRow(editor, at, 'settings');
  return form.schema.some((node) => node.name === 'label_mode') ? form : undefined;
}

describe('advanced rule labels', () => {
  it.each([
    { mode: 'image', original: '/local/gym.png', drafts: ['person.a', 'person.anna'] },
    { mode: 'icon', original: 'mdi:run', drafts: ['run'] },
  ])(
    'keeps the typed draft visible in the selected $mode picker',
    async ({ mode, original, drafts }) => {
      const editor = await opened(card([{ words: 'gym', label: original }]));
      for (const label of drafts) {
        await send(editor, await openRow(editor, 0, 'settings'), { label });
        expect(storedRules(editor)).toEqual([{ words: 'gym', label }]);
        expect((await openRow(editor, 0, 'settings')).data).toMatchObject({
          label_mode: mode,
          [mode === 'image' ? 'label_image_source' : 'label_icon_source']: 'custom',
          label,
        });
      }
    },
  );

  it('keeps label sources and drafts on the settings frame, separately from Words', async () => {
    const editor = await opened();
    const words = await openRow(editor, 0);
    const settings = await openRow(editor, 0, 'settings');
    await send(editor, words, { words: ['pool', ''], label_mode: 'text', label: 'Ignored' });
    expect(storedRules(editor)).toEqual([{ ...SWIM, words: 'pool' }, MEETING]);
    expect(settings.data).toMatchObject({ label_mode: 'icon', label_icon_source: 'custom' });

    await send(editor, settings, { label_icon_source: 'home_assistant', words: ['Ignored'] });
    expect(storedRules(editor)).toEqual([
      { ...SWIM, words: 'pool', label: 'home-assistant' },
      MEETING,
    ]);
    expect(words.data.words).toEqual(['pool', '']);
    (editor as unknown as Internals)._undo();
    await editor.updateComplete;
    expect(storedRules(editor)).toEqual([{ ...SWIM, words: 'pool' }, MEETING]);
    expect(settings.data).toMatchObject({ label_mode: 'icon', label_icon_source: 'custom' });
  });

  it('picks a person and types a picture path without rewriting an unrelated key', async () => {
    const original = {
      words: 'gym',
      label: '🏊',
      style_note: ['keep'],
      color: 'var(--cyan-color)',
    };
    const editor = await mountEditor(card([original]), {
      hass: fakeHass({
        states: {
          'person.anna': {
            entity_id: 'person.anna',
            state: 'home',
            attributes: { friendly_name: 'Anna' },
          },
        },
      }),
    });
    await goEntry(editor, keysOf(editor, 'entry')[0]);
    const withoutLabel = { words: 'gym', style_note: ['keep'], color: 'var(--cyan-color)' };
    const form = async () => (await ruleLabelForm(editor, 0))!;
    await send(editor, await form(), { label_mode: 'icon' });
    expect(storedRules(editor)).toEqual([withoutLabel]);
    expect((await form()).data).toMatchObject({ label_mode: 'icon', label: '' });
    await send(editor, await form(), { label_mode: 'image', label: '' });
    expect((await form()).data.label).toBe('');
    await send(editor, await form(), { label_image_source: 'person', label: '' });
    expect(reportsOf(editor)).toHaveLength(1);
    expect(storedRules(editor)).toEqual([withoutLabel]);
    expect((await form()).schema.find((node) => node.name === 'label')?.selector).toEqual({
      entity: { filter: { domain: 'person' } },
    });
    await send(editor, await form(), { label: 'person.anna' });
    expect(storedRules(editor)).toEqual([{ ...original, label: 'person.anna' }]);

    await send(editor, await form(), { label_image_source: 'custom', label: '' });
    expect(storedRules(editor)).toEqual([withoutLabel]);
    expect((await form()).data.label).toBe('');
    await send(editor, await form(), { label: '/local/portrait.svg' });
    expect(storedRules(editor)).toEqual([{ ...original, label: '/local/portrait.svg' }]);
    expect((storedEntries(lastConfig(editor))[0] as { label: string }).label).toBe('👪');
  });

  it('previews resolved sources and reopens custom icon namespaces without changing YAML', async () => {
    if (!customElements.get('ha-icon'))
      customElements.define('ha-icon', class extends HTMLElement {});
    const labels = ['home-assistant', 'person.anna', 'phu:pool', 'fas:person-swimming'];
    const editor = await mountEditor(card(labels.map((label) => ({ words: 'gym', label }))), {
      hass: fakeHass({
        states: {
          'calendar.family': {
            entity_id: 'calendar.family',
            state: 'off',
            attributes: { icon: 'mdi:calendar' },
          },
          'person.anna': {
            entity_id: 'person.anna',
            state: 'home',
            attributes: { entity_picture: '/local/anna.png' },
          },
        },
      }),
    });
    await goEntry(editor, keysOf(editor, 'entry')[0]);
    const iconAt = (at: number) =>
      rows(editor)[at].querySelector<HTMLElement & { icon: string }>('.cal-badge ha-icon')?.icon;
    expect(iconAt(0)).toBe('mdi:calendar');
    expect(rows(editor)[1].querySelector('.cal-badge img')?.getAttribute('src')).toBe(
      '/local/anna.png',
    );
    expect(iconAt(2)).toBe('phu:pool');
    expect(iconAt(3)).toBe('fas:person-swimming');
    for (const at of [2, 3]) {
      const form = await ruleLabelForm(editor, at);
      expect(form?.data.label).toBe(labels[at]);
      expect(form?.schema.find((field) => field.name === 'label')?.selector).toEqual({ icon: {} });
    }
    const followed = (await ruleLabelForm(editor, 0))!;
    await send(editor, followed, { label_icon_source: 'custom' });
    expect((await ruleLabelForm(editor, 0))!.data).toMatchObject({
      label_icon_source: 'custom',
      label: 'mdi:calendar',
    });
    expect((storedRules(editor) as unknown[])[0]).toEqual({
      words: 'gym',
      label: 'mdi:calendar',
    });
    await send(editor, (await ruleLabelForm(editor, 0))!, { label: 'phu:pool' });
    expect((storedRules(editor) as unknown[])[0]).toEqual({ words: 'gym', label: 'phu:pool' });
    (editor as unknown as Internals)._undo();
    await editor.updateComplete;
    expect((storedRules(editor) as unknown[])[0]).toEqual({
      words: 'gym',
      label: 'mdi:calendar',
    });
    expect((await ruleLabelForm(editor, 0))!.data).toMatchObject({
      label_icon_source: 'custom',
      label: 'mdi:calendar',
    });
    (editor as unknown as Internals)._undo();
    await editor.updateComplete;
    expect((storedRules(editor) as unknown[])[0]).toEqual({
      words: 'gym',
      label: 'home-assistant',
    });
    expect((await ruleLabelForm(editor, 0))!.data).toMatchObject({
      label_icon_source: 'home_assistant',
    });
    (editor as unknown as Internals)._redo();
    await editor.updateComplete;
    expect((storedRules(editor) as unknown[])[0]).toEqual({ words: 'gym', label: 'mdi:calendar' });
    expect((await ruleLabelForm(editor, 0))!.data).toMatchObject({
      label_icon_source: 'custom',
      label: 'mdi:calendar',
    });
  });

  it.each(['text', 'image'])(
    'removes a followed icon when the %s picker starts empty',
    async (mode) => {
      const original = { words: 'gym', label: 'home-assistant' };
      const editor = await opened(card([original]));
      const settings = () => openRow(editor, 0, 'settings');
      await send(editor, await settings(), { label_mode: mode });
      expect(reportsOf(editor)).toHaveLength(1);
      expect(storedRules(editor)).toEqual([{ words: 'gym' }]);
      expect((await settings()).data).toMatchObject({ label_mode: mode, label: '' });
      (editor as unknown as Internals)._undo();
      await editor.updateComplete;
      expect(storedRules(editor)).toEqual([original]);
      expect((await settings()).data).toMatchObject({
        label_mode: 'icon',
        label_icon_source: 'home_assistant',
      });
      (editor as unknown as Internals)._redo();
      await editor.updateComplete;
      expect(storedRules(editor)).toEqual([{ words: 'gym' }]);
      expect((await settings()).data).toMatchObject({ label_mode: mode, label: '' });
    },
  );

  it('undoes each empty type or source choice without emitting YAML', async () => {
    const editor = await opened(card([{ words: 'gym' }]));
    const settings = () => openRow(editor, 0, 'settings');
    await send(editor, await settings(), { label_mode: 'text' });
    await send(editor, await settings(), { label_mode: 'image' });
    await send(editor, await settings(), { label_image_source: 'person' });
    expect(reportsOf(editor)).toHaveLength(0);
    await send(editor, await settings(), { match: 'start' });
    expect(storedRules(editor)).toEqual([{ words: 'gym', match: 'start' }]);
    (editor as unknown as Internals)._undo();
    await editor.updateComplete;
    expect(storedRules(editor)).toEqual([{ words: 'gym' }]);
    expect((await settings()).data).toMatchObject({ label_image_source: 'person', label: '' });
    const reports = reportsOf(editor).length;
    for (const [step, shown] of [
      ['_undo', { label_mode: 'image', label_image_source: 'custom' }],
      ['_undo', { label_mode: 'text' }],
      ['_undo', { label_mode: 'icon' }],
      ['_redo', { label_mode: 'text' }],
      ['_redo', { label_mode: 'image', label_image_source: 'custom' }],
      ['_redo', { label_mode: 'image', label_image_source: 'person' }],
    ] as const) {
      (editor as unknown as Internals)[step]();
      await editor.updateComplete;
      expect((await settings()).data).toMatchObject({ ...shown, label: '' });
      expect(reportsOf(editor)).toHaveLength(reports);
    }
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

  it.each([[['mdi:run', '  ⚽  ']], [{ unknown: 'label' }]])(
    'does not rewrite a YAML-kept label (%j) through Match Words',
    async (label) => {
      const original = { words: 'gym', label };
      const editor = await opened(card([original]));
      expect(await ruleLabelForm(editor, 0)).toBeUndefined();
      expect(reportsOf(editor)).toHaveLength(0);
      await send(editor, await openRow(editor, 0, 'settings'), { match: 'start' });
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

  it('lets rule words use the label space without changing the icon and emoji slots', async () => {
    const editor = await opened(
      card([
        { words: 'clinic', label: 'Health' },
        { words: 'checkup', label: 'مواعيد الرعاية الصحية والوقاية' },
        { words: 'pool', label: '🏊' },
        SWIM,
      ]),
    );
    editor.dir = 'rtl';
    const badges = rows(editor).map((row) => row.querySelector('.cal-badge')!);
    expect(badges.slice(0, 3).map((badge) => badge.textContent?.trim())).toEqual([
      'Health',
      'مواعيد الرعاية الصحية والوقاية',
      '🏊',
    ]);
    for (const badge of badges.slice(0, 2)) {
      expect(badge.getAttribute('dir')).toBe('auto');
      const textStyle = getComputedStyle(badge.querySelector('.cal-badge-word')!);
      expect(textStyle.textAlign).toBe('start');
      expect(textStyle.textOverflow).toBe('ellipsis');
      expect(textStyle.lineHeight).toBe('24px');
    }
    for (const badge of badges.slice(2)) {
      expect(badge.hasAttribute('dir')).toBe(false);
      expect(getComputedStyle(badge).width).toBe('24px');
      expect(getComputedStyle(badge).justifyContent).toBe('center');
    }
  });

  it('keeps the compact slot for single-character words and digits', async () => {
    const editor = await opened(card(['A', 'W', '1'].map((label) => ({ words: label, label }))));
    const badges = rows(editor).map((row) => row.querySelector('.cal-badge')!);
    expect(badges.map((badge) => badge.textContent?.trim())).toEqual(['A', 'W', '1']);
    for (const badge of badges) expect(getComputedStyle(badge).minInlineSize).toBe('24px');
  });

  it('adds a rule, open for its words, as one step Undo takes back', async () => {
    const editor = await opened();
    await press(editor, root(editor).querySelector('[data-focus="add-rule"]'));
    expect(storedRules(editor)).toEqual([SWIM, MEETING, { words: '' }]);
    expect(titles(editor)).toEqual(['swim', 'meeting', 'No words yet']);
    expect(rows(editor)[2].querySelector('[data-rule-fields]')).not.toBeNull();
    expect((await openRow(editor, 2)).data.words).toEqual(['']);
    (editor as unknown as Internals)._undo();
    await editor.updateComplete;
    expect(storedRules(editor)).toEqual([SWIM, MEETING]);
  });

  it('writes only what a form changed, and empties a field by leaving it out', async () => {
    const color = '{{ states("sensor.accent") }}';
    const editor = await opened(card([{ ...SWIM, color }, MEETING]));
    const form = await openRow(editor, 0);
    await send(editor, form, { words: ['pool'] });
    expect(storedRules(editor)).toEqual([{ words: 'pool', label: 'mdi:swim', color }, MEETING]);
    await send(editor, await openRow(editor, 0, 'settings'), { label: '', match: 'whole_words' });
    expect(storedRules(editor)).toEqual([{ words: 'pool', color, match: 'whole_words' }, MEETING]);
  });

  it('moves a rule, and a change its form sends late still reaches it', async () => {
    const editor = await opened();
    const meeting = await openRow(editor, 1);
    await press(editor, action(editor, 1, 'up'));
    expect(storedRules(editor)).toEqual([MEETING, SWIM]);
    expect(titles(editor)).toEqual(['meeting', 'swim']);
    await send(editor, meeting, { words: ['team meeting'] });
    expect(storedRules(editor)).toEqual([{ ...MEETING, words: 'team meeting' }, SWIM]);
  });

  it('removes a rule with a line to undo it, and a late change from it writes nothing', async () => {
    const editor = await opened();
    const swim = await openRow(editor, 0);
    await press(editor, action(editor, 0, 'remove'));
    expect(storedRules(editor)).toEqual([MEETING]);
    expect(root(editor).querySelector('[data-rules]')?.textContent).toContain('Removed swim');
    const reports = reportsOf(editor).length;
    await send(editor, swim, { words: ['red'] });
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
    await send(editor, swim, { words: ['red'] });
    expect(reportsOf(editor)).toHaveLength(reports);
    // Its row drawn again writes as before.
    await send(editor, await openRow(editor, 0), { words: ['pool'] });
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
    await send(editor, swim, { words: ['red'] });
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
    expect(form.data.words).toEqual(['bike']);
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
      if (Array.isArray(form.data.words)) {
        await press(editor, wordsToggle(editor, 0));
        form = await openRow(editor, 0);
      }
      expect(form.data.words).toBe(words);
      expect(form.schema.find(({ name }) => name === 'words')?.selector).toEqual({
        text: { type: 'text' },
      });
      expect(form.error?.words !== undefined).toBe(words === '(swim');
      expect(reportsOf(editor)).toHaveLength(0);
      await send(editor, await openRow(editor, 0, 'settings'), { match: 'start' });
      expect(storedRules(editor)).toEqual([{ ...original, match: 'start' }]);
      await send(editor, form, { words: 'pool' });
      expect(storedRules(editor)).toEqual([{ ...original, words: 'pool', match: 'start' }]);
      expect((await openRow(editor, 0)).data.words).toBe('pool');
      (editor as unknown as Internals)._undo();
      await editor.updateComplete;
      expect(storedRules(editor)).toEqual([{ ...original, match: 'start' }]);
    },
  );

  it('switches with the shared buttons and keeps escaped spelling when an empty row is added', async () => {
    const words = String.raw`cycling\/running`;
    const editor = await opened(card([{ words }]));
    const form = await openRow(editor, 0);
    const settings = await openRow(editor, 0, 'settings');
    expect(wordsToggle(editor, 0)?.textContent).toContain('Use a Pattern');
    expect(form.nextElementSibling).toBe(wordsToggle(editor, 0));
    expect(wordsToggle(editor, 0)?.nextElementSibling).toBe(settings);
    await send(editor, form, { words: ['cycling/running', ''] });
    expect(form.data.words).toEqual(['cycling/running', '']);
    expect(reportsOf(editor)).toHaveLength(0);
    await press(editor, wordsToggle(editor, 0));
    expect(form.data.words).toBe(words);
    expect(wordsToggle(editor, 0)?.textContent).toContain('Use Words');
    expect(root(editor).activeElement).toBe(wordsToggle(editor, 0));
    expect(form.nextElementSibling).toBe(wordsToggle(editor, 0));
    expect(wordsToggle(editor, 0)?.nextElementSibling).toBe(settings);
    // A settings edit leaves the word form's authored spelling and draft alone.
    await send(editor, settings, { match: 'start' });
    expect(storedRules(editor)).toEqual([{ words, match: 'start' }]);
    await press(editor, wordsToggle(editor, 0));
    expect(form.data.words).toEqual(['cycling/running', '']);
    expect(reportsOf(editor)).toHaveLength(1);
  });

  it.each(['Swimming\r\n\r\nTennis\n', 'Swimming|\nTennis'])(
    'joins lines pasted into an ordinary pattern without creating an empty alternative (%j)',
    async (pasted) => {
      const editor = await opened(card([SWIM]));
      const form = await openRow(editor, 0);
      await press(editor, wordsToggle(editor, 0));
      await send(editor, form, { words: pasted });
      expect(storedRules(editor)).toEqual([{ ...SWIM, words: 'Swimming|Tennis' }]);
    },
  );

  it('handles Enter and multiline paste on the single-line Words input', async () => {
    const editor = await opened(card([SWIM]));
    const form = await openRow(editor, 0);
    await press(editor, wordsToggle(editor, 0));
    const input = document.createElement('input');
    input.value = 'swim';
    form.append(input);
    input.select();
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    expect(input.dispatchEvent(enter)).toBe(false);
    expect(reportsOf(editor)).toHaveLength(0);
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', 'Pool\r\nSkating');
    const paste = new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true });
    expect(input.dispatchEvent(paste)).toBe(false);
    expect(input.value).toBe('Pool|Skating');
  });

  it('keeps multiline regexes out of the word list and round-trips the exact line breaks', async () => {
    const words = '^cycling\r\nrunning$';
    expect(editableWordTerms('cycling\nrunning')).toBeUndefined();
    expect(editableWordTerms('cycling\rrunning')).toBeUndefined();
    expect(editableWordTerms(String.raw`cycling\|running`)).toEqual(['cycling|running']);
    const editor = await opened(card([{ words }]));
    const form = await openRow(editor, 0);
    expect(form.data.words).toBe(words);
    expect(form.schema.find(({ name }) => name === 'words')?.selector).toEqual({
      text: { multiline: true },
    });
    expect(wordsToggle(editor, 0)).toBeNull();
    await send(editor, form, { words: words.replace('\r\n', '\n') });
    expect(reportsOf(editor)).toHaveLength(0);
    await send(editor, await openRow(editor, 0, 'settings'), { match: 'start' });
    expect(storedRules(editor)).toEqual([{ words, match: 'start' }]);
    await send(editor, form, { words: '^skating\nrunning$' });
    expect(storedRules(editor)).toEqual([{ words: '^skating\nrunning$', match: 'start' }]);
    (editor as unknown as Internals)._undo();
    await editor.updateComplete;
    expect(storedRules(editor)).toEqual([{ words, match: 'start' }]);
  });

  it('keeps late word and settings events scoped to their fields, with separate Undo steps', async () => {
    const editor = await opened();
    const words = await openRow(editor, 0);
    const settings = await openRow(editor, 0, 'settings');
    await send(editor, settings, { match: 'start' });
    await send(editor, words, { words: ['pool'], match: 'whole_words' });
    expect(storedRules(editor)).toEqual([{ ...SWIM, words: 'pool', match: 'start' }, MEETING]);
    await send(editor, settings, { label: '', words: 'swim' });
    expect(storedRules(editor)).toEqual([{ words: 'pool', match: 'start' }, MEETING]);
    (editor as unknown as Internals)._undo();
    await editor.updateComplete;
    expect(storedRules(editor)).toEqual([{ ...SWIM, words: 'pool', match: 'start' }, MEETING]);
    (editor as unknown as Internals)._undo();
    await editor.updateComplete;
    expect(storedRules(editor)).toEqual([{ ...SWIM, match: 'start' }, MEETING]);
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
      await send(editor, await openRow(editor, 0, 'settings'), { label: typed });
      expect(storedRules(editor)).toEqual([
        typed === '' ? { words: 'gym' } : { words: 'gym', label: typed },
      ]);
      expect((await openRow(editor, 0, 'settings')).data).toMatchObject({
        label_mode: 'text',
        label: typed,
      });
      (editor as unknown as Internals)._undo();
      await editor.updateComplete;
      expect(storedRules(editor)).toEqual([{ words: 'gym', label: '👪' }]);
      expect((await openRow(editor, 0, 'settings')).data).toMatchObject({
        label_mode: 'text',
        label: '👪',
      });
    },
  );

  it('brings back the type a label was edited under on Undo and Redo', async () => {
    const editor = await opened(card([{ words: 'gym', label: '👪' }]));
    await send(editor, await openRow(editor, 0, 'settings'), { label: '/local/pictures/seed.png' });
    await send(editor, await openRow(editor, 0, 'settings'), { label_mode: 'icon' });
    expect(storedRules(editor)).toEqual([{ words: 'gym' }]);
    (editor as unknown as Internals)._undo();
    await editor.updateComplete;
    expect(storedRules(editor)).toEqual([{ words: 'gym', label: '/local/pictures/seed.png' }]);
    expect((await openRow(editor, 0, 'settings')).data).toMatchObject({
      label_mode: 'text',
      label: '/local/pictures/seed.png',
    });
    (editor as unknown as Internals)._undo();
    await editor.updateComplete;
    expect(storedRules(editor)).toEqual([{ words: 'gym', label: '👪' }]);
    expect((await openRow(editor, 0, 'settings')).data).toMatchObject({
      label_mode: 'text',
      label: '👪',
    });
    (editor as unknown as Internals)._redo();
    await editor.updateComplete;
    expect((await openRow(editor, 0, 'settings')).data).toMatchObject({
      label_mode: 'text',
      label: '/local/pictures/seed.png',
    });
    (editor as unknown as Internals)._redo();
    await editor.updateComplete;
    expect(storedRules(editor)).toEqual([{ words: 'gym' }]);
    expect((await openRow(editor, 0, 'settings')).data).toMatchObject({
      label_mode: 'icon',
      label: '',
    });
  });

  it('restores a picker choice and label separately from a later color change', async () => {
    const path = '/local/pictures/seed.png';
    const teal = 'var(--teal-color)';
    const editor = await opened(card([{ words: 'gym', label: '👪' }]));
    await send(editor, await openRow(editor, 0, 'settings'), { label: path });
    await send(editor, await openRow(editor, 0, 'settings'), { label_mode: 'icon' });
    await press(editor, rows(editor)[0].querySelector('.color-toggle'));
    await press(editor, rows(editor)[0].querySelector('[data-swatch="teal"] input'));
    expect(storedRules(editor)).toEqual([{ words: 'gym', color: teal }]);
    for (const [step, label, color, mode] of [
      ['_undo', '', undefined, 'icon'],
      ['_undo', path, undefined, 'text'],
      ['_undo', '👪', undefined, 'text'],
      ['_redo', path, undefined, 'text'],
      ['_redo', '', undefined, 'icon'],
      ['_redo', '', teal, 'icon'],
    ] as const) {
      (editor as unknown as Internals)[step]();
      await editor.updateComplete;
      expect(storedRules(editor)).toEqual([
        { words: 'gym', ...(label && { label }), ...(color && { color }) },
      ]);
      expect((await openRow(editor, 0, 'settings')).data).toMatchObject({
        label_mode: mode,
        label,
      });
    }
  });

  it('keeps a newly chosen type when a closed form sends a change late', async () => {
    const editor = await opened(card([{ words: 'gym', label: '👪' }]));
    const closedWords = await openRow(editor, 0);
    const closedSettings = await openRow(editor, 0, 'settings');
    await press(editor, rows(editor)[0].querySelector<HTMLElement>('.cal-body'));
    await send(editor, await openRow(editor, 0, 'settings'), { label_mode: 'icon' });
    await send(editor, closedWords, { words: ['pool'], label_mode: 'text' });
    await send(editor, closedSettings, { label: 'mdi:pool' });
    expect(storedRules(editor)).toEqual([{ words: 'pool', label: 'mdi:pool' }]);
    await send(editor, closedSettings, { label_mode: 'image' });
    expect((await openRow(editor, 0, 'settings')).data).toMatchObject({ label_mode: 'icon' });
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
    await send(editor, await openRow(editor, 0, 'settings'), { label: 'Club' });
    const internals = editor as unknown as {
      _copyEntry(key: number): void;
      _pasteEntry(key: number): void;
    };
    internals._copyEntry(from);
    internals._pasteEntry(to);
    await editor.updateComplete;
    expect((await openRow(editor, 0, 'settings')).data).toMatchObject({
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
