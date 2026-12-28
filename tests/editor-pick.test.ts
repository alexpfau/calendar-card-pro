/**
 * Pick From Preview in the editor (`views/pick.ts`, `element.ts` › `_pickPart`).
 *
 * The editor is mounted the way Home Assistant's card dialog holds it: inside a shadow root of
 * its own, beside the real card in preview mode, the card a light child of what wraps it. Only
 * the shape is copied; no Home Assistant element is named or needed.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { answerNullForFocusElsewhere } from './helpers/active-element';
import { fakeHass, pagesOf } from './helpers/editor-host';
import type * as Types from '../src/config/types';
import { migrate } from '../src/config/v8/migrate';
import { composeFullSize } from '../src/config/v8/overlay';
import { CalendarCardProEditor } from '../src/rendering/editor/element';

const EDITOR_TAG = 'pick-test-editor';
if (!customElements.get(EDITOR_TAG))
  customElements.define(EDITOR_TAG, class extends CalendarCardProEditor {});

type Card = HTMLElementTagNameMap['calendar-card-pro-dev'];
type Editor = CalendarCardProEditor & { updateComplete: Promise<boolean> };

// Nothing a List-or-other-layout migration would ask about, so the editor opens on its overview.
// A card the editor wrote (backlog item 821): its calendars under profiles, every id written.
const CONFIG = {
  type: 'custom:calendar-card-pro-dev',
  config_version: 7,
  profiles: [
    { id: 'anna', calendars: ['calendar.anna'] },
    { id: 'ben', calendars: ['calendar.ben'] },
  ],
  days_to_show: 3,
  toolbar: { show: true, legend: 'chips' },
};

async function makeCard(config: Record<string, unknown>, preview = true): Promise<Card> {
  const card = document.createElement('calendar-card-pro-dev');
  vi.spyOn(card, 'updateEvents').mockResolvedValue();
  card.setConfig(config);
  card.preview = preview;
  card.hass = {
    states: {},
    locale: { language: 'en' },
    callApi: async () => [],
    connection: { subscribeMessage: () => Promise.reject({ code: 'unknown_command' }) },
  } as unknown as Types.Hass;
  const now = Date.now();
  const at = (hours: number) => new Date(now + hours * 3_600_000).toISOString();
  card.events = [
    {
      summary: 'Dentist',
      start: { dateTime: at(1) },
      end: { dateTime: at(2) },
      location: 'Maple Street Clinic',
      _entityId: 'calendar.anna',
    },
  ].map((each) => ({ ...each, _matchedConfig: card.config.entities[0] as Types.EntityConfig }));
  card.isInitialLoad = false;
  return card;
}

/**
 * Home Assistant's dialog, in shape: the editor in a shadow root, the preview beside it, and on a
 * sections dashboard (`section`) inside a section's shadow root one level further down.
 */
async function dialog(
  options: {
    preview?: boolean;
    editMode?: boolean;
    section?: boolean;
    card?: Record<string, unknown>;
    editor?: Record<string, unknown>;
  } = {},
) {
  const host = document.createElement('div');
  const root = host.attachShadow({ mode: 'open' });
  const holder = document.createElement('div');
  const editor = document.createElement(EDITOR_TAG) as Editor;
  editor.hass = fakeHass() as Types.Hass;
  editor.setConfig((options.editor ?? CONFIG) as unknown as Types.Config);
  holder.attachShadow({ mode: 'open' }).append(editor);
  const wrap = document.createElement('div');
  const card = await makeCard(options.card ?? CONFIG, options.preview ?? true);
  if (options.editMode) card.editMode = true;
  wrap.append(card);
  if (options.section) {
    const section = document.createElement('div');
    section.attachShadow({ mode: 'open' }).append(wrap);
    root.append(holder, section);
  } else {
    root.append(holder, wrap);
  }
  document.body.append(host);
  await settle(editor, card);
  return { editor, card, wrap };
}

async function settle(editor: Editor, card?: Card): Promise<void> {
  for (let round = 0; round < 4; round++) {
    await editor.updateComplete;
    await card?.updateComplete;
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

const $ = (editor: Editor, selector: string) =>
  editor.shadowRoot!.querySelector<HTMLElement>(selector);
const text = (element: Element | null): string =>
  element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
const pickButton = (editor: Editor) => $(editor, '[data-focus="pick"]');

/** Every sentence the live region says from now on. */
function listen(editor: Editor): string[] {
  const said: string[] = [];
  const region = $(editor, '.live-region')!;
  new MutationObserver(() => {
    const text = region.textContent?.trim();
    if (text) said.push(text);
  }).observe(region, { childList: true, characterData: true, subtree: true });
  return said;
}

function fire(target: Element, type: string, init: Record<string, unknown> = {}): Event {
  const event = type.startsWith('pointer')
    ? new PointerEvent(type, { bubbles: true, composed: true, cancelable: true, ...init })
    : new MouseEvent(type, { bubbles: true, composed: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
}

answerNullForFocusElsewhere();

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe('Pick From Preview', () => {
  it('pairs temporary switching and yields to scoped editing and the picker', async () => {
    const config = {
      ...CONFIG,
      config_version: 6,
      view: 'list',
      toolbar: { show: true, view_switcher: true, view_switcher_layouts: ['list', 'month'] },
    };
    const { editor, card, wrap } = await dialog({ card: config, editor: config, editMode: true });
    const changed = vi.fn();
    editor.addEventListener('config-changed', changed);
    const press = async (target: Card, view: string) => {
      const root = target.shadowRoot!;
      target['_handleWidthMeasured'](1000);
      await settle(editor, target);
      root
        .querySelector<HTMLElement>(
          `.view-switcher-segment[data-view="${view === 'list' ? 'agenda' : view}"]`,
        )!
        .click();
      await settle(editor, target);
    };
    await press(card, 'month');
    expect(card.effectiveView).toBe('month');

    $(editor, '[data-focus="nav:full_size"]')!.click();
    await settle(editor, card);
    expect(card.effectiveView).toBe('grid');
    $(editor, '[data-focus="back-top"]')!.click();
    await settle(editor, card);

    await press(card, 'month');
    expect(card.effectiveView).toBe('month');
    // Even the authored layout's page has precedence over a temporary choice.
    $(editor, '[data-focus="layout:agenda"]')!.click();
    await settle(editor, card);
    expect(card.effectiveView).toBe('list');
    $(editor, '[data-focus="back-top"]')!.click();
    await settle(editor, card);

    await press(card, 'month');
    expect(card.effectiveView).toBe('month');
    const replacement = await makeCard(config);
    replacement.editMode = true;
    wrap.replaceChildren(replacement);
    await settle(editor, replacement);
    expect(replacement.effectiveView).toBe('list');
    await press(replacement, 'month');
    expect(replacement.effectiveView).toBe('month');
    await press(replacement, 'list');
    pickButton(editor)!.click();
    await settle(editor, replacement);
    const switcher = replacement.shadowRoot!.querySelector<HTMLElement>(
      '.view-switcher-pill, .view-switcher-segment[data-view="month"]',
    )!;
    fire(switcher, 'click');
    await settle(editor, replacement);
    expect(replacement.effectiveView).toBe('list');
    expect(replacement.shadowRoot!.querySelector('dialog.layout-menu[open]')).toBeNull();
    expect(changed).not.toHaveBeenCalled();
  });

  it('draws no button where the dialog shows no preview of the card', async () => {
    const { editor } = await dialog({ preview: false });
    expect(pickButton(editor)).toBeNull();
    const alone = document.createElement(EDITOR_TAG) as Editor;
    alone.hass = fakeHass() as Types.Hass;
    alone.setConfig(CONFIG as unknown as Types.Config);
    document.body.append(alone);
    await settle(alone);
    expect(pickButton(alone)).toBeNull();
  });

  it('finds the preview a sections dashboard holds in a section, one shadow root down', async () => {
    const { editor, card } = await dialog({ section: true });
    expect(pickButton(editor)).not.toBeNull();
    pickButton(editor)!.click();
    await settle(editor, card);
    expect(card.shadowRoot!.querySelector('.ccp-pick-layer')).not.toBeNull();
  });

  it('never reaches a card two shadow roots below the dialog, as a dashboard’s own cards are', async () => {
    const { editor, wrap } = await dialog({ preview: false });
    const deeper = document.createElement('div');
    const inner = document.createElement('div');
    inner.attachShadow({ mode: 'open' }).append(await makeCard(CONFIG));
    deeper.attachShadow({ mode: 'open' }).append(inner);
    wrap.append(deeper);
    editor.requestUpdate();
    await settle(editor);
    expect(pickButton(editor)).toBeNull();
  });

  it('turns on from its button, beside Undo and Redo, and Escape turns it off', async () => {
    const { editor, card } = await dialog();
    const button = pickButton(editor)!;
    expect(button.getAttribute('aria-label')).toBe('Pick From Preview');
    expect(button.closest('.search-row')).not.toBeNull();
    button.click();
    await settle(editor, card);
    expect(pickButton(editor)!.getAttribute('aria-pressed')).toBe('true');
    expect($(editor, '[data-pick-banner]')!.textContent).toContain(
      'Click a part of the preview to open its settings.',
    );
    // A pick takes a pointer, so the banner names what the keyboard does instead.
    expect($(editor, '[data-pick-banner]')!.textContent).toContain(
      'From the keyboard, search the settings or open their pages instead.',
    );
    expect(card.shadowRoot!.querySelector('.ccp-pick-layer')).not.toBeNull();

    $(editor, '.card-config')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }),
    );
    await settle(editor, card);
    expect($(editor, '[data-pick-banner]')).toBeNull();
    expect(pickButton(editor)!.getAttribute('aria-pressed')).toBe('false');
    expect(card.shadowRoot!.querySelector('.ccp-pick-layer')).toBeNull();
    expect(editor.shadowRoot!.activeElement).toBe(pickButton(editor));
  });

  it('keeps the preview’s own gestures from the card while on, and only then', async () => {
    const { editor, card } = await dialog();
    const location = card.shadowRoot!.querySelector('.location span')!;
    const seen: string[] = [];
    for (const type of ['pointerdown', 'pointerup', 'contextmenu', 'click']) {
      location.parentElement!.addEventListener(type, () => seen.push(type));
    }
    pickButton(editor)!.click();
    await settle(editor, card);
    fire(location, 'pointerdown', { pointerType: 'mouse' });
    fire(location, 'pointerup', { pointerType: 'mouse' });
    const menu = fire(location, 'contextmenu');
    expect(menu.defaultPrevented).toBe(true);
    expect(seen).toEqual([]);

    $(editor, '[data-pick-banner] button')!.click();
    await settle(editor, card);
    fire(location, 'pointerdown', { pointerType: 'mouse' });
    expect(seen).toEqual(['pointerdown']);
  });

  it('opens the part clicked: its page, its heading, its first setting marked', async () => {
    const { editor, card } = await dialog();
    pickButton(editor)!.click();
    await settle(editor, card);
    const said = listen(editor);
    const day = card.shadowRoot!.querySelector('.date-column .day')!;
    fire(day, 'pointermove', { pointerType: 'mouse' });
    expect(card.shadowRoot!.querySelector('.ccp-pick-label')!.textContent).toBe(
      'Days › Date · Click to Edit',
    );
    fire(day, 'click');
    await settle(editor, card);
    expect($(editor, '.page[data-page="day_header"]')).not.toBeNull();
    // Every setting is drawn, so the heading's first in the registry, opened by the jump.
    const jump = $(editor, '.page-group[data-heading="heading.date"] .jump [data-field]');
    expect(jump?.getAttribute('data-field')).toBe('day_header:date_vertical_alignment');
    expect($(editor, '[data-pick-banner]')).toBeNull();
    expect(card.shadowRoot!.querySelector('.ccp-pick-layer')).toBeNull();
    expect(said).toContain('Showing Days › Date.');
  });

  it('opens Weeks at its first setting of its own, past First Day Of Week’s row', async () => {
    const weeks = { ...CONFIG, show_week_numbers: 'iso', first_day_of_week: 'monday' };
    const { editor, card } = await dialog({ card: weeks, editor: weeks });
    pickButton(editor)!.click();
    await settle(editor, card);
    fire(card.shadowRoot!.querySelector('.week-number')!, 'click');
    await settle(editor, card);
    expect($(editor, '.page[data-page="day_header"]')).not.toBeNull();
    const heading = '.page-group[data-heading="heading.weeks"]';
    // The heading opens with the whole card's First Day Of Week, a row that opens it at home.
    expect($(editor, `${heading} [data-reference="content:first_day_of_week"]`)).not.toBeNull();
    const jump = $(editor, `${heading} .jump [data-field]`);
    expect(jump?.getAttribute('data-field')).toBe('day_header:week_number_mode');
    expect(editor.shadowRoot!.activeElement?.closest('[data-reference]')).toBeNull();
    expect(editor.shadowRoot!.activeElement?.closest('.jump')).not.toBeNull();
  });

  it('opens a heading whose settings are all folded at its first, opened', async () => {
    const { editor, card } = await dialog();
    pickButton(editor)!.click();
    await settle(editor, card);
    const said = listen(editor);
    const location = card.shadowRoot!.querySelector('.location span')!;
    fire(location, 'pointermove', { pointerType: 'mouse' });
    expect(card.shadowRoot!.querySelector('.ccp-pick-label')!.textContent).toBe(
      'Event Appearance › Location · Click to Edit',
    );
    fire(location, 'click');
    await settle(editor, card);
    const jump = $(editor, '.page-group[data-heading="location"] .jump [data-field]');
    expect(jump).not.toBeNull();
    expect(
      editor.shadowRoot!.activeElement?.closest('.page-group')?.getAttribute('data-heading'),
    ).toBe('location');
    expect(said).toContain('Showing Event Appearance › Location.');
  });

  it('opens Layouts in Switcher for the layout switcher, on the page of the start', async () => {
    const { editor, card } = await dialog();
    pickButton(editor)!.click();
    await settle(editor, card);
    const said = listen(editor);
    // The preview is not measured here, so it draws the switcher collapsed: its button stands
    // for it, as a segment does on a wider card (editor-pick-map.test.ts maps both forms).
    const switcher = card.shadowRoot!.querySelector(
      '.view-switcher-collapsed .view-switcher-pill',
    )!;
    fire(switcher, 'pointermove', { pointerType: 'mouse' });
    expect(card.shadowRoot!.querySelector('.ccp-pick-label')!.textContent).toBe(
      'Start & Layout Switcher › Layout Switcher · Click to Edit',
    );
    fire(switcher, 'click');
    await settle(editor, card);
    // Not the toolbar's switches: a checkbox per layout the switcher offers.
    const jump = $(editor, '.page-group[data-heading="heading.switching"] .jump [data-field]');
    expect(jump?.getAttribute('data-field')).toBe('card:toolbar.view_switcher_layouts');
    expect(
      editor.shadowRoot!.querySelectorAll('[data-composed="layouts"] input[type="checkbox"]'),
    ).toHaveLength(4);
    expect(said).toContain('Showing Start & Layout Switcher › Layout Switcher.');
  });

  // On Full-Size Settings the preview draws the card as full size opens it, so a part of its
  // toolbar opens the full-size card's own Toolbar, and a part full size takes from the card opens
  // where it always does, under the layout full size opens in.
  it('previews the card full size on Full-Size Settings, and opens its toolbar there', async () => {
    const { editor, card } = await dialog();
    // Configured, not redrawn, as above: the card keeps drawing its own toolbar.
    const configure = vi.spyOn(card, 'setConfig').mockImplementation(() => undefined);
    $(editor, '[data-focus="nav:full_size"]')!.click();
    await settle(editor, card);
    const last = () => configure.mock.calls[configure.mock.calls.length - 1]?.[0];
    // With what full size settles by itself said for the preview, which is no overlay.
    expect(last()).toEqual({
      ...composeFullSize(migrate(CONFIG)),
      month: { day_list: { narrow_scroll: 'on' } },
    });
    expect(text($(editor, '.scope-preview-text'))).toBe(
      'Preview shows the full-size view, as wide as this dialog. Full size adds Close.',
    );

    pickButton(editor)!.click();
    await settle(editor, card);
    const said = listen(editor);
    const switcher = card.shadowRoot!.querySelector(
      '.view-switcher-collapsed .view-switcher-pill',
    )!;
    fire(switcher, 'pointermove', { pointerType: 'mouse' });
    expect(card.shadowRoot!.querySelector('.ccp-pick-label')!.textContent).toBe(
      'Full-Size Settings › Toolbar · Click to Edit',
    );
    fire(switcher, 'click');
    await settle(editor, card);
    expect($(editor, '.page')?.getAttribute('data-page')).toBe('full_size');
    expect(
      $(editor, '.page-group[data-heading="heading_toolbar"] .jump [data-field]')?.getAttribute(
        'data-field',
      ),
    ).toBe('actions:overlay.toolbar.view_switcher_layouts');
    expect(said).toContain('Showing Full-Size Settings › Toolbar.');

    pickButton(editor)!.click();
    await settle(editor, card);
    // Without a width, the test's Grid has given way to List: as wide as a dialog, it stays Grid.
    vi.spyOn(card, 'effectiveView', 'get').mockReturnValue('grid');
    fire(card.shadowRoot!.querySelector('.event-title')!, 'click');
    await settle(editor, card);
    expect($(editor, '.page')?.getAttribute('data-page')).toBe('events');
    expect(text($(editor, '.page-sub'))).toBe('Grid');
    // Off the page, the preview is the card as written again.
    expect(last()).not.toHaveProperty('day_tap_action');
    expect(last()).toMatchObject({ toolbar: CONFIG.toolbar });
  });

  it('opens full size’s own line for a setting it has one for, not the card’s', async () => {
    const on = { month: { day_list: { narrow_scroll: 'on' } } };
    const pick = async (overlay: Record<string, unknown>) => {
      const config = { ...CONFIG, config_version: 8, view: 'month', ...on, overlay };
      const { editor, card } = await dialog({ card: config, editor: config });
      vi.spyOn(card, 'setConfig').mockImplementation(() => undefined);
      $(editor, '[data-focus="nav:full_size"]')!.click();
      await settle(editor, card);
      pickButton(editor)!.click();
      await settle(editor, card);
      const fold = document.createElement('button');
      fold.className = 'month-fold';
      card.shadowRoot!.append(fold);
      const said = listen(editor);
      fire(fold, 'click');
      await settle(editor, card);
      const focused = editor.shadowRoot!.activeElement;
      return { editor, said, focused: focused?.getAttribute('data-focus') ?? null };
    };

    const own = await pick({ view: 'month', ...on });
    expect($(own.editor, '.page')?.getAttribute('data-page')).toBe('full_size');
    expect(own.focused).toBe('full-size:remove:overlay.month.day_list.narrow_scroll');
    expect(own.said).toContain('Showing Full-Size Settings › Also Set for Full Size.');

    // Without one, full size takes the card's, which is then the one to change.
    const card = await pick({ view: 'month' });
    expect($(card.editor, '.page')?.getAttribute('data-page')).toBe('opening');
  });

  it('opens a legend chip’s profile on its page', async () => {
    const { editor, card } = await dialog();
    pickButton(editor)!.click();
    await settle(editor, card);
    const chip = card.shadowRoot!.querySelector('.legend-chip[data-calendar="profile:ben"]')!;
    fire(chip, 'pointermove', { pointerType: 'mouse' });
    expect(card.shadowRoot!.querySelector('.ccp-pick-label')!.textContent).toBe(
      'calendar.ben · Click to Edit',
    );
    fire(chip, 'click');
    await settle(editor, card);
    expect($(editor, '.profile-page')?.getAttribute('data-page')).toBe('profile:ben');
  });

  // A Whole Card page edits the shared scope, which is Layout Defaults' too, so a part that names
  // no layout of its own has to open under the layout the preview draws there, the one the card
  // opens in: where the same pick lands from that layout's own page. A part that names its layout,
  // as a time in the Wide Month's days does, opens in that layout from any page.
  it('opens a part picked from a Whole Card page under the layout the preview draws', async () => {
    const month = { ...CONFIG, view: 'month' };
    const pick = async (from: string, part: string, heading: string) => {
      const { editor, card } = await dialog({ card: month, editor: month });
      // The preview is configured, not redrawn: it keeps drawing Month on another layout's page,
      // where happy-dom trips over focus in a redraw.
      vi.spyOn(card, 'setConfig').mockImplementation(() => undefined);
      if (from === 'layout:grid') vi.spyOn(card, 'effectiveView', 'get').mockReturnValue('grid');
      $(editor, `[data-focus="${from}"]`)!.click();
      await settle(editor, card);
      const start = {
        page: $(editor, '.page')?.getAttribute('data-page') ?? null,
        sub: text($(editor, '.page-sub')),
      };
      pickButton(editor)!.click();
      await settle(editor, card);
      const said = listen(editor);
      fire(card.shadowRoot!.querySelector(part)!, 'click');
      await settle(editor, card);
      const landed = {
        page: $(editor, '.page')?.getAttribute('data-page'),
        sub: text($(editor, '.page-sub')),
        field: $(editor, `.page-group[data-heading="${heading}"] .jump [data-field]`)?.getAttribute(
          'data-field',
        ),
        said,
      };
      document.body.replaceChildren();
      vi.restoreAllMocks();
      return { start, landed };
    };
    // A date names no layout: from Month's own page, under Month, at Date's first setting.
    const date = (from: string) => pick(from, '.month-date', 'heading.date');
    const control = await date('layout:month');
    expect(control.start).toEqual({ page: null, sub: 'Layout' });
    expect(control.landed).toMatchObject({
      page: 'day_header',
      sub: 'Month',
      said: ['Showing Days › Date.'],
    });
    // From a layout the card does not open in, under that layout, so "the layout the preview
    // draws" is not simply the one the card opens in.
    expect((await date('layout:grid')).landed).toMatchObject({ page: 'day_header', sub: 'Grid' });
    for (const page of ['card_header', 'events_weather_language', 'taps_refresh']) {
      const from = await date(`nav:${page}`);
      expect(from.start, page).toEqual({ page, sub: 'Whole Card' });
      expect(from.landed, page).toEqual(control.landed);
    }
    // A time in the Wide Month's days is Month's own: at the size its days draw times at, under
    // Month, from Month's page and from another layout's alike.
    const time = (from: string) => pick(from, '.month-line-time', 'time');
    const own = {
      page: 'events',
      sub: 'Month',
      field: 'layout:month.cell_time_font_size',
      said: ['Showing Event Appearance › Time.'],
    };
    expect((await time('layout:month')).landed).toEqual(own);
    expect((await time('layout:grid')).landed).toEqual(own);
    expect((await time('nav:card_header')).landed).toEqual(own);
  });

  it('opens a part picked while Stored Settings changes a layout’s line under that layout', async () => {
    const card = {
      ...CONFIG,
      config_version: 5,
      list: { event_font_size: '11px' },
      column: { event_font_size: '20px' },
    };
    const { editor, card: preview } = await dialog({ card, editor: card });
    vi.spyOn(preview, 'setConfig').mockImplementation(() => undefined);
    vi.spyOn(preview, 'effectiveView', 'get').mockReturnValue('column');
    $(editor, '[data-focus="more:audit"]')!.click();
    await settle(editor, preview);
    $(
      editor,
      `[data-focus="${CSS.escape('more:audit:agenda.day_cards.event_font_size')}"]`,
    )!.click();
    await settle(editor, preview);
    $(
      editor,
      '[data-audit="agenda.day_cards.event_font_size"] .strip button[data-focus$=":change"]',
    )!.click();
    await settle(editor, preview);
    pickButton(editor)!.click();
    await settle(editor, preview);
    fire(preview.shadowRoot!.querySelector('.event-title')!, 'click');
    await settle(editor, preview);
    expect($(editor, '.page')?.getAttribute('data-page')).toBe('events');
    expect(text($(editor, '.page-title'))).toBe('Event Appearance · Day Cards');
  });

  it('opens a title in the mode the preview’s card draws, whichever it opens in', async () => {
    const grid = (mode: string) => ({
      ...CONFIG,
      view: 'time_grid',
      config_version: 8,
      profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
      entities: undefined,
      time_grid: { mode, day: { event_font_size: '18px' }, days: { event_font_size: '11px' } },
    });
    for (const [opens, drawn, title] of [
      ['days', 'day', 'Event Appearance · Day'],
      ['day', 'days', 'Event Appearance · Several Days'],
    ]) {
      const { editor, card } = await dialog({ card: grid(drawn), editor: grid(opens) });
      const noon = (hour: number) => ({
        dateTime: new Date().toISOString().slice(0, 11) + `${hour}:00:00Z`,
      });
      card.events = card.events.map((event) => ({ ...event, start: noon(12), end: noon(13) }));
      pickButton(editor)!.click();
      await settle(editor, card);
      // Without a width, the test's Grid has given way to List: as wide as a dialog, it stays Grid.
      vi.spyOn(card, 'effectiveView', 'get').mockReturnValue('grid');
      fire(card.shadowRoot!.querySelector('.event-title')!, 'click');
      await settle(editor, card);
      expect(text($(editor, '.page-title'))).toBe(title);
      document.body.replaceChildren();
      vi.restoreAllMocks();
    }
  });

  it('opens a Column List’s title in Column List, where its size is List’s or its own', async () => {
    const own = (agenda: Record<string, unknown>) => ({
      ...CONFIG,
      view: 'agenda',
      config_version: 8,
      profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
      entities: undefined,
      agenda: { mode: 'column_list', event_font_size: '15px', ...agenda },
    });
    const size = { event_font_size: '18px' };
    for (const [agenda, title] of [
      [{ list: size }, 'Event Appearance · Column List'],
      [{ column_list: size }, 'Event Appearance · Column List'],
      [{ day_cards: size }, 'Event Appearance'],
    ] as const) {
      const { editor, card } = await dialog({ card: own(agenda), editor: own(agenda) });
      pickButton(editor)!.click();
      await settle(editor, card);
      // Without a width, the test's card has given way to List.
      const { config } = card as unknown as { config: { list: object } };
      const drawn = { ...config, list: { ...config.list, mode: 'column_list' } };
      Object.defineProperty(card, 'config', { get: () => drawn, configurable: true });
      fire(card.shadowRoot!.querySelector('.event-title')!, 'click');
      await settle(editor, card);
      expect(text($(editor, '.page-title'))).toBe(title);
      document.body.replaceChildren();
      vi.restoreAllMocks();
    }
  });

  it('switches to Grid for a part only Grid’s scope holds, and says so', async () => {
    const { editor, card } = await dialog({ card: { ...CONFIG, view: 'grid' } });
    pickButton(editor)!.click();
    await settle(editor, card);
    const said = listen(editor);
    fire(card.shadowRoot!.querySelector('.grid-axis-label')!, 'click');
    await settle(editor, card);
    expect($(editor, '.page[data-page="size_spacing"]')).not.toBeNull();
    expect(said).toEqual(['Showing Size & Spacing › Hour Labels.']);
  });

  it('outlines on the first tap of a touch screen and opens on a second on the same part', async () => {
    const { editor, card } = await dialog();
    pickButton(editor)!.click();
    await settle(editor, card);
    const location = card.shadowRoot!.querySelector('.location span')!;
    fire(location, 'pointerdown', { pointerType: 'touch' });
    fire(location, 'click');
    await settle(editor, card);
    expect($(editor, '.page[data-page="events"]')).toBeNull();
    expect(card.shadowRoot!.querySelector('.ccp-pick-label')!.textContent).toBe(
      'Event Appearance › Location · Tap to Edit',
    );
    fire(location, 'pointerdown', { pointerType: 'touch' });
    fire(location, 'click');
    await settle(editor, card);
    expect($(editor, '.page[data-page="events"]')).not.toBeNull();
  });

  it('follows the card when Home Assistant replaces it, and ends as the editor moves', async () => {
    const { editor, card, wrap } = await dialog();
    pickButton(editor)!.click();
    await settle(editor, card);
    const next = await makeCard({ ...CONFIG, title: 'Family' });
    card.replaceWith(next);
    await settle(editor, next);
    expect(next.shadowRoot!.querySelector('.ccp-pick-layer')).not.toBeNull();
    expect(wrap.contains(card)).toBe(false);

    $(editor, '[data-focus="nav:taps_refresh"]')!.click();
    await settle(editor, next);
    expect($(editor, '.page[data-page="taps_refresh"]')).not.toBeNull();
    expect($(editor, '[data-pick-banner]')).toBeNull();
    expect(next.shadowRoot!.querySelector('.ccp-pick-layer')).toBeNull();
  });

  it('looks again for a preview drawn late, and stops looking as the dialog closes', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const open = async () => {
        const host = document.createElement('div');
        const root = host.attachShadow({ mode: 'open' });
        const editor = document.createElement(EDITOR_TAG) as Editor;
        editor.hass = fakeHass() as Types.Hass;
        editor.setConfig(CONFIG as unknown as Types.Config);
        root.append(editor);
        document.body.append(host);
        await editor.updateComplete;
        return { host, root, editor };
      };
      const late = await open();
      expect(pickButton(late.editor)).toBeNull();
      const card = await makeCard(CONFIG);
      late.root.append(card);
      await card.updateComplete;
      await vi.advanceTimersByTimeAsync(500);
      await late.editor.updateComplete;
      expect(pickButton(late.editor)).not.toBeNull();
      late.host.remove();
      await vi.advanceTimersByTimeAsync(5000);

      // Closing the dialog cancels the look that was waiting, and a closed editor waits for none,
      // so none outlives it: one that did would hold the editor, and in a test outlive the DOM.
      const closed = await open();
      const waiting = vi.getTimerCount();
      closed.host.remove();
      expect(vi.getTimerCount()).toBe(waiting - 1);
      closed.editor.requestUpdate();
      await closed.editor.updateComplete;
      expect(vi.getTimerCount()).toBe(waiting - 1);
    } finally {
      vi.useRealTimers();
    }
  });
});

// The preview follows the layout being edited through the card Home Assistant's dialog previews, found as
// Pick From Preview finds it, and configured through its own `setConfig` (`views/scope-preview.ts`).
describe('the preview in Home Assistant’s dialog', () => {
  it('draws the layout being edited, the card as it opens elsewhere, and no switcher the card never offers', async () => {
    const month = {
      ...CONFIG,
      view: 'month',
      toolbar: {
        show: true,
        view_switcher: true,
        view_switcher_layouts: ['list', 'grid', 'month'],
      },
    };
    const { editor, card } = await dialog({ card: month, editor: month });
    // What the preview's card is configured with, recorded rather than drawn: the card's own
    // rendering is the card's tests' business, and happy-dom trips over focus in a redraw here.
    const given: Array<Record<string, unknown>> = [];
    vi.spyOn(card, 'setConfig').mockImplementation((config) => {
      given.push(pagesOf(config as Record<string, unknown>)!);
    });
    const last = () => given[given.length - 1];
    const shown = () => last()?.view ?? 'month';
    const press = async (key: string) => {
      editor.shadowRoot!.querySelector<HTMLElement>(`[data-focus="${key}"]`)!.click();
      await settle(editor, card);
    };
    expect(given).toEqual([]);

    // A layout's page draws that layout: the configuration as written, `view` alone laid over it,
    // since the switcher offers Grid.
    await press('layout:grid');
    expect(last()).toEqual(pagesOf(migrate({ ...month, view: 'grid' })));
    // Its topics too.
    await press('nav:size_spacing');
    expect(shown()).toBe('grid');
    // Back on the overview, the card as it opens, handed back as written.
    await press('back-top');
    await press('back-top');
    expect(last()).toEqual(month);
    // Layout Defaults is no layout of its own: the card as it opens.
    await press('layout:shared');
    expect(last()).toEqual(month);
    await press('back-top');
    // Day Cards, which the switcher does not offer, is drawn without the switcher.
    await press('layout:agenda');
    await press('nav:events');
    await press('mode:day_cards');
    const columns = pagesOf(migrate({ ...month, view: 'column' }))!;
    expect(last()).toMatchObject({
      ...columns,
      toolbar: { ...(columns.toolbar as object), view_switcher: false },
    });
  });
});
