/**
 * What a layout's pages in the editor say of settings that stand elsewhere (backlog item 764): what
 * pressing a day does.
 */
import { afterEach, describe, expect, it } from 'vitest';

import { type EditorElement, goOverview, mountEditor } from './helpers/editor-host';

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
