/**
 * List's days in columns in the visual editor (backlog item 768): the choice on List's own Size &
 * Spacing, the height a narrower card takes, what each writes, and the new cards that start with it.
 */
import { describe, expect, it } from 'vitest';

import {
  changeField,
  editLayout,
  lastConfig,
  mountEditor,
  openPageOf,
  valueOf,
} from './helpers/editor-host';
import { getEntitySuggestion, pickerStarter } from '../src/config/config';
import {
  buildQuickSetupConfig,
  initialAnswers,
  isFreshCard,
  startedWith,
} from '../src/rendering/editor/quick-setup';
import { universeIndex } from '../src/rendering/editor/universe';

const COLUMNS = 'layout:list.columns';
const HEIGHT = 'layout:list.narrow_card_height';
const card = (list?: object) => ({
  type: 'custom:calendar-card-pro',
  config_version: 8,
  profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
  ...(list && { agenda: { list } }),
});
const listOf = (editor: Parameters<typeof lastConfig>[0]) =>
  (lastConfig(editor)?.agenda as { list?: Record<string, unknown> } | undefined)?.list;

describe('the choice', () => {
  it('is List’s own, with the height in one column whatever it says', async () => {
    const editor = await mountEditor(card());
    await editLayout(editor, 'list');
    await openPageOf(editor, COLUMNS);
    expect(valueOf(editor, COLUMNS)).toBe('one');
    await changeField(editor, COLUMNS, 'auto');
    expect(listOf(editor)).toEqual({ columns: 'auto' });
    await changeField(editor, HEIGHT, '280px');
    // One column again takes the line away, and the height that then applies stays to be seen.
    await changeField(editor, COLUMNS, 'one');
    expect(listOf(editor)).toEqual({ narrow_card_height: '280px' });
    await openPageOf(editor, HEIGHT);
    expect(valueOf(editor, HEIGHT)).toBe('280px');
    expect(editor.shadowRoot!.textContent).not.toContain('Stored but not in use');
  });

  it('writes a number as one, though Home Assistant’s dropdown answers in text', async () => {
    const editor = await mountEditor(card());
    await editLayout(editor, 'list');
    for (const [picked, written] of [
      ['3', 3],
      [2, 2],
      ['1', 1],
    ] as const) {
      await changeField(editor, COLUMNS, picked);
      expect(listOf(editor)).toEqual({ columns: written });
    }
  });

  it('says one column without a line, in the row, the dropdown and the way back', async () => {
    const editor = await mountEditor(card());
    await editLayout(editor, 'list');
    await openPageOf(editor, COLUMNS);
    const row = () => editor.shadowRoot!.querySelector(`[data-setting="${COLUMNS}"]`)!;
    expect(row().textContent).toContain('One column');
    // Shown, not written, whatever else on the page changes.
    await changeField(editor, 'layout:event_gap', '9px');
    expect(listOf(editor)).toEqual({ event_gap: '9px' });
    await changeField(editor, COLUMNS, 'auto');
    const back = [...editor.shadowRoot!.querySelectorAll('button')].filter((button) =>
      button.textContent?.includes('Reset (One column)'),
    );
    expect(back).toHaveLength(1);
    back[0].click();
    await editor.updateComplete;
    expect(listOf(editor)).toEqual({ event_gap: '9px' });
  });

  it('is on no other layout’s pages', () => {
    for (const workspace of ['shared', 'column', 'grid', 'month'] as const) {
      const { fields } = universeIndex('en', workspace);
      expect([COLUMNS, HEIGHT].filter((id) => fields.has(id as never))).toEqual([]);
    }
  });
});

describe('whether they scroll on', () => {
  const SCROLL = 'layout:list.scroll';
  const DAYS = 'content:days_to_show';
  const NOTE = 'Not used by List in Columns';
  const shown = { toolbar: { show: true } };

  it('is written where it is off alone', async () => {
    const editor = await mountEditor(card({ columns: 2 }));
    await editLayout(editor, 'list');
    await openPageOf(editor, SCROLL);
    expect(valueOf(editor, SCROLL)).toBe('auto');
    await changeField(editor, SCROLL, 'off');
    expect(listOf(editor)).toEqual({ columns: 2, scroll: 'off' });
    await changeField(editor, SCROLL, 'auto');
    expect(listOf(editor)).toEqual({ columns: 2 });
  });

  it.each([
    ['columns', { columns: 'auto' }, shown, true],
    ['no columns written', {}, shown, false],
    ['one column always', { columns: 1 }, shown, false],
    ['pages', { columns: 'auto', scroll: false }, shown, false],
    ['no arrows', { columns: 'auto' }, { toolbar: { show: true, navigation: false } }, false],
    ['a limit', { columns: 'auto', compact_events_to_show: 5 }, shown, false],
  ])('is said at Days To Show with %s', async (_name, list, more, said) => {
    const editor = await mountEditor({ ...card(list), ...more });
    await editLayout(editor, 'list');
    await openPageOf(editor, DAYS);
    expect(editor.shadowRoot!.textContent!.includes(NOTE)).toBe(said);
    await editLayout(editor, 'grid');
    await openPageOf(editor, DAYS);
    expect(editor.shadowRoot!.textContent).not.toContain(NOTE);
  });
});

describe('a new card', () => {
  const states = {
    'calendar.anna': {
      state: 'off',
      attributes: { start_time: '2099-01-01 08:00:00', end_time: '2099-01-01 09:00:00' },
    },
  };

  it('runs its list in columns, from the card picker', () => {
    const starter = pickerStarter(['calendar.anna']);
    expect(starter.agenda).toEqual({ list: { columns: 'auto' } });
    const [agenda, hours] = getEntitySuggestion(
      { states } as never,
      'calendar.anna',
      (key) => key,
    )!;
    expect(agenda.config.agenda).toEqual({ list: { columns: 'auto' } });
    expect(hours.config.agenda).toBeUndefined();
  });

  it('is still one the picker made, as earlier versions wrote it too', () => {
    const starter = pickerStarter(['calendar.anna']);
    const before = { ...starter };
    delete before.agenda;
    for (const written of [starter, { ...before, config_version: 7 }]) {
      expect(startedWith(written)).toEqual(['calendar.anna']);
      expect(isFreshCard(written)).toBe(true);
    }
    // One whose columns somebody chose is theirs.
    expect(startedWith({ ...starter, agenda: { list: { columns: 3 } } })).toEqual([]);
  });

  it('gets them from Quick Setup where the story opens in a list without lanes', () => {
    const list = (story: Parameters<typeof initialAnswers>[1]) =>
      buildQuickSetupConfig({}, initialAnswers({}, story, {})).list as
        Record<string, unknown> | undefined;
    expect(list('simple_agenda')).toEqual({ columns: 'auto' });
    expect(list('birthdays_and_holidays')).toMatchObject({ columns: 'auto' });
    expect(list('family_hub')?.columns).toBeUndefined();
  });
});
