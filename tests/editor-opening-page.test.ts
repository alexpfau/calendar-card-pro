/**
 * How It Opens (backlog item 764), the first page of Agenda, Grid and Month: the modes, the days, the
 * hours and the lanes, and what the mode a layout opens in leaves unread. What stands on it, and in
 * which order, is the registry's (`editor-page-registry.test.ts`).
 */
import { afterEach, describe, expect, it } from 'vitest';

import {
  changeField,
  editLayout,
  factsOf,
  goPage,
  mountEditor,
  stateWordOf,
} from './helpers/editor-host';
import type { FieldId } from '../src/rendering/editor/field-index';

afterEach(() => document.body.replaceChildren());

const card = (rest: Record<string, unknown> = {}) => ({
  type: 'custom:calendar-card-pro',
  config_version: 8,
  profiles: [
    { id: 'anna', calendars: ['calendar.anna'] },
    { id: 'ben', calendars: ['calendar.ben'] },
  ],
  views: ['agenda', 'time_grid', 'month'],
  ...rest,
});

/** A layout's page, on all its modes. */
async function opening(layout: string, rest: Record<string, unknown> = {}) {
  const editor = await mountEditor(card(rest));
  await editLayout(editor, layout);
  await goPage(editor, 'opening');
  return editor;
}

const WEEKS = 'layout:month.weeks' as FieldId;
const LINES = 'layout:list.lines' as FieldId;

describe('a setting the starting mode doesn’t read', () => {
  it('says so while it is folded, until the layout opens in a mode that reads it', async () => {
    const editor = await opening('month');
    expect(factsOf(editor, WEEKS)).toEqual(['Only in Weeks. Month opens in Full Month.']);
    await changeField(editor, 'layout:month.start' as FieldId, 'week');
    expect(factsOf(editor, WEEKS)).toEqual([]);
  });

  it('says it beside a value of its own, and in Agenda', async () => {
    const month = await opening('month', { month: { weeks: { count: 3 } } });
    expect(factsOf(month, WEEKS)).toContain('Only in Weeks. Month opens in Full Month.');
    expect(stateWordOf(month, WEEKS)).toBe('Set');
    const agenda = await opening('agenda');
    expect(factsOf(agenda, LINES)).toEqual(['Only in Summary. Agenda opens in List.']);
  });

  it('is not what the small month draws, which every mode can come down to', async () => {
    const editor = await opening('month');
    for (const id of ['layout:month.scroll', 'layout:month.narrow_scroll'] as FieldId[]) {
      expect(factsOf(editor, id).join()).not.toContain('Only in');
    }
  });
});

it('keeps the switch for lanes and the one viewers get together', async () => {
  const editor = await opening('grid');
  const under = [
    ...editor.shadowRoot!.querySelectorAll('[data-heading="heading_lanes"] [data-setting]'),
  ].map((each) => each.getAttribute('data-setting'));
  expect(under.slice(0, 2)).toEqual(['layout:lanes', 'layout:time_grid.lanes_switch']);
});
