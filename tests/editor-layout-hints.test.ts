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
import { DEFAULT_CONFIG } from '../src/config/config';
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

  it('says nothing of a Grid that opens in Day, which is the day opened already', async () => {
    const grid = async (rest: Raw) => {
      const editor = await mountEditor(card(rest));
      $(editor, '[data-focus="layout:grid"]')!.click();
      await editor.updateComplete;
      return $(editor, link('day-tap'));
    };
    expect(await grid({ time_grid: { mode: 'day' } })).toBeNull();
    expect(await grid({ days_to_show: 1 })).toBeNull();
    expect(await grid({ days_to_show: 3 })).not.toBeNull();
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

/** A card beside the editor that draws what is asked, and the editor told of it once it has settled. */
async function stage(
  config: Raw,
  { view = 'grid', days = 3, asked = 7, px = 424, html = '' }: Record<string, unknown> = {},
) {
  const editor = await mountEditor(config);
  await besidePreview(editor);
  const preview = (editor.getRootNode() as ShadowRoot).lastElementChild as HTMLElement;
  const draw = async (shows: { view?: unknown; days?: number; px?: number; html?: string }) => {
    Object.defineProperty(preview, 'offsetWidth', { value: shows.px ?? px, configurable: true });
    Object.assign(preview, {
      effectiveView: shows.view ?? view,
      config: { ...DEFAULT_CONFIG, days_to_show: asked },
    });
    const day = (shows.view ?? view) === 'grid' ? 'grid-day-header' : 'day-column';
    preview.shadowRoot!.innerHTML =
      `<ha-card>${shows.html ?? html}` +
      `${`<div class="${day}"></div>`.repeat(shows.days ?? Number(days))}</ha-card>`;
    await vi.waitFor(() => expect(readOf(editor)?.widthPx).toBe(shows.px ?? px));
    await new Promise((done) => setTimeout(done, 200));
    await editor.updateComplete;
  };
  await draw({});
  return { editor, preview, draw };
}
const readOf = (editor: EditorElement) =>
  (editor as unknown as { _previewReading?: { widthPx: number } })._previewReading;

describe('days the preview’s card leaves out', () => {
  const HINT = '[data-hint="days-left-out"]';
  const at = async (
    config: Raw,
    layout: string,
    shows: Record<string, unknown> = {},
    page = 'opening',
  ) => {
    const staged = await stage(config, shows);
    await editLayout(staged.editor, layout);
    await goPage(staged.editor, page);
    return staged;
  };
  const week = (rest: Raw = {}) => card({ days_to_show: 7, toolbar: { show: false }, ...rest });

  it('says how many the preview draws, and leads to the ways out', async () => {
    const { editor } = await at(week(), 'grid');
    const said = text($(editor, HINT));
    expect(said).toMatch(
      /^At this width \(424 px\), the preview draws 3 of 7 days, and the card can’t page to the rest\./,
    );
    expect(said).toContain('Turn on Date Navigation');
    const { editor: size } = await at(week(), 'grid', {}, 'size_spacing');
    expect($(size, HINT)).not.toBeNull();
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

  it('follows the card rather than its width, until the editor closes', async () => {
    const { editor, preview, draw } = await at(week(), 'grid');
    // It keeps its three days at a width a card first opened at would draw two at.
    await draw({ px: 390 });
    expect(text($(editor, HINT))).toContain('(390 px), the preview draws 3 of 7');
    await draw({ px: 391, days: 7 });
    expect($(editor, HINT)).toBeNull();
    editor.remove();
    preview.shadowRoot!.innerHTML = '';
    await new Promise((done) => setTimeout(done, 200));
    expect(readOf(editor)).toBeUndefined();
  });

  it('is gone with its card, and says of the next one what that shows', async () => {
    const { editor, preview, draw } = await at(week(), 'grid');
    const settle = async (ms = 200) => {
      await new Promise((done) => setTimeout(done, ms));
      await editor.updateComplete;
    };
    const dialog = editor.getRootNode() as ShadowRoot;
    expect($(editor, HINT)).not.toBeNull();
    // A stack takes the card out and puts the next in a moment later.
    preview.remove();
    Object.defineProperty(preview, 'offsetWidth', { value: 0, configurable: true });
    await settle();
    expect(readOf(editor)).toBeUndefined();
    expect($(editor, HINT)).toBeNull();

    const next = Object.assign(document.createElement(preview.localName), { preview: true });
    next.attachShadow({ mode: 'open' }).innerHTML =
      '<ha-card><div class="grid-day-header"></div><div class="grid-day-header"></div></ha-card>';
    Object.defineProperty(next, 'offsetWidth', { value: 425 });
    const config = { ...DEFAULT_CONFIG, days_to_show: 2 };
    Object.assign(next, { effectiveView: 'grid', config });
    dialog.append(next);
    await settle();
    expect(readOf(editor)).toMatchObject({ widthPx: 425, days: { count: 2, total: 2 } });
    expect($(editor, HINT)).toBeNull();
    // What the first card does off the page is read no more.
    await expect(draw({ px: 300 })).rejects.toThrow();
    expect(readOf(editor)?.widthPx).toBe(425);
  });

  it('follows a card put in another’s place, whose reading stands no longer than it settles', async () => {
    const { editor, preview } = await at(week(), 'grid');
    const next = Object.assign(document.createElement(preview.localName), { preview: true });
    next.attachShadow({ mode: 'open' });
    Object.assign(next, { effectiveView: 'grid', config: { ...DEFAULT_CONFIG } });
    preview.replaceWith(next);
    await new Promise((done) => setTimeout(done, 200));
    await editor.updateComplete;
    expect($(editor, HINT)).toBeNull();
  });

  it('says so of the mode that draws them alone', async () => {
    const cards = week({ agenda: { mode: 'day_cards', day_cards: { min_days_to_show: 1 } } });
    const { editor } = await at(cards, 'agenda', { view: 'column', days: 2 });
    expect(text($(editor, HINT))).toContain('2 of 7 days');
    $(editor, '[data-focus="mode:list"]')!.click();
    await editor.updateComplete;
    expect($(editor, HINT)).toBeNull();
  });

  it('says nothing where every day is drawn or can be paged to, or no preview is found', async () => {
    const hidden = async (...args: Parameters<typeof at>) =>
      expect($((await at(...args)).editor, HINT)).toBeNull();
    await hidden(week(), 'grid', { days: 7 });
    await hidden(week({ toolbar: { show: true, navigation: true } }), 'grid');
    await hidden(week(), 'grid', { days: 1, asked: 1 });
    await hidden(week(), 'grid', { view: 'column' });
    await hidden(week(), 'month');
    await hidden(week(), 'grid', {}, 'day_header');
    const alone = await mountEditor(week());
    await editLayout(alone, 'grid');
    await goPage(alone, 'opening');
    expect($(alone, HINT)).toBeNull();
  });
});

describe('which mode the preview draws', () => {
  it('names the one a preview too narrow for the edited mode draws in its place', async () => {
    const said = async (config: Raw, open: string, mode: string, html: string, view = 'year') => {
      const { editor } = await stage(config, { view, days: 0, html });
      for (const key of [...open.split(' '), `mode:${mode}`]) {
        $(editor, `[data-focus="${key}"]`)!.click();
        await editor.updateComplete;
        await editor.updateComplete;
      }
      return text($(editor, '.scope-preview-text'));
    };
    const month = card({ view: 'month' });
    const year = (mode: string, drawn: string) =>
      said(month, 'nav:year', mode, `<div class="${drawn}"></div>`);
    expect(await year('planner', 'year-list')).toBe(
      'Preview shows Dates · The card opens in Month',
    );
    // A year without events lists none.
    expect(await year('planner', 'year-size')).toContain('Preview shows Dates ·');
    expect(await year('planner', 'year-planner')).toContain('Preview shows Planner ·');
    expect(await year('month_columns', 'year-columns')).toContain('Preview shows Month Columns ·');
    const weeks = (more: string) =>
      said(
        card(),
        'layout:month nav:events',
        'weeks',
        `<div class="month-container ${more}"></div>`,
        'month',
      );
    expect(await weeks('month-narrow')).toBe('Preview shows Day List · The card opens in Agenda');
    expect(await weeks('')).toBe('Preview shows Weeks · The card opens in Agenda');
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
