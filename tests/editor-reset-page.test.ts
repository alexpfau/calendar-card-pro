/**
 * Reset This Page (backlog item 764): at the foot of a page where something is set, every setting of
 * the page's own back in one step. Held to what the page then shows, no Reset left on it, and to the
 * YAML, where nothing of another page may have gone.
 */
import { afterEach, describe, expect, it } from 'vitest';

import {
  type EditorElement,
  editLayout,
  goPage,
  lastConfig,
  mountEditor,
  unfoldAll,
} from './helpers/editor-host';

afterEach(() => document.body.replaceChildren());

const base = {
  type: 'custom:calendar-card-pro',
  config_version: 8,
  profiles: [{ id: 'anna', calendars: ['calendar.anna', 'calendar.work'] }],
};
const SET = {
  ...base,
  title: 'Family',
  title_color: 'red',
  start_date: 'today+1',
  event_gap: '6px',
  days_to_show: 5,
  toolbar: { show: true, search: false, buttons: [{ icon: 'mdi:home' }] },
  agenda: {
    mode: 'day_cards',
    event_gap: '7px',
    show_past_events: true,
    day_cards: { event_gap: '9px', show_past_events: false },
    summary: { lines: 2 },
  },
  time_grid: { start_time: '08:00', end_time: '18:00', lanes: true, day_font_size: '20px' },
  month: { weeks: { count: 3 }, day_font_size: '18px', day_list: { event_gap: '4px' } },
  view: 'month',
  narrow: { view: 'agenda', below: 700 },
  year: { start_month: 9, planner: { scroll: 'off' } },
  overlay: { view: 'time_grid', time_grid: { hour_height: '50px' } },
  idle_return: { minutes: 5, devices: 'all' },
  refresh_interval: 10,
};

const root = (editor: EditorElement) => editor.shadowRoot!;
const text = (node: Element | null | undefined) =>
  (node?.textContent ?? '').replace(/\s+/g, ' ').trim();
const button = (editor: EditorElement) =>
  root(editor).querySelector<HTMLElement>('[data-focus="reset-page"]');
const press = async (editor: EditorElement, selector: string) => {
  root(editor).querySelector<HTMLElement>(selector)!.click();
  await editor.updateComplete;
};
/** Every Reset and Remove the page offers for a setting of its own: not Start Date's copy's. */
const resets = (editor: EditorElement) =>
  [...root(editor).querySelectorAll<HTMLElement>('.page [data-reset-keys]')]
    .map((each) => each.dataset.focus)
    .filter((key) => key !== 'reset:content:start_date_mode');

/** A page, its settings open; a layout's topic in one of its modes, or in all of them. */
async function on(page: string, scope?: string, mode?: string, config: object = SET) {
  const editor = await mountEditor(structuredClone(config));
  if (scope) await editLayout(editor, scope);
  await goPage(editor, page);
  if (mode) await press(editor, `[data-focus="mode:${mode}"]`);
  await unfoldAll(editor);
  return editor;
}
/** The YAML without some lines, and without a block they leave empty. */
function without(config: Record<string, unknown>, ...paths: string[]): Record<string, unknown> {
  const take = (from: Record<string, unknown>, [key, ...rest]: string[]) => {
    const { [key]: held, ...others } = from;
    if (rest.length === 0) return others;
    const left = take(held as Record<string, unknown>, rest);
    return Object.keys(left).length === 0 ? others : { ...from, [key]: left };
  };
  return paths.reduce<Record<string, unknown>>((from, path) => take(from, path.split('.')), config);
}

describe('Reset This Page', () => {
  it.each<[string, string | undefined, string | undefined, number, string[]]>([
    [
      'card_header',
      undefined,
      undefined,
      4,
      ['title', 'title_color', 'toolbar.search', 'toolbar.show'],
    ],
    ['taps_refresh', undefined, undefined, 3, ['idle_return', 'refresh_interval']],
    ['full_size', undefined, undefined, 2, ['overlay']],
    ['start', undefined, undefined, 3, ['view', 'narrow']],
    ['year', undefined, undefined, 2, ['year']],
    ['size_spacing', 'shared', undefined, 1, ['event_gap']],
    ['size_spacing', 'agenda', 'all', 1, ['agenda.event_gap']],
    ['size_spacing', 'agenda', 'day_cards', 1, ['agenda.day_cards.event_gap']],
    [
      'opening',
      'grid',
      undefined,
      3,
      ['time_grid.start_time', 'time_grid.end_time', 'time_grid.lanes'],
    ],
    ['opening', 'month', 'all', 1, ['month.weeks.count']],
    ['opening', 'month', 'weeks', 1, ['month.weeks.count']],
    ['size_spacing', 'month', 'day_list', 1, ['month.day_list.event_gap']],
  ])('takes what %s holds in %s, %s, and nothing else', async (page, scope, mode, count, gone) => {
    const editor = await on(page, scope, mode);
    expect(text(button(editor))).toBe(
      count === 1 ? 'Reset This Page (1 Setting)' : `Reset This Page (${count} Settings)`,
    );
    await press(editor, '[data-focus="reset-page"]');
    expect(lastConfig(editor)).toEqual(without(SET, ...gone));
    expect([button(editor), resets(editor)]).toEqual([null, []]);
    expect(root(editor).activeElement?.classList.contains('page-title')).toBe(true);
    await press(editor, '[data-focus="undo"]');
    expect(lastConfig(editor)).toEqual(SET);
    expect(button(editor)).not.toBeNull();
  });

  it('is not offered where nothing of the page’s own is set', async () => {
    // Start Date is set, and drawn there, but at home on Events, Weather & Language.
    const editor = await on('opening', 'shared', undefined, { ...base, start_date: 'today+1' });
    expect(button(editor)).toBeNull();
    const home = await on('events_weather_language', undefined, undefined, {
      ...base,
      start_date: 'today+1',
    });
    expect(text(button(home))).toBe('Reset This Page (1 Setting)');
  });
});
