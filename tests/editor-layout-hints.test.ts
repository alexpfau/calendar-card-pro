/**
 * What a layout's pages in the editor say of settings that stand elsewhere (backlog item 764): what
 * pressing a day does, how what is no person takes no lane of its own, and which days the preview's
 * card leaves out for good.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  type EditorElement,
  besidePreview,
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

describe('days the preview’s card leaves out for good', () => {
  const HINT = '[data-hint="days-left-out"]';
  const at = async (config: Raw, layout: string, px = 424, page = 'opening') => {
    const editor = await mountEditor(config);
    (editor as unknown as { _previewPx?: number })._previewPx = px;
    await editLayout(editor, layout);
    await goPage(editor, page);
    return editor;
  };
  const week = (rest: Raw = {}) => card({ days_to_show: 7, toolbar: { show: false }, ...rest });

  it('says how many fit, and leads to the ways out', async () => {
    const editor = await at(week(), 'grid');
    const said = text($(editor, HINT));
    expect(said).toMatch(/^At this width \(424 px\), 3 of 7 days fit, and nothing on the card/);
    expect(said).toContain('Turn on Date Navigation');
    expect($(await at(week(), 'grid', 424, 'size_spacing'), HINT)).not.toBeNull();
    $(editor, '[data-focus="days-left-out:content:days_to_show"]')!.click();
    await editor.updateComplete;
    expect($(editor, '.jump [data-field], .jump[data-field]')?.dataset.field).toBe(
      'content:days_to_show',
    );
    // The toolbar is hidden, so what shows it comes first.
    $(editor, '[data-focus="days-left-out:card:toolbar.navigation"]')!.click();
    await editor.updateComplete;
    expect(text($(editor, '.page-title'))).toBe('Card & Header');
    expect($(editor, '.jump [data-field], .jump[data-field]')?.dataset.field).toBe(
      'card:toolbar.show',
    );
  });

  it('says so of Day Cards only where fewer are allowed, and of the mode that draws them', async () => {
    const cards = (own: Raw = {}) => week({ agenda: { mode: 'day_cards', day_cards: own } });
    // Without navigation Day Cards leaves none out by itself: it draws a list.
    expect($(await at(cards(), 'agenda'), HINT)).toBeNull();
    const fewer = await at(cards({ min_days_to_show: 1 }), 'agenda');
    expect(text($(fewer, HINT))).toContain('2 of 7 days');
    $(fewer, '[data-focus="mode:list"]')!.click();
    await fewer.updateComplete;
    expect($(fewer, HINT)).toBeNull();
  });

  it('says nothing where every day fits or can be reached, or no preview is found', async () => {
    const hidden = async (config: Raw, layout = 'grid', px = 424, page = 'opening') =>
      expect($(await at(config, layout, px, page), HINT)).toBeNull();
    await hidden(week(), 'grid', 1280);
    await hidden(week({ toolbar: { show: true, navigation: true } }));
    await hidden(week({ time_grid: { mode: 'day' } }));
    await hidden(week(), 'month');
    await hidden(week(), 'grid', 424, 'day_header');
    await hidden(week(), 'grid', 0);
  });

  it('follows the width of the preview’s card, until the editor closes', async () => {
    const seen: Array<{ run: () => void; card?: Element; off: boolean }> = [];
    vi.stubGlobal(
      'ResizeObserver',
      class {
        private readonly _own: (typeof seen)[number];
        constructor(run: () => void) {
          seen.push((this._own = { run, off: false }));
        }
        observe(card: Element) {
          this._own.card = card;
        }
        unobserve() {}
        disconnect() {
          this._own.off = true;
        }
      },
    );
    const editor = await mountEditor(week());
    await besidePreview(editor);
    const preview = seen.find(({ card }) => card?.localName.startsWith('calendar-card-pro'))!;
    Object.defineProperty(preview.card!, 'offsetWidth', { value: 424 });
    preview.run();
    await editLayout(editor, 'grid');
    await goPage(editor, 'opening');
    expect(text($(editor, HINT))).toContain('3 of 7 days');
    editor.remove();
    expect(preview.off).toBe(true);
    vi.unstubAllGlobals();
  });
});

describe('which mode the preview draws', () => {
  it('names the one a preview too narrow for the edited mode draws in its place', async () => {
    const said = async (config: Raw, open: string, mode: string, px: number) => {
      const editor = await mountEditor(config);
      await besidePreview(editor);
      (editor as unknown as { _previewPx?: number })._previewPx = px;
      for (const key of [...open.split(' '), `mode:${mode}`]) {
        $(editor, `[data-focus="${key}"]`)!.click();
        await editor.updateComplete;
        await editor.updateComplete;
      }
      return text($(editor, '.scope-preview-text'));
    };
    const month = card({ view: 'month' });
    const planner = [month, 'nav:year', 'planner'] as const;
    expect(await said(...planner, 424)).toBe('Preview shows Dates · The card opens in Month');
    expect(await said(...planner, 900)).toBe('Preview shows Planner · The card opens in Month');
    // Side by side, one month fits any card.
    expect(await said(month, 'nav:year', 'month_columns', 424)).toContain('shows Month Columns');
    const weeks = [card(), 'layout:month nav:events', 'weeks'] as const;
    expect(await said(...weeks, 424)).toBe('Preview shows Day List · The card opens in Agenda');
    expect(await said(...weeks, 900)).toBe('Preview shows Weeks · The card opens in Agenda');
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
