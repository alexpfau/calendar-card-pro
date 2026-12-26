/**
 * What a layout's pages in the editor say of settings that stand elsewhere (backlog item 764): what
 * pressing a day does, and how what is no person takes no lane of its own.
 */
import { afterEach, describe, expect, it } from 'vitest';

import {
  type EditorElement,
  changeField,
  editLayout,
  goOverview,
  goPage,
  mountEditor,
} from './helpers/editor-host';
import type { FieldId } from '../src/rendering/editor/field-index';

type Raw = Record<string, unknown>;

const profile = (id: string, rest: Raw = {}): Raw => ({
  id,
  calendars: [`calendar.${id}`],
  ...rest,
});
const person = (id: string): Raw => profile(id, { person: `person.${id}` });
const card = (rest: Raw = {}, profiles: Raw[] = [person('anna'), person('ben')]): Raw => ({
  type: 'custom:calendar-card-pro',
  config_version: 8,
  profiles,
  ...rest,
});

const $ = (editor: EditorElement, selector: string) =>
  editor.shadowRoot!.querySelector<HTMLElement>(selector);
const text = (node: Element | null | undefined) =>
  (node?.textContent ?? '').replace(/\s+/g, ' ').trim();
const link = (key: string) => `[data-focus="xlink:${key}"]`;
const lineOf = (editor: EditorElement, key: string) => text($(editor, link(key))?.closest('p'));

afterEach(() => document.body.replaceChildren());

describe('what pressing a day does', () => {
  it('stands on every layout’s page but Layout Defaults’, and leads to Day Tap Action', async () => {
    const editor = await mountEditor(card({ day_tap_action: { action: 'day-panel' } }));
    for (const layout of ['agenda', 'grid', 'month']) {
      await goOverview(editor);
      $(editor, `[data-focus="layout:${layout}"]`)!.click();
      await editor.updateComplete;
      expect(lineOf(editor, 'day-tap'), layout).toBe('Pressing a day: Open Day Panel');
    }
    const button = $(editor, link('day-tap'))!;
    expect(button.getAttribute('aria-label')).toBe('Open Day Panel. Opens Taps & Refresh');
    button.click();
    await editor.updateComplete;
    expect(text($(editor, '.page-title'))).toBe('Taps & Refresh');
    expect($(editor, '.jump [data-field], .jump[data-field]')?.dataset.field).toBe(
      'actions:day_tap_action',
    );
    await goOverview(editor);
    $(editor, '[data-focus="layout:shared"]')!.click();
    await editor.updateComplete;
    expect($(editor, link('day-tap'))).toBeNull();
  });

  it('says what a card without the line does', async () => {
    const said = async (config: Raw) => {
      const editor = await mountEditor(config);
      $(editor, '[data-focus="layout:month"]')!.click();
      await editor.updateComplete;
      return lineOf(editor, 'day-tap');
    };
    expect(await said(card())).toBe('Pressing a day: Open Day');
    expect(await said(card({ tap_action: { action: 'expand' } }))).toBe(
      'Pressing a day: Same as Card Tap Action, Else Open Day',
    );
  });
});

describe('what takes no lane of its own', () => {
  const LANES = 'layout:lanes' as FieldId;
  const family = [person('anna'), person('ben'), profile('bins'), profile('holidays')];
  const hint = async (config: Raw, layout = 'grid') => {
    const editor = await mountEditor(config);
    await editLayout(editor, layout);
    await goPage(editor, 'opening');
    return editor;
  };

  it('is said under Calendar Lanes, and leads to Profiles', async () => {
    for (const layout of ['agenda', 'grid']) {
      const editor = await hint(card({}, family), layout);
      expect(lineOf(editor, 'lane-spaces'), layout).toContain('such as trash collection');
      expect(
        $(editor, link('lane-spaces'))!.closest('[data-heading="heading_lanes"]'),
      ).toBeTruthy();
      $(editor, link('lane-spaces'))!.click();
      await editor.updateComplete;
      await editor.updateComplete;
      expect(text(editor.shadowRoot!.activeElement)).toBe('Profiles');
    }
    for (const layout of ['month', 'shared']) {
      expect($(await hint(card({}, family), layout), link('lane-spaces')), layout).toBeNull();
    }
  });

  it.each<[string, Raw[]]>([
    ['everybody is a person', [person('anna'), person('ben'), person('mia')]],
    ['one space is left', [person('anna'), person('ben'), profile('household')]],
    [
      'the rest share a lane, or take none',
      [
        person('anna'),
        profile('bins'),
        profile('holidays', { lane: 'bins' }),
        profile('ben', { lane: false }),
      ],
    ],
    ['there are two lanes', [profile('anna'), profile('ben')]],
    ['a profile holds nothing', [person('anna'), profile('bins'), { id: 'empty', name: 'Empty' }]],
  ])('is not said once %s', async (_, profiles) => {
    expect($(await hint(card({}, profiles)), link('lane-spaces'))).toBeNull();
  });

  it('is not said where the card draws no lanes, or the mode has none', async () => {
    const off = card({ time_grid: { lanes_switch: false } }, family);
    const editor = await hint(off);
    expect($(editor, link('lane-spaces'))).toBeNull();
    await changeField(editor, LANES, true);
    expect($(editor, link('lane-spaces'))).not.toBeNull();
    const agenda = await hint(card({}, family), 'agenda');
    $(agenda, '[data-focus="mode:summary"]')!.click();
    await agenda.updateComplete;
    expect($(agenda, link('lane-spaces'))).toBeNull();
  });
});
