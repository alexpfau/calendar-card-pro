/**
 * The overview: Whole Card, the layouts and the preview each draws, what each scope stores
 * (`storedCount`),
 * when Quick Setup's banner shows (`quick-setup.ts` › `isFreshCard`), and the line under each
 * section row (`summary.ts`).
 */

import { describe, expect, it } from 'vitest';

import { declarations } from './helpers/css-declarations';
import {
  besidePreview,
  changeField,
  chooseResult,
  editLayout,
  goEntry,
  goOverview,
  goPage,
  helperOf,
  keysOf,
  lastPages as lastConfig,
  mountEditor,
  openPageOf,
  resultRows,
  searchFor,
} from './helpers/editor-host';
import { CURRENT_CONFIG_VERSION } from '../src/config/config';
import { migrate } from '../src/config/migrate';
import { PAGES } from '../src/rendering/editor/pages';
import { isFreshCard } from '../src/rendering/editor/quick-setup';
import { EDITOR_STRINGS } from '../src/rendering/editor/strings';
import styles from '../src/rendering/editor/styles';
import { WORKSPACES, storedCount } from '../src/rendering/editor/workspace';

const LIST_CARD = { type: 'custom:calendar-card-pro', entities: ['calendar.anna'], view: 'list' };

describe('Layouts and the preview', () => {
  type Previewing = { _previewedScope(): { view: string; config: object } | undefined };
  const previewed = (editor: Element): string | undefined =>
    (editor as unknown as Previewing)._previewedScope()?.view;
  const line = (editor: Element): string | undefined =>
    editor
      .shadowRoot!.querySelector('.scope-preview-text')
      ?.textContent?.replace(/\s+/g, ' ')
      .trim();
  const $ = (editor: Element, selector: string) =>
    editor.shadowRoot!.querySelector<HTMLElement>(selector);
  const press = async (editor: Element & { updateComplete: Promise<unknown> }, key: string) => {
    $(editor, `[data-focus="${key}"]`)!.click();
    await editor.updateComplete;
  };
  const text = (element: Element | null): string =>
    element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const THREE = {
    config_version: CURRENT_CONFIG_VERSION,
    entities: ['calendar.anna'],
    view: 'month',
    toolbar: { show: true, view_switcher: true, view_switcher_layouts: ['list', 'grid', 'month'] },
  };

  it('draws Calendars, Whole Card, Opening & Switching, Layouts and More, and no Settings For', async () => {
    const editor = await mountEditor(THREE);
    const blocks = [
      ...editor.shadowRoot!.querySelectorAll('.overview > [data-heading], .overview > .row-group'),
    ].map((block) => block.getAttribute('data-heading') ?? text(block.querySelector('.heading')));
    expect(blocks).toEqual(['calendars', 'Whole Card', 'Opening & Switching', 'layouts', 'More']);
    expect(text($(editor, '[data-heading="layouts"] > .heading'))).toBe('Layouts');
    // Whole Card's rows: its three pages, each saying what it holds.
    const whole = editor.shadowRoot!.querySelectorAll('.overview > .row-group')[0];
    expect(
      [...whole.querySelectorAll('.nav-row')].map((row) => row.getAttribute('data-focus')),
    ).toEqual(['nav:card_header', 'nav:events_weather_language', 'nav:taps_refresh']);
    const opening = editor.shadowRoot!.querySelectorAll('.overview > .row-group')[1];
    expect(
      [...opening.querySelectorAll('.nav-row')].map((row) => row.getAttribute('data-focus')),
    ).toEqual(['nav:start', 'nav:full_size']);
    expect(text($(editor, '[data-focus="nav:card_header"] .nav-summary'))).toBe(
      'Title, colors and toolbar controls',
    );
    expect($(editor, '.scope-compact')).toBeNull();
    expect($(editor, 'input[name="scope"]')).toBeNull();
  });

  it('says on each layout’s row what the card does with it, and opens its page', async () => {
    const rows = async (config: Record<string, unknown>) => {
      const editor = await mountEditor({ ...THREE, ...config });
      const found = [...editor.shadowRoot!.querySelectorAll('.layout-open')].map((row) => [
        row.getAttribute('aria-label'),
        text(row.querySelector('.display-label')),
        text(row.querySelector('.layout-facts')),
      ]);
      return { editor, found };
    };
    const { editor, found } = await rows({});
    expect(found).toEqual([
      // One row for Agenda, whose page has List, Summary and Day Cards.
      ['Agenda Settings', 'Agenda', 'Opens in List · Viewers can also pick Summary'],
      ['Grid Settings', 'Grid', 'Opens in Several Days · Viewers can also pick Day'],
      [
        'Month Settings',
        'Month',
        'Opens in Full Month · Viewers can also pick Weeks or Day List · The card starts here',
      ],
      ['Year Settings', 'Year', 'Opens in Planner · Not in the layout switcher'],
    ]);
    // Nothing on the row picks: where the card opens is on a page of its own.
    expect($(editor, '.overview input[type="radio"]')).toBeNull();
    const { found: narrow } = await rows({
      config_version: 8,
      entities: undefined,
      profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
      toolbar: { show: true, overlay: true },
      narrow: { view: 'agenda', mode: 'summary' },
      overlay: { view: 'time_grid', time_grid: { mode: 'day' } },
    });
    expect(narrow.map(([, , facts]) => facts)).toEqual([
      'Opens in List · Viewers can also pick Day Cards or Summary · Narrow cards start here, in Summary',
      'Opens in Several Days · Viewers can also pick Day · Full size starts here, in Day',
      'Opens in Full Month · Viewers can also pick Weeks or Day List · Wide cards start here',
      'Opens in Planner · Viewers can also pick Month Columns',
    ]);
    // Opening a layout changes nothing on the card.
    await press(editor, 'layout:grid');
    expect($(editor, '.page[data-layout="grid"]')).not.toBeNull();
    expect(lastConfig(editor)).toBeUndefined();
  });

  it('lists a layout’s topics on its page, each opening under that layout', async () => {
    const editor = await mountEditor(THREE);
    await press(editor, 'layout:grid');
    expect(text($(editor, '.page-title'))).toBe('Grid');
    expect(text($(editor, '.page-sub'))).toBe('Layout');
    expect(
      [...editor.shadowRoot!.querySelectorAll('.layout-page .nav-row')].map((row) =>
        row.getAttribute('data-focus'),
      ),
    ).toEqual([
      'nav:opening',
      'nav:which_events',
      'nav:day_header',
      'nav:events',
      'nav:size_spacing',
      'nav:weather',
    ]);
    // Each topic says what it holds, whatever the layout stores; the first one what this layout asks.
    const hours = await mountEditor({ ...THREE, time_grid: { start_time: '07:00' } });
    await press(hours, 'layout:grid');
    expect(text($(hours, '[data-focus="nav:which_events"] .nav-summary'))).toBe(
      'Filters, order and past events',
    );
    const opening = (): string => text($(hours, '[data-focus="nav:opening"] .nav-summary'));
    expect(opening()).toBe('Modes, how many days, hours and lanes');
    await press(hours, 'back-top');
    await press(hours, 'layout:month');
    expect(opening()).toBe('Modes, how many weeks, and scrolling');
    await press(hours, 'back-top');
    await press(hours, 'layout:agenda');
    expect(opening()).toBe('Modes, how many days, and lanes');
    expect(text($(hours, '[data-focus="nav:which_events"] .nav-summary'))).toBe(
      'Filters, order and past events',
    );
    // Layout Defaults lists five: no forecast setting has a top level.
    await press(hours, 'back-top');
    await press(hours, 'layout:shared');
    expect(
      [...hours.shadowRoot!.querySelectorAll('.layout-page .nav-row')].map((row) =>
        row.getAttribute('data-focus'),
      ),
    ).toEqual([
      'nav:opening',
      'nav:which_events',
      'nav:day_header',
      'nav:events',
      'nav:size_spacing',
    ]);
    expect(opening()).toBe('How many days, from when, and lanes');
  });

  it('previews the layout To-dos returns to on its page, and says the card opens in To-dos', async () => {
    const editor = await mountEditor({
      config_version: CURRENT_CONFIG_VERSION,
      view: 'todos',
      profiles: [
        { id: 'anna', calendars: [{ entity: 'calendar.anna', color: '#F06292' }] },
        { id: 'chores', todo_lists: ['todo.chores'] },
      ],
      list: { show_past_events: true },
      toolbar: { show: true, view_switcher_layouts: ['list', 'grid', 'todos'] },
    });
    await besidePreview(editor);
    const open = async (prefix: string) => {
      $(editor, `[data-focus^="${prefix}"]`)!.click();
      await editor.updateComplete;
    };
    // Places that name no layout show the card as it opens, in To-dos: the overview, a profile's
    // page, a calendar's and a list's, though each is built in the layout To-dos returns to.
    expect([previewed(editor), line(editor)]).toEqual([undefined, undefined]);
    for (const [row, kind] of [
      ['child:entry:', 'calendar'],
      ['child:list:', 'list'],
    ]) {
      // The calendar's page, and the list's, from the page of the profile holding it.
      await goOverview(editor);
      $(editor, `[data-child-kind="${kind}"]`)!
        .closest('[data-profile]')!
        .querySelector<HTMLElement>('[data-focus^="profile-row:"]')!
        .click();
      await editor.updateComplete;
      expect([previewed(editor), line(editor)], 'profile').toEqual([undefined, undefined]);
      await open(row);
      expect([previewed(editor), line(editor)], row).toEqual([undefined, undefined]);
    }
    await goOverview(editor);
    // The card opens in To-dos, so Agenda's page draws List, though To-dos returns to it.
    await press(editor, 'layout:agenda');
    expect([previewed(editor), line(editor)]).toEqual([
      'list',
      'Preview shows Agenda · The card opens in To-do',
    ]);
    await press(editor, 'back-top');
    await press(editor, 'layout:grid');
    expect([previewed(editor), line(editor)]).toEqual([
      'grid',
      'Preview shows Grid · The card opens in To-do',
    ]);
    // On Stored Settings, a List line changed in place previews List; a calendar's does not.
    await press(editor, 'back-top');
    await press(editor, 'more:audit');
    const change = async (path: string) => {
      await press(editor, `more:audit:${path}`);
      await press(editor, `strip:audit:${path}:change`);
    };
    await change('agenda.list.show_past_events');
    expect(previewed(editor)).toBe('list');
    // Anna's own color, however Stored Settings spells its path.
    const color = [...editor.shadowRoot!.querySelectorAll<HTMLElement>('[data-audit]')]
      .map((row) => row.dataset.audit!)
      .filter((path) =>
        ['entities[0].accent_color', 'profiles[0].calendars[0].color'].includes(path),
      );
    expect(color).toHaveLength(1);
    await change(color[0]);
    expect(previewed(editor)).toBeUndefined();
  });

  it('names a topic’s layout, jumps to the same topic in another, and walks on', async () => {
    const editor = await mountEditor(THREE);
    await besidePreview(editor);
    await press(editor, 'layout:grid');
    await press(editor, 'nav:events');
    expect(text($(editor, '.page-sub'))).toBe('Grid');
    // Moving by heading names the layout too.
    expect($(editor, '.page-title')!.getAttribute('aria-label')).toBe('Event Appearance, Grid');
    expect(text($(editor, '.also-for'))).toBe('Also for: Agenda · Month · Layout Defaults');
    expect(text($(editor, '[data-focus="continue"]'))).toBe('Continue with Grid · Size & Spacing');
    expect(previewed(editor)).toBe('grid');
    expect(line(editor)).toBe('Preview shows Grid · The card opens in Month');
    await press(editor, 'also:agenda');
    expect(text($(editor, '.page-sub'))).toBe('Agenda');
    expect(text($(editor, '.page-title'))).toBe('Event Appearance');
    // The switcher offers List, so the preview keeps it.
    expect((editor as unknown as Previewing)._previewedScope()?.config).toMatchObject({
      toolbar: { view_switcher: true },
    });
    // The last topic of a layout walks on to the next layout's first.
    await press(editor, 'continue');
    expect(text($(editor, '.page-title'))).toBe('Size & Spacing');
    await press(editor, 'continue');
    expect(text($(editor, '.page-sub'))).toBe('Agenda');
    expect(text($(editor, '.page-title'))).toBe('Weather');
    // Layout Defaults has no Weather to jump to.
    expect(text($(editor, '.also-for'))).toBe('Also for: Grid · Month');
    await press(editor, 'continue');
    expect(text($(editor, '.page-sub'))).toBe('Grid');
    expect(text($(editor, '.page-title'))).toBe('How It Opens');
    // Also For and Continue replace the place, so Back returns to the layout's page opened first,
    // then to the overview, at the row that opened it.
    await press(editor, 'back-top');
    expect($(editor, '.page[data-layout="grid"]')).not.toBeNull();
    await press(editor, 'back-top');
    expect(editor.shadowRoot!.activeElement?.getAttribute('data-focus')).toBe('layout:grid');
  });

  it('edits the whole card on its own pages and Layout Defaults on its, previewing the card as it opens', async () => {
    const editor = await mountEditor(THREE);
    await goPage(editor, 'card_header');
    expect(text($(editor, '.page-sub'))).toBe('Whole Card');
    expect(previewed(editor)).toBeUndefined();
    expect($(editor, '.also-for')).toBeNull();
    await goOverview(editor);
    await press(editor, 'layout:shared');
    expect(text($(editor, '.page-title'))).toBe('Layout Defaults');
    expect(previewed(editor)).toBeUndefined();
    await goEntry(editor, keysOf(editor, 'entry')[0]);
    expect(previewed(editor)).toBeUndefined();
  });

  it('opens a result under the layout it belongs to, a calendar’s and a stored one not in use too', async () => {
    // Stored but not in use: Event Appearance under Agenda, the card's layout, not the whole card.
    const list = await mountEditor({ ...LIST_CARD, description_color: 'red' });
    await searchFor(list, 'description color');
    const inactive = resultRows(list).find((row) => row.id === 'events:description_color')!;
    await chooseResult(list, inactive.key);
    expect(text($(list, '.page-sub'))).toBe('Agenda');
    expect($(list, '.also-for')).not.toBeNull();
    // A calendar option only List offers, on a Grid card, which falls back to List on a narrow
    // screen: the calendar's page, which draws it.
    const grid = await mountEditor({
      config_version: CURRENT_CONFIG_VERSION,
      entities: ['calendar.anna'],
      view: 'grid',
    });
    await searchFor(grid, 'compact');
    const other = resultRows(grid).find((row) => row.id === 'calendar:compact_events_to_show')!;
    await chooseResult(grid, other.key);
    expect($(grid, '.entry-page')).not.toBeNull();
    expect(
      $(
        grid,
        '.jump [data-field="calendar:compact_events_to_show"], [data-field="calendar:compact_events_to_show"].jump',
      ),
    ).not.toBeNull();
  });

  it('goes back to the layout the card opens in once a calendar opened in another is left', async () => {
    // A result opens Anna's page with List added, for an option only List offers on a card that
    // never shows List: Grid alone, with no narrow fallback. Left, the overview and Anna's own
    // row are Grid's again, and the preview no longer draws List.
    const grid = await mountEditor({
      config_version: CURRENT_CONFIG_VERSION,
      entities: ['calendar.anna'],
      view: 'grid',
      time_grid: { min_days_fallback: 'cramp' },
    });
    const compact = '[data-field="calendar:compact_events_to_show"]';
    await searchFor(grid, 'compact');
    const other = resultRows(grid).find((row) => row.id === 'calendar:compact_events_to_show')!;
    await chooseResult(grid, other.key);
    expect($(grid, compact)).not.toBeNull();
    await goOverview(grid);
    await searchFor(grid, '');
    expect($(grid, '[data-focus^="profile-row:"]')).not.toBeNull();
    expect(previewed(grid)).toBeUndefined();
    await goEntry(grid, keysOf(grid, 'entry')[0]);
    expect($(grid, '.entry-page')).not.toBeNull();
    expect($(grid, '.scope-preview')).toBeNull();
    expect($(grid, compact)).toBeNull();
  });

  it('gathers the whole card’s own events, forecast and conventions on one page', async () => {
    const editor = await mountEditor({ ...THREE, first_day_of_week: 'monday' });
    await press(editor, 'nav:events_weather_language');
    expect(text($(editor, '.page-title'))).toBe('Events, Weather & Language');
    expect(text($(editor, '.page-sub'))).toBe('Whole Card');
    expect(
      [...editor.shadowRoot!.querySelectorAll('.page-group[data-heading]')].map((group) =>
        text(group.querySelector('.heading')),
      ),
    ).toEqual(['Which Events', 'Forecast', 'Format & Language']);
    expect(
      $(editor, '[data-field="content:start_date_mode"][data-composed="chips"]'),
    ).not.toBeNull();
    for (const id of [
      'content:event_type',
      'content:hide_when_empty',
      'weather:weather_entity',
      'content:first_day_of_week',
      'content:time_format',
      'content:language_mode',
    ]) {
      expect($(editor, `[data-setting="${id}"]`), id).not.toBeNull();
    }
    // The page is the whole card's, so none of its settings says so.
    expect(
      [...editor.shadowRoot!.querySelectorAll('.fact')].some((fact) => text(fact) === 'Whole Card'),
    ).toBe(false);
    // Days To Show is each layout's own: the line names the layouts this card shows that count
    // days. The forecast's names every layout the card shows, an entity or none.
    expect([...editor.shadowRoot!.querySelectorAll('.layout-links')].map(text)).toEqual([
      'Days to show, per layout: List · Grid',
      'Show the forecast in: List · Grid · Month',
    ]);
    expect(
      $(editor, '[data-focus="links:content:days_to_show:grid"]')!.getAttribute('aria-label'),
    ).toBe('Days To Show in Grid');
    // With no entity, a forecast link opens that layout's Weather at the entity it needs first.
    await press(editor, 'links:weather:weather.position:month');
    expect(text($(editor, '.page-title'))).toBe('Weather');
    expect(text($(editor, '.page-sub'))).toBe('Month');
    expect(
      editor.shadowRoot!.activeElement?.closest('[data-field]')?.getAttribute('data-field'),
    ).toBe('weather:weather_entity');
    await goOverview(editor);
    await press(editor, 'nav:events_weather_language');
    await press(editor, 'links:content:days_to_show:grid');
    expect(text($(editor, '.page-title'))).toBe('How It Opens');
    expect(text($(editor, '.page-sub'))).toBe('Grid');
    // With one, it opens the layout's Show The Forecast, which choosing the entity here leaves off.
    const weather = await mountEditor({ ...THREE, weather_entity: 'weather.home' });
    await press(weather, 'nav:events_weather_language');
    await press(weather, 'links:weather:weather.position:month');
    expect(text($(weather, '.page-title'))).toBe('Weather');
    expect(text($(weather, '.page-sub'))).toBe('Month');
    expect(
      weather.shadowRoot!.activeElement?.closest('[data-field]')?.getAttribute('data-field'),
    ).toBe('weather:weather.position');
  });

  it('names a whole-card setting on a topic by a row that opens it at home', async () => {
    const editor = await mountEditor({ ...THREE, first_day_of_week: 'monday' });
    await press(editor, 'layout:grid');
    await press(editor, 'nav:day_header');
    const reference = '[data-focus="reference:content:first_day_of_week"]';
    expect($(editor, reference)!.getAttribute('aria-label')).toBe(
      'First Day Of Week: Monday. Whole Card. Opens Events, Weather & Language',
    );
    expect(text($(editor, '[data-reference="content:first_day_of_week"] .setting-facts'))).toBe(
      'Whole Card · Events, Weather & Language',
    );
    // Its field is at home alone, so search's landing and Pick From Preview find it there.
    expect($(editor, '[data-field="content:first_day_of_week"]')).toBeNull();
    await press(editor, 'reference:content:first_day_of_week');
    expect(text($(editor, '.page-title'))).toBe('Events, Weather & Language');
    expect(
      editor.shadowRoot!.activeElement?.closest('[data-setting]')?.getAttribute('data-setting'),
    ).toBe('content:first_day_of_week');
    // The line under the header returns to the row on Grid's Days; Back goes up from either.
    await press(editor, 'return');
    expect(text($(editor, '.page-sub'))).toBe('Grid');
    expect(editor.shadowRoot!.activeElement?.getAttribute('data-focus')).toBe(
      'reference:content:first_day_of_week',
    );
    // Start Date stays editable beside Days To Show, and says it is the whole card's.
    await goOverview(editor);
    await press(editor, 'layout:grid');
    await press(editor, 'nav:opening');
    const chips = $(editor, '[data-field="content:start_date_mode"][data-composed="chips"]')!;
    expect([...chips.querySelectorAll('.fact')].map(text)).toContain('Whole Card');
    await press(editor, 'back-top');
    await press(editor, 'nav:which_events');
    expect($(editor, '[data-reference="content:event_type"]')).not.toBeNull();
    expect($(editor, '[data-reference="content:hide_when_empty"]')).not.toBeNull();
  });

  it('positions the box around every input it hides, so focusing one scrolls nothing', () => {
    const css = styles.cssText.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ');
    const rules = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].map(([, selector, body]) => ({
      selectors: selector.split(',').map((each) => each.trim()),
      body,
    }));
    const hidden = rules
      .filter(({ body }) => /position: absolute/.test(body) && /opacity: 0/.test(body))
      .flatMap(({ selectors }) => selectors)
      .filter((selector) => / input$/.test(selector))
      .map((selector) => selector.replace(/ input$/, ''));
    expect(hidden.sort()).toEqual(['.chip-choice', '.color-row', '.color-swatch']);
    for (const box of hidden) {
      const positioned = rules.some(
        ({ selectors, body }) =>
          selectors.includes(box) && /position: (relative|absolute|fixed|sticky)/.test(body),
      );
      expect(positioned, box).toBe(true);
    }
  });

  it('counts what each scope stores, as the YAML holds it', () => {
    const raw = {
      ...LIST_CARD,
      config_version: 5,
      title: 'Family',
      days_to_show: 7,
      grid_options: { columns: 12 },
      card_mod: { style: '' },
      empty_day_text: '',
      list: { day_spacing: '12px' },
      time_grid: { start_time: '07:00', end_time: '21:00', hour_height: null },
      month: { min_day_width: 90, cell_event_font_size: null },
    };
    const counts = Object.fromEntries(
      WORKSPACES.map((workspace) => [workspace, storedCount(raw, workspace)]),
    );
    expect(counts).toEqual({ shared: 2, list: 1, column: 0, grid: 2, month: 1 });
  });
});

/**
 * Columns and Grid fall back to List on a narrow screen, and the list they draw then is List's,
 * with List's settings rather than theirs. Where the fallback is chosen, and beside Starting
 * Layout, the editor says so.
 */
describe('the list a side-by-side layout falls back to', () => {
  const OWN = /List’s own settings/;

  it('says beside Starting Layout that it uses List’s own settings', async () => {
    const editor = await mountEditor({ ...LIST_CARD, view: 'grid' });
    await openPageOf(editor, 'card:starting_layout');
    expect(helperOf(editor, 'card:starting_layout')).toMatch(/fall back to List/);
    expect(helperOf(editor, 'card:starting_layout')).toMatch(OWN);
    editor.remove();
  });

  it.each([
    ['column', 'layout:narrow_fit'],
    ['grid', 'layout:narrow_fit'],
  ])('says so under %s’s When Too Narrow', async (layout, id) => {
    const editor = await mountEditor({ ...LIST_CARD, view: layout });
    await editLayout(editor, layout);
    await openPageOf(editor, id);
    expect(helperOf(editor, id)).toMatch(OWN);
    editor.remove();
  });
});

// A row per layout, each the shape of Quick Setup's example rows (the approved Starting Layout
// option C): a native radio, the layout's picture, then its name over its description.
describe('Starting Layout', () => {
  it('stacks the rows at every width, sharing Quick Setup’s row, text and line rules', () => {
    const css = styles.cssText.replace(/\s+/g, ' ');
    expect(css).toMatch(/\.display-choices \{ display: flex; flex-direction: column; gap: 8px; \}/);
    expect(css).not.toMatch(/grid-template-columns: repeat\(3/);
    expect(css).toMatch(/\.story-tile, \.display-choice \{ display: flex; align-items: center;/);
    expect(css).toMatch(/\.story-text, \.display-choice > \.display-text \{ flex: 1;/);
    expect(css).toMatch(/\.story-detail, \.display-choice \.display-description \{/);
    expect(css).toMatch(/\.display-image \{ flex: none; width: 48px; height: 32px;/);
  });
});

// A frame that does not clip, so a focus ring is never cut, leaves each fill drawn against its edge
// to round the corners it shares with it. A square corner there crosses the frame's curve and
// covers its border.
describe('a row’s fill inside a rounded frame', () => {
  const all = declarations(styles.cssText);
  const on = (selector: string, property: string) =>
    all
      .filter((each) => each.selectors.includes(selector) && each.property === property)
      .map(({ value }) => value);
  // Each framed list: the element its rows are, and the rules that round the row at its top and
  // the row at its bottom.
  const FRAMES = [
    {
      frame: '.row-group',
      row: '.nav-row',
      top: [
        '.row-group > .rows:first-child > .nav-row:first-child',
        '.row-group > .result:first-child > .nav-row',
      ],
      bottom: [
        '.row-group > .rows:last-child > .nav-row:last-child',
        '.row-group > .result:last-child > .nav-row',
        '.row-group > .nav-row:last-child',
      ],
    },
    {
      frame: '.layout-block',
      row: '.nav-row',
      top: [],
      bottom: ['.layout-block > .layout-defaults:last-child > .nav-row:last-child'],
    },
    {
      frame: '.menu',
      row: '.menu-item',
      top: ['.menu-item:first-child'],
      bottom: ['.menu-item:last-child'],
    },
  ];

  it('rounds a list row at a frame’s top or bottom inside the frame’s curve', () => {
    const corners = (selector: string) =>
      ['top-left', 'top-right', 'bottom-left', 'bottom-right'].map((corner) =>
        on(selector, `border-${corner}-radius`),
      );
    // The frame's radius less its border and the padding between it and the rows: a circle that
    // size, set in the row's corner, meets the frame's inner curve only at its side.
    const fits = FRAMES.map(({ frame, top, bottom }) => {
      const [radius] = on(frame, 'border-radius');
      const border = parseFloat(on(frame, 'border')[0]);
      const padding = on(frame, 'padding')[0].split(' ').map(parseFloat);
      const [above, below] = [padding[0], padding[padding.length > 2 ? 2 : 0]];
      const fit = (inset: number) =>
        /^\d+px$/.test(radius) ? `${parseFloat(radius) - inset}px` : `calc(${radius} - ${inset}px)`;
      for (const selector of top) {
        const value = fit(border + above);
        expect(corners(selector), selector).toEqual([[value], [value], [], []]);
      }
      for (const selector of bottom) {
        const value = fit(border + below);
        expect(corners(selector), selector).toEqual([[], [], [value], [value]]);
      }
      return `${frame}: ${fit(border + below)}`;
    });
    expect(fits).toEqual([
      '.row-group: calc(var(--ha-card-border-radius, 12px) - 5px)',
      '.layout-block: calc(var(--ha-card-border-radius, 12px) - 13px)',
      '.menu: 3px',
    ]);
  });

  it('rounds exactly the rows that touch a frame’s edge, on the overview, a page, search and the menu', async () => {
    const editor = await mountEditor({
      config_version: CURRENT_CONFIG_VERSION,
      entities: ['calendar.anna'],
      view: 'month',
    });
    const press = async (key: string) => {
      editor.shadowRoot!.querySelector<HTMLElement>(`[data-focus="${key}"]`)!.click();
      await editor.updateComplete;
    };
    // The row a frame's edge runs along: its first or last element, through any wrapper, if that
    // is a row; none where a heading, a note or a field comes first.
    const edgeRow = (
      frame: Element,
      row: string,
      end: 'firstElementChild' | 'lastElementChild',
    ) => {
      for (let node = frame[end]; node; node = node[end]) {
        if (node.matches(row)) return node;
      }
      return null;
    };
    const seen = new Map<string, { rows: number; top: number; bottom: number }>();
    const reconcile = (where: string) => {
      for (const { frame: kind, row: rowSelector, top, bottom } of FRAMES) {
        const tally = seen.get(kind) ?? { rows: 0, top: 0, bottom: 0 };
        for (const frame of editor.shadowRoot!.querySelectorAll(kind)) {
          const first = edgeRow(frame, rowSelector, 'firstElementChild');
          const last = edgeRow(frame, rowSelector, 'lastElementChild');
          const rounded = (row: Element, rules: string[]) =>
            rules.length > 0 && row.matches(rules.join(', '));
          for (const row of frame.querySelectorAll(rowSelector)) {
            const name = `${where}: ${kind} ${row.getAttribute('data-focus') ?? row.getAttribute('data-pref')}`;
            expect(rounded(row, top), `${name} (top)`).toBe(row === first);
            expect(rounded(row, bottom), `${name} (bottom)`).toBe(row === last);
            tally.rows++;
            if (row === first) tally.top++;
            if (row === last) tally.bottom++;
          }
        }
        seen.set(kind, tally);
      }
    };
    await press('prefs-menu');
    reconcile('overview');
    await press('prefs-menu');
    await press('layout:grid');
    reconcile('Grid');
    await goOverview(editor);
    await searchFor(editor, 'week');
    expect(resultRows(editor).length).toBeGreaterThan(1);
    reconcile('search');
    // The overview's two lists end on a row, the layout page's list starts and ends on one, and
    // so does a list of results; Layout Defaults ends the Layouts block; the menu's one item is its
    // first and its last.
    const list = seen.get('.row-group')!;
    expect(list.top).toBeGreaterThanOrEqual(2);
    expect(list.bottom).toBeGreaterThanOrEqual(4);
    expect(list.rows).toBeGreaterThan(list.top + list.bottom);
    expect(seen.get('.layout-block')).toMatchObject({ top: 0 });
    expect(seen.get('.layout-block')!.bottom).toBeGreaterThanOrEqual(1);
    expect(seen.get('.menu')).toMatchObject({ top: 1, bottom: 1 });
  });
});

describe('Quick Setup banner', () => {
  it('leaves focus on the search field once dismissed, not at the top of the page', async () => {
    const editor = await mountEditor({
      type: 'custom:calendar-card-pro',
      config_version: 5,
      entities: ['calendar.anna'],
      days_to_show: 3,
    });
    const dismiss = editor.shadowRoot!.querySelector<HTMLButtonElement>('.quick-setup-dismiss')!;
    dismiss.focus();
    // Home Assistant draws the search box inside its form a frame or two later.
    editor
      .shadowRoot!.querySelector('ha-form.filter-form')!
      .appendChild(document.createElement('input'));
    dismiss.click();
    for (let frame = 0; frame < 3; frame++) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      await editor.updateComplete;
    }
    expect(editor.shadowRoot!.querySelector('.quick-setup-dismiss')).toBeNull();
    const focused = editor.shadowRoot!.activeElement;
    expect(focused?.tagName).toBe('INPUT');
    expect(focused?.closest('ha-form.filter-form')).toBeTruthy();
  });

  it('shows on a card the v7.1 picker started, saved untouched (backlog item 899)', async () => {
    const v71 = {
      type: 'custom:calendar-card-pro',
      config_version: 6,
      entities: [
        { entity: 'calendar.anna', accent_color: '#1e88e5' },
        { entity: 'calendar.ben', accent_color: '#f4511e' },
      ],
      days_to_show: 3,
      toolbar: { show: true, refresh: false },
      event_gap: '3px',
      event_spacing: '3px',
      event_background_opacity: 12,
      vertical_line_width: '3px',
      show_location: false,
      day_font_size: '24px',
      _ccp_picker_calendar: ['calendar.anna', 'calendar.ben'],
    };
    const banner = async (written: Record<string, unknown>) => {
      const editor = await mountEditor(written);
      const shown = editor.shadowRoot!.querySelector('.quick-setup-dismiss') !== null;
      editor.remove();
      return shown;
    };
    expect(await banner(v71)).toBe(true);
    expect(await banner({ ...v71, event_gap: '4px' })).toBe(false);
    // Saved back upgraded, it reads as a current starter told to hide its initials.
    expect(await banner(migrate(v71).config)).toBe(false);
  });

  it('shows on a card fresh from the card picker', () => {
    expect(
      isFreshCard({
        type: 'custom:calendar-card-pro',
        config_version: 5,
        entities: ['calendar.anna'],
        days_to_show: 3,
        _description: undefined,
      }),
    ).toBe(true);
  });

  it('shows beside keys the card does not own, and with no calendar yet', () => {
    expect(isFreshCard({ type: 'custom:calendar-card-pro', grid_options: { columns: 12 } })).toBe(
      true,
    );
  });

  it('does not show once the card stores a setting, a layout block or a second calendar', () => {
    expect(isFreshCard({ ...LIST_CARD })).toBe(false);
    expect(isFreshCard({ type: 'custom:calendar-card-pro', list: {} })).toBe(false);
    expect(
      isFreshCard({ type: 'custom:calendar-card-pro', entities: ['calendar.a', 'calendar.b'] }),
    ).toBe(false);
    expect(isFreshCard({ type: 'custom:calendar-card-pro', show_past_events: false })).toBe(false);
  });

  it('does not show on a card with to-do lists or to-do settings, a to-do-only card included', () => {
    const fresh = { type: 'custom:calendar-card-pro', entities: ['calendar.anna'] };
    expect(isFreshCard({ type: 'custom:calendar-card-pro', todo_lists: ['todo.chores'] })).toBe(
      false,
    );
    expect(isFreshCard({ ...fresh, todo_lists: ['todo.chores'] })).toBe(false);
    expect(isFreshCard({ ...fresh, todos: { sidebar: 'open' } })).toBe(false);
  });

  it('does not take a day count other than the card picker’s for the stub', () => {
    // Quick Setup reads a fresh card's one calendar as the picker's, and replaces it.
    const card = { type: 'custom:calendar-card-pro', entities: ['calendar.anna'] };
    expect(isFreshCard({ ...card, days_to_show: 60 })).toBe(false);
    expect(isFreshCard({ ...card, days_to_show: '3' })).toBe(false);
    expect(isFreshCard({ ...card, days_to_show: 3 })).toBe(true);
    expect(isFreshCard(card)).toBe(true);
  });
});

describe('section row descriptions', () => {
  const rows = (editor: Element): string[][] =>
    [...editor.shadowRoot!.querySelectorAll('.overview .nav-row')].map((row) => [
      row.getAttribute('data-focus') ?? '',
      row.querySelector('.nav-summary')?.textContent?.replace(/\s+/g, ' ').trim() ?? '',
    ]);

  it('describes every page', () => {
    for (const page of PAGES) expect(EDITOR_STRINGS[page.descriptionKey], page.id).toBeTruthy();
  });

  it('says what each page holds, whatever the card stores but where it opens', async () => {
    const plain = await mountEditor(LIST_CARD);
    const busy = await mountEditor({
      ...LIST_CARD,
      title: 'Family',
      toolbar: { show: true, reset: false },
      show_time: false,
      event_tap_action: { action: 'none' },
      list: { show_past_events: true },
      overlay: { view: 'month', toolbar: { show: false }, title: 'Big' },
    });
    // Opening & Switching's two rows say what is set.
    const start = ([key]: string[]) => key === 'nav:start' || key === 'nav:full_size';
    expect(rows(busy).filter((row) => !start(row))).toEqual(
      rows(plain).filter((row) => !start(row)),
    );
    expect(rows(busy).find(start)).toEqual([
      'nav:start',
      'Opens in Agenda (List) · 4 layouts in the switcher',
    ]);
    expect(rows(plain)).toEqual([
      ['all-sources', 'Search, reorder, move and copy every calendar and list'],
      ['nav:card_header', 'Title, colors and toolbar controls'],
      ['nav:events_weather_language', 'Start date, week start and time format'],
      ['nav:taps_refresh', 'Tap and hold actions, editing, return to start and refresh'],
      ['nav:start', 'Opens in Agenda (List)'],
      ['nav:full_size', 'Opens in Grid (Several Days) · 7 days · 4 layouts in the switcher'],
      ['layout:shared', 'What a layout uses where it has no value of its own'],
      ['more:audit', 'What is set, grouped by where it lives'],
      ['more:example', 'Quick Setup: an example card and a few questions'],
    ]);
  });

  it('counts nothing a calendar or a page stores', async () => {
    const editor = await mountEditor({
      ...LIST_CARD,
      entities: [{ entity: 'calendar.anna', accent_color: '#e57373', blocklist: 'Private' }],
      title: 'Family',
    });
    expect(editor.shadowRoot!.textContent).not.toMatch(/Set: \d/);
  });
});

describe('the starting layout', () => {
  it('says which layouts the switcher offers once a pick adds one to them', async () => {
    const editor = await mountEditor({
      type: 'custom:calendar-card-pro',
      config_version: 5,
      entities: ['calendar.anna'],
      toolbar: { show: true, view_switcher_layouts: ['list', 'grid'] },
    });
    await changeField(editor, 'card:starting_layout', 'month');
    const notice = () =>
      [
        ...editor.shadowRoot!.querySelectorAll(
          '[data-field="card:toolbar.view_switcher_layouts"] *',
        ),
      ]
        .map((node) => node.textContent?.trim())
        .find((line) => line?.startsWith('The layout switcher now offers'));
    expect(notice()).toBe('The layout switcher now offers Agenda, Grid, and Month.');
    // Back to a layout it already offers: nothing new to say.
    await changeField(editor, 'card:starting_layout', 'grid');
    expect(notice()).toBeUndefined();
  });
});
