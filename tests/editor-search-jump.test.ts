/**
 * The jump list (backlog item 307, its first stage).
 *
 * Typing a query replaces the overview below the search field with rows: each names the setting,
 * with the query marked, says where it is, what it holds and what its YAML path is. Choosing one
 * opens the field where it is drawn, highlighted, focused on its wrapper and announced, with Return
 * to Results above it; Return, Back and Escape bring the results back with the query, the scroll
 * position and the row that was chosen.
 *
 * What the query matches is pinned by the search tests that predate the jump list, which now read
 * their fields off these rows (`editor-panel-search`, `editor-search-aliases` and the rest); this
 * file pins the rows and the jump.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  type MountedEditor,
  changeField,
  chooseResult,
  editLayout,
  entry,
  fakeHass,
  goOverview,
  goPage,
  lastPages as lastConfig,
  mountEditor,
  openResultGroup,
  resultRows,
  searchFor,
  valueOf,
} from './helpers/editor-host';
import * as Config from '../src/config/config';

const STATES = {
  'calendar.anna': {
    entity_id: 'calendar.anna',
    state: 'off',
    attributes: { friendly_name: 'Anna' },
  },
  'calendar.ben': { entity_id: 'calendar.ben', state: 'off', attributes: { friendly_name: 'Ben' } },
};

const CARD = {
  config_version: Config.CURRENT_CONFIG_VERSION,
  entities: ['calendar.anna', { entity: 'calendar.ben', blocklist: 'Dentist' }],
  toolbar: { show: true, buttons: [{ name: 'Lights', icon: 'mdi:lightbulb' }] },
};

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

async function mount(yaml = false): Promise<MountedEditor> {
  return mountEditor(CARD, { hass: fakeHass({ states: STATES }), yaml });
}

function $(editor: MountedEditor, selector: string): HTMLElement | null {
  return editor.shadowRoot!.querySelector<HTMLElement>(selector);
}

function text(element: Element | null): string {
  return element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}

/** The row a field's result is drawn as, by its id and, for an entry or a button, its place. */
function row(editor: MountedEditor, id: string, owner?: number) {
  const found = resultRows(editor).find(
    (each) =>
      each.id === id &&
      (owner === undefined ||
        each.ownerKey === (editor as unknown as { _entryKeys: number[] })._entryKeys[owner]),
  );
  if (!found) throw new Error(`No result row for ${id}`);
  return found;
}

/** The live region's words. */
function spoken(editor: MountedEditor): string {
  return text($(editor, '.live-region'));
}

describe('the results', () => {
  it('replace the overview below the search field, counted and announced', async () => {
    const editor = await mount();
    await searchFor(editor, 'time');
    await editor.updateComplete;

    const rows = resultRows(editor);
    expect(rows.length).toBeGreaterThan(10);
    expect($(editor, '[data-focus^="nav:"]')).toBeNull();
    expect($(editor, 'ha-form.filter-form')).not.toBeNull();
    const status = `Results for “time”: ${rows.length}`;
    // No line names a scope: a row names its layout where layouts differ.
    expect(text($(editor, '.result-status'))).toBe(status);
    expect(spoken(editor)).toBe(status);
  });

  it('name no layout in Shared, whose values are every layout’s', async () => {
    const editor = await mount();
    await editLayout(editor, 'shared');
    await searchFor(editor, 'time');
    expect(text($(editor, '.result-status'))).toBe(
      `Results for “time”: ${resultRows(editor).length}`,
    );
  });

  it('clear with the field’s ✕, shown only while it holds a query, back to where Escape goes', async () => {
    const editor = await mount();
    const clear = () => $(editor, '.search-row [data-focus="search-clear"]') as HTMLButtonElement;
    expect(clear()).toBeNull();
    await goPage(editor, 'events');
    await (async () => {
      $(editor, '[data-focus="search-open"]')!.click();
      await editor.updateComplete;
    })();
    await searchFor(editor, 'time');
    expect(clear()?.getAttribute('aria-label')).toBe('Clear Search');
    // Its own control beside Home Assistant's box, not inside it.
    expect(clear()?.closest('ha-form')).toBeNull();
    clear()!.click();
    await editor.updateComplete;
    expect(valueOf(editor, 'filter:search')).toBe('');
    expect(resultRows(editor)).toEqual([]);
    expect(clear()).toBeNull();
    // As Escape in the field leaves it: the overview, with Back to the page the search came from.
    expect($(editor, '[data-focus="search-back"]')).not.toBeNull();
  });

  it('name a value’s layout only where layouts differ, the scope its page opens in', async () => {
    const editor = await mountEditor(
      { ...CARD, column: { event_font_size: '13px' } },
      { hass: fakeHass({ states: STATES }) },
    );
    await searchFor(editor, 'event font size');
    expect(row(editor, 'events:event_font_size').meta).toMatch(/^Agenda: /);
    // The same everywhere: no layout.
    await searchFor(editor, 'days to show');
    expect(row(editor, 'content:days_to_show').meta).toBe('3');
    // Begun from any page of Agenda's, a search names what a mode has of its own beside what all of
    // Agenda has, and that result opens there.
    await changeField(editor, 'filter:search', '');
    await goPage(editor, 'events');
    await editLayout(editor, 'column');
    await searchFor(editor, 'event font size');
    const found = resultRows(editor).filter((each) => each.id === 'events:event_font_size');
    expect(found.map((each) => each.meta)).toEqual([
      expect.stringMatching(/^Agenda: 14px/),
      expect.stringMatching(/^Day Cards: 13px/),
    ]);
    await chooseResult(editor, found[1].key);
    expect(text($(editor, '.page-title'))).toBe('Event Appearance · Day Cards');
  });

  it('give every row a breadcrumb, a value and, with Show YAML Option Names on, a YAML path', async () => {
    const editor = await mount(true);
    let checked = 0;
    for (const query of ['time', 'color', 'lights', 'exclude', 'ben']) {
      await searchFor(editor, query);
      // A page's row, a row folding one field of several calendars, Split This Calendar and the
      // calendar list are not one setting.
      for (const each of resultRows(editor)) {
        if (/^(page|overview):|^calendar:split$/.test(each.id) || each.expanded !== undefined) {
          continue;
        }
        checked++;
        expect(each.crumbs, `${query}: ${each.key}`).not.toBe('');
        expect(each.meta, `${query}: ${each.key}`).toMatch(/(^|. · )YAML: [\w.[\]]+$/);
        expect(each.meta.startsWith('Not Set') && each.id === 'calendars:calendars').toBe(false);
      }
    }
    // The denominator: card, calendar and button rows were all read.
    expect(checked).toBeGreaterThan(60);
  });

  it.each([
    [
      'day_spacing',
      'layout:day_spacing',
      'Size & Spacing › Between Days',
      'Agenda: 10px · YAML: agenda.day_spacing',
    ],
    [
      'show_location',
      'events:show_location',
      'Event Appearance › Visible Event Parts',
      'Agenda: On · YAML: agenda.show_location',
    ],
    // At home on a Whole Card page, where no setting says Whole Card.
    [
      '12h',
      'content:time_format',
      'Events, Weather & Language › Format & Language',
      'Follow Home Assistant · YAML: time_24h',
    ],
    ['days', 'content:days_to_show', 'Which Events › Date Range', '3 · YAML: agenda.days_to_show'],
    [
      'lights',
      'button:name',
      'Card & Header › Your Own Buttons › Lights',
      'Lights · YAML: toolbar.buttons[0].name',
    ],
    [
      'lights',
      'button:icon',
      'Card & Header › Your Own Buttons › Lights',
      'mdi:lightbulb · YAML: toolbar.buttons[0].icon',
    ],
  ])('for "%s" show %s where it is, with its value', async (query, id, crumbs, meta) => {
    const editor = await mount(true);
    await searchFor(editor, query);
    expect(row(editor, id)).toMatchObject({ crumbs, meta });
  });

  it('name what a field holds, and the key a calendar’s label is stored under', async () => {
    const editor = await mountEditor(
      {
        ...CARD,
        entities: [
          { entity: 'calendar.anna', label: 'Kids' },
          { entity: 'calendar.ben', visibility: [{ condition: 'user', users: ['u1'] }] },
        ],
      },
      { hass: fakeHass({ states: STATES }), yaml: true },
    );
    await searchFor(editor, 'kids');
    await openResultGroup(editor, 'calendar:label');
    expect(row(editor, 'calendar:label', 0).meta).toBe(
      'Kids · Set · YAML: profiles[0].calendars[0].label',
    );
    expect(row(editor, 'calendar:label_type', 0).meta).toBe(
      'Text or Emoji · Set · YAML: profiles[0].calendars[0].label_type',
    );
    // Who Sees It is a profile's (backlog item 821): each profile's own row, with its own key.
    await searchFor(editor, 'who sees');
    expect(row(editor, 'profile-visibility:ben').meta).toBe('Set · YAML: profiles[1].visibility');
    expect(row(editor, 'profile-visibility:anna').meta).toBe(
      'Not Set · YAML: profiles[0].visibility',
    );
  });

  it('give each calendar its own rows, under its name, with its own value', async () => {
    const editor = await mount(true);
    await searchFor(editor, 'exclude');
    // One field of two calendars is one result until it is opened.
    expect(
      resultRows(editor).map(({ crumbs, meta, expanded }) => [crumbs, meta, expanded]),
    ).toEqual([['Profiles › Which Events', 'Set on Calendars: 1', false]]);
    await openResultGroup(editor, 'calendar:blocklist');
    // Each calendar's trail opens with its profile, here one per calendar named after it, which
    // the trail does not say twice.
    expect(resultRows(editor).map(({ crumbs, meta }) => [crumbs, meta])).toEqual([
      ['Profiles › Which Events', 'Set on Calendars: 1'],
      ['Profiles › Anna › Which Events', 'Not Set · YAML: profiles[0].calendars[0].blocklist'],
      ['Profiles › Ben › Which Events', 'Dentist · Set · YAML: profiles[1].calendars[0].blocklist'],
    ]);
  });

  it('mark the query in a label', async () => {
    const editor = await mount();
    await searchFor(editor, 'TIME');
    expect(row(editor, 'events:show_time')).toMatchObject({
      label: 'Show Time',
      marked: ['Time'],
    });
  });
});

/**
 * Chooses a result as a user does, from the results for a query.
 *
 * @param editor - Editor
 * @param query - The query
 * @param id - The field
 * @param owner - The entry's place, for a calendar's field
 * @returns The row's key
 */
async function jump(
  editor: MountedEditor,
  query: string,
  id: string,
  owner?: number,
): Promise<string> {
  await searchFor(editor, query);
  if (owner !== undefined) await openResultGroup(editor, id);
  const { key } = row(editor, id, owner);
  $(editor, `[data-focus="${key}"]`)!.focus();
  await chooseResult(editor, key);
  await editor.updateComplete;
  return key;
}

describe('choosing a result', () => {
  it('reads a YAML path qualified by a layout block as that layout’s, and opens it there', async () => {
    const editor = await mountEditor(
      { ...CARD, list: { day_spacing: '10px' }, column: { day_spacing: '20px' } },
      { hass: fakeHass({ states: STATES }) },
    );
    await searchFor(editor, 'column.day_spacing');
    expect(row(editor, 'layout:day_spacing').meta).toMatch(/^Day Cards: 20px/);
    await chooseResult(editor, 'result:layout:day_spacing');
    expect(text($(editor, '.page-title'))).toBe('Size & Spacing · Day Cards');
    await changeField(editor, 'layout:day_spacing', '30px');
    expect(lastConfig(editor)).toMatchObject({
      list: { day_spacing: '10px' },
      column: { day_spacing: '30px' },
    });
  });

  it('opens its page at the field: focused on its wrapper, highlighted, announced', async () => {
    const editor = await mount();
    await jump(editor, 'time', 'events:time_font_size');

    const field = $(editor, '[data-field="events:time_font_size"]');
    expect($(editor, '.page')?.dataset.page).toBe('events');
    expect(editor.shadowRoot!.activeElement).toBe(field);
    expect(field?.closest('.jump')?.classList.contains('jumped')).toBe(true);
    // Return to Results sits directly above the field, and only there.
    expect(field?.previousElementSibling?.getAttribute('data-focus')).toBe('return');
    expect(editor.shadowRoot!.querySelectorAll('[data-focus="return"]')).toHaveLength(1);
    // It was folded to its head, which the jump opens.
    expect(spoken(editor)).toBe('Showing Time Font Size.');
  });

  it('lets the highlight go after 2 s and keeps Return to Results', async () => {
    const editor = await mount();
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    await jump(editor, 'time', 'events:time_font_size');
    vi.advanceTimersByTime(1900);
    await editor.updateComplete;
    expect($(editor, '.jump.jumped')).not.toBeNull();

    vi.advanceTimersByTime(200);
    await editor.updateComplete;
    expect($(editor, '.jumped')).toBeNull();
    expect($(editor, '.jump [data-focus="return"]')).not.toBeNull();
  });

  it('opens a calendar’s field on the entry’s own page', async () => {
    const editor = await mount();
    await jump(editor, 'exclude', 'calendar:blocklist', 1);

    const keys = (editor as unknown as { _entryKeys: number[] })._entryKeys;
    const page = $(editor, '.entry-page')!;
    const wrapper = page.querySelector<HTMLElement>('.jump [data-field="calendar:blocklist"]');
    expect(page.dataset.page).toBe(`entry:${keys[1]}`);
    expect(wrapper?.getAttribute('aria-label')).toBe('Hide Events Containing, Set');
    expect(editor.shadowRoot!.activeElement).toBe(wrapper);
    // The field once, where the page draws it, with the page's other fields around it.
    expect(page.querySelectorAll('[data-field="calendar:blocklist"]')).toHaveLength(1);
    expect(page.querySelectorAll('.jump')).toHaveLength(1);
    expect(page.querySelectorAll('ha-form.entity-form').length).toBeGreaterThan(1);
    expect(spoken(editor)).toBe('Showing Hide Events Containing.');
  });

  it('opens a toolbar button’s field in its row, on Card & Header', async () => {
    const editor = await mount();
    await jump(editor, 'lights', 'button:entity');

    const row = $(editor, '.button-row')!;
    const wrapper = row.querySelector('.jump [role="group"]');
    expect($(editor, '.page')?.dataset.page).toBe('card_header');
    expect(row.querySelector('[aria-expanded]')?.getAttribute('aria-expanded')).toBe('true');
    expect(editor.shadowRoot!.activeElement).toBe(wrapper);
    expect(
      JSON.stringify((wrapper!.querySelector('ha-form') as unknown as { schema: unknown }).schema),
    ).toMatch(/^\[\{"name":"entity"/);
  });

  it('opens Days To Show on Which Events, under Date Range', async () => {
    const editor = await mount();
    await jump(editor, 'days', 'content:days_to_show');

    expect($(editor, '.page')?.dataset.page).toBe('which_events');
    expect(editor.shadowRoot!.activeElement).toBe($(editor, '[data-field="content:days_to_show"]'));
    expect($(editor, '.jump [data-focus="return"]')).not.toBeNull();
  });
});

describe('Return to Results', () => {
  /** The editor's scroll position: the document's, in the test environment. */
  const scroller = (): Element => document.scrollingElement!;

  it.each([
    ['Return to Results', 'events:time_font_size', undefined],
    ['Return to Results', 'calendar:blocklist', 1],
    ['Return to Results', 'content:days_to_show', undefined],
  ] as const)(
    '(%s, from %s) restores the query, the scroll position and the row chosen',
    async (_how, id, owner) => {
      const editor = await mount();
      const query =
        id === 'calendar:blocklist' ? 'exclude' : id === 'content:days_to_show' ? 'days' : 'time';
      await searchFor(editor, query);
      scroller().scrollTop = 240;
      const key = await jump(editor, query, id, owner);
      scroller().scrollTop = 0;

      $(editor, '[data-focus="return"]')!.click();
      await editor.updateComplete;
      await editor.updateComplete;

      expect(valueOf(editor, 'filter:search')).toBe(query);
      expect(resultRows(editor).some((each) => each.key === key)).toBe(true);
      expect(editor.shadowRoot!.activeElement).toBe($(editor, `[data-focus="${key}"]`));
      expect(scroller().scrollTop).toBe(240);
      expect($(editor, '[data-focus="return"]')).toBeNull();
    },
  );

  it.each(['Back', 'Escape'] as const)(
    '(%s, from a layout’s topic) goes up to the layout, which returns to the results',
    async (how) => {
      const editor = await mount();
      await searchFor(editor, 'time');
      scroller().scrollTop = 240;
      const key = await jump(editor, 'time', 'events:time_font_size', undefined);
      const up = async (): Promise<void> => {
        if (how === 'Escape') {
          editor.shadowRoot!.activeElement!.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }),
          );
        } else {
          $(editor, '[data-focus="back-top"]')!.click();
        }
        await editor.updateComplete;
        await editor.updateComplete;
      };

      await up();
      expect($(editor, '.layout-page')?.getAttribute('data-layout')).toBe('agenda');
      expect(editor.shadowRoot!.activeElement).toBe($(editor, '[data-focus="nav:events"]'));
      expect($(editor, '[data-focus="return"]')?.textContent?.trim()).toBe('Return to Results');

      scroller().scrollTop = 0;
      await up();
      expect(valueOf(editor, 'filter:search')).toBe('time');
      expect(resultRows(editor).some((each) => each.key === key)).toBe(true);
      expect(editor.shadowRoot!.activeElement).toBe($(editor, `[data-focus="${key}"]`));
      expect(scroller().scrollTop).toBe(240);
    },
  );

  it.each(['Back', 'Escape'] as const)(
    '(%s, from a calendar’s page) goes up to its profile, which returns to the results',
    async (how) => {
      // A calendar's page belongs to its profile's (backlog item 821), as a topic to its layout.
      const editor = await mount();
      await searchFor(editor, 'exclude');
      scroller().scrollTop = 240;
      const key = await jump(editor, 'exclude', 'calendar:blocklist', 1);
      const up = async (): Promise<void> => {
        if (how === 'Escape') {
          editor.shadowRoot!.activeElement!.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }),
          );
        } else {
          $(editor, '[data-focus="back-top"]')!.click();
        }
        await editor.updateComplete;
        await editor.updateComplete;
      };

      await up();
      expect($(editor, '.page')?.dataset.page).toBe('profile:ben');
      expect($(editor, '[data-focus="return"]')?.textContent?.trim()).toBe('Return to Results');

      scroller().scrollTop = 0;
      await up();
      expect(valueOf(editor, 'filter:search')).toBe('exclude');
      expect(resultRows(editor).some((each) => each.key === key)).toBe(true);
      expect(editor.shadowRoot!.activeElement).toBe($(editor, `[data-focus="${key}"]`));
      expect(scroller().scrollTop).toBe(240);
    },
  );

  it('moves to the top when another field takes away the one it was above', async () => {
    const editor = await mountEditor(
      { ...CARD, entities: [{ entity: 'calendar.anna', label: 'Kids' }] },
      { hass: fakeHass({ states: STATES }) },
    );
    await jump(editor, 'kids', 'calendar:label', 0);
    expect($(editor, '.jump')).not.toBeNull();
    // A label type of None leaves the calendar no Label.
    await changeField(editor, 'calendar:label_type', 'none', entry(0));
    expect($(editor, '.jump')).toBeNull();
    expect($(editor, '.entry-page > [data-focus="return"]')).not.toBeNull();
  });

  it('goes, with the field it showed, once the query is typed again', async () => {
    const editor = await mount();
    await jump(editor, 'exclude', 'calendar:blocklist', 0);
    await searchFor(editor, 'excl');
    expect($(editor, '[data-focus="return"]')).toBeNull();
    // Typed again, the calendars' rows fold back into one.
    expect(resultRows(editor).map(({ id, expanded }) => [id, expanded])).toEqual([
      ['calendar:blocklist', false],
    ]);
  });
});

describe('Search Settings in a page header', () => {
  /** Waits out the frames the editor looks for the search box in. */
  async function frames(editor: MountedEditor, count = 3): Promise<void> {
    for (let at = 0; at < count; at++) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      await editor.updateComplete;
    }
  }

  /** Presses a page header's 🔍, Home Assistant drawing the search box a frame later. */
  async function searchFromHeader(editor: MountedEditor): Promise<HTMLInputElement> {
    $(editor, '.page-head [data-focus="search-open"]')!.click();
    await editor.updateComplete;
    // Home Assistant draws its box inside the form late; the editor waits for it.
    const box = document.createElement('input');
    $(editor, 'ha-form.filter-form')!.appendChild(box);
    await frames(editor);
    return box;
  }

  it('comes first among the header’s actions, on a section page, a calendar’s and the audit', async () => {
    const editor = await mount();
    const actions = (): string[] =>
      [...editor.shadowRoot!.querySelectorAll<HTMLElement>('.page-head button')]
        .map((button) => button.dataset.focus ?? '')
        .filter((key) => key !== 'back-top');
    for (const open of [
      '[data-focus="nav:card_header"]',
      '[data-focus^="profile-row:"]',
      '[data-focus="more:audit"]',
    ]) {
      $(editor, '[data-focus="search-back"]')?.click();
      if ($(editor, '.page-head')) $(editor, '[data-focus="back-top"]')!.click();
      await editor.updateComplete;
      $(editor, open)!.click();
      await editor.updateComplete;
      expect(actions()[0], open).toBe('search-open');
      expect(actions().slice(1, 3), open).toEqual(['undo', 'redo']);
      const button = $(editor, '.page-head [data-focus="search-open"]')!;
      expect(button.getAttribute('aria-label')).toBe('Search Settings');
    }
  });

  it('leaves Return to Results its query after a search begun from the result’s page', async () => {
    const editor = await mount();
    await jump(editor, 'time', 'events:time_font_size');
    $(editor, '.page-head [data-focus="search-open"]')!.click();
    await frames(editor);
    $(editor, '[data-focus="search-back"]')!.click();
    await frames(editor);
    $(editor, '[data-focus="return"]')!.click();
    await frames(editor);
    expect(valueOf(editor, 'filter:search')).toBe('time');
    expect(resultRows(editor).length).toBeGreaterThan(0);
  });

  it('opens the overview with focus in the search field; Back returns to the page and to it', async () => {
    const editor = await mount();
    $(editor, '[data-focus="nav:card_header"]')!.click();
    await editor.updateComplete;
    const box = await searchFromHeader(editor);

    expect($(editor, '.overview')).not.toBeNull();
    expect(editor.shadowRoot!.activeElement).toBe(box);
    const back = $(editor, '[data-focus="search-back"]')!;
    expect(text(back)).toBe('Back to Card & Header');

    // A query and its results keep the way back; choosing a result and returning keeps it too.
    await searchFor(editor, 'show time');
    await chooseResult(editor, 'result:events:show_time');
    $(editor, '[data-focus="return"]')!.click();
    await editor.updateComplete;
    expect(resultRows(editor).length).toBeGreaterThan(0);
    await searchFor(editor, '');
    $(editor, '[data-focus="search-back"]')!.click();
    await editor.updateComplete;
    await editor.updateComplete;
    expect($(editor, '.page')!.dataset.page).toBe('card_header');
    expect(editor.shadowRoot!.activeElement?.getAttribute('data-focus')).toBe('search-open');
  });

  it('returns by Escape in an empty field; with a query, Escape clears it first', async () => {
    const editor = await mount();
    $(editor, '[data-focus^="profile-row:"]')!.click();
    await editor.updateComplete;
    const box = await searchFromHeader(editor);
    await searchFor(editor, 'color');
    const escape = async (): Promise<void> => {
      box.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }),
      );
      await editor.updateComplete;
      await editor.updateComplete;
    };
    await escape();
    expect($(editor, '.overview')).not.toBeNull();
    expect(resultRows(editor)).toEqual([]);
    await escape();
    expect($(editor, '.profile-page')).not.toBeNull();
    expect(editor.shadowRoot!.activeElement?.getAttribute('data-focus')).toBe('search-open');
    // Back home by the page's own Back, the overview has no way back to it any more.
    $(editor, '[data-focus="back-top"]')!.click();
    await editor.updateComplete;
    expect($(editor, '[data-focus="search-back"]')).toBeNull();
  });

  it('opens a calendar’s result from a layout page’s search on the calendar’s own page', async () => {
    // Grid draws no split multi-day events; List, which a Grid card falls back to, does.
    const editor = await mountEditor(
      { config_version: Config.CURRENT_CONFIG_VERSION, view: 'grid', entities: ['calendar.anna'] },
      { hass: fakeHass({ states: STATES }) },
    );
    const [key] = (editor as unknown as { _entryKeys: number[] })._entryKeys;
    for (const row of ['layout:agenda', 'nav:which_events']) {
      $(editor, `[data-focus="${row}"]`)!.click();
      await editor.updateComplete;
    }
    expect($(editor, '.page-sub')?.textContent).toContain('Agenda');
    await searchFromHeader(editor);
    await searchFor(editor, 'split multi');
    const hit = resultRows(editor).find(
      (each) => each.ownerKey === key && each.id.endsWith(':split_multiday_events'),
    );
    expect(hit, 'the calendar’s split option is a result').toBeDefined();
    // Not another layout's: tagged with the one of the card's layouts that applies it, as the
    // calendar's page marks it.
    expect(hit!.tag).toBe('Only in List');
    await chooseResult(editor, hit!.key);
    await editor.updateComplete;
    expect($(editor, '.entry-page')).not.toBeNull();
    // The calendar's own page, with no layout added: the card's layouts already apply it.
    const route = (editor as unknown as { _nav: { route: Record<string, unknown> } })._nav.route;
    expect(route).toEqual({ kind: 'entry', key });
    expect($(editor, `[data-field="${hit!.id}"]`)).not.toBeNull();
  });

  it('builds a calendar’s page for the card’s layouts, whatever page the search began on', async () => {
    // A List card: Grid's page exists, but the card never shows Grid.
    const editor = await mountEditor(
      {
        config_version: Config.CURRENT_CONFIG_VERSION,
        view: 'list',
        entities: [{ entity: 'calendar.anna', show_location: false }],
      },
      { hass: fakeHass({ states: STATES }) },
    );
    const [key] = (editor as unknown as { _entryKeys: number[] })._entryKeys;
    for (const row of ['layout:grid', 'nav:events']) {
      $(editor, `[data-focus="${row}"]`)!.click();
      await editor.updateComplete;
    }
    await searchFromHeader(editor);
    await searchFor(editor, 'event locations');
    const hit = resultRows(editor).find(
      (each) => each.ownerKey === key && each.id === 'calendar:show_location',
    )!;
    expect(hit.tag).toBeUndefined();
    await chooseResult(editor, hit.key);
    await editor.updateComplete;
    // List's page alone: Grid's In the Time Grid is not drawn, and Reset names List's value.
    const route = (editor as unknown as { _nav: { route: Record<string, unknown> } })._nav.route;
    expect(route).toEqual({ kind: 'entry', key });
    expect($(editor, '[data-setting="calendar:multiday_banners"]')).toBeNull();
    expect(
      $(editor, '[data-focus="reset:calendar:show_location"] .line-text')?.textContent?.trim(),
    ).toBe('Reset (Always show)');
  });

  it('opens an option only Month applies on a card that never shows it, by what it is for', async () => {
    const editor = await mountEditor(
      { config_version: Config.CURRENT_CONFIG_VERSION, view: 'grid', entities: ['calendar.anna'] },
      { hass: fakeHass({ states: STATES }) },
    );
    $(editor, '[data-focus="layout:grid"]')!.click();
    await editor.updateComplete;
    await searchFromHeader(editor);
    await searchFor(editor, 'school holidays');
    const hit = resultRows(editor).find((each) => each.id === 'calendar:day_tint');
    expect(hit?.tag).toBe('Only in Month');
    await chooseResult(editor, hit!.key);
    await editor.updateComplete;
    expect($(editor, '.entry-page')).not.toBeNull();
    expect($(editor, '[data-field="calendar:day_tint"]')).not.toBeNull();
  });

  it('opens what a calendar’s option waits on in the calendar page’s layout, not the search’s', async () => {
    // A List card that hides locations; Grid, which it never shows, shows them.
    const editor = await mountEditor(
      {
        config_version: Config.CURRENT_CONFIG_VERSION,
        view: 'list',
        show_location: false,
        time_grid: { show_location: true },
        entities: ['calendar.anna'],
      },
      { hass: fakeHass({ states: STATES }) },
    );
    const [key] = (editor as unknown as { _entryKeys: number[] })._entryKeys;
    for (const row of ['layout:grid', 'nav:events']) {
      $(editor, `[data-focus="${row}"]`)!.click();
      await editor.updateComplete;
    }
    await searchFromHeader(editor);
    await searchFor(editor, 'location icon');
    const hit = resultRows(editor).find(
      (each) => each.ownerKey === key && each.id === 'calendar:location_icon',
    )!;
    await chooseResult(editor, hit.key);
    await editor.updateComplete;
    // Agenda's Event Appearance, where turning locations on lets Anna's icon apply.
    expect(text($(editor, '.page-title'))).toBe('Event Appearance');
    expect(text($(editor, '.page-sub'))).toBe('Agenda');
  });

  it('says what a calendar’s option waits on as its page reads it, from any layout’s search', async () => {
    // A List card that hides locations, whose Columns block shows them.
    const editor = await mountEditor(
      {
        config_version: Config.CURRENT_CONFIG_VERSION,
        view: 'list',
        show_location: false,
        column: { show_location: true },
        entities: ['calendar.anna'],
      },
      { hass: fakeHass({ states: STATES }) },
    );
    const needs = async (): Promise<string | undefined> => {
      await searchFor(editor, 'location icon');
      const entries = (
        editor as unknown as {
          _searchIndex(ctx: unknown, present: unknown): ReadonlyArray<Record<string, unknown>>;
          _ctx: unknown;
          _drawing: { present: unknown };
        }
      )._searchIndex(
        (editor as unknown as { _ctx: unknown })._ctx,
        (editor as unknown as { _drawing: { present: unknown } })._drawing.present,
      );
      const anna = entries.find(
        (each) => (each.target as { id?: string }).id === 'calendar:location_icon',
      );
      return anna?.needs as string | undefined;
    };
    for (const row of ['layout:agenda', 'nav:events']) {
      $(editor, `[data-focus="${row}"]`)!.click();
      await editor.updateComplete;
    }
    await searchFromHeader(editor);
    const fromColumns = await needs();
    expect(fromColumns).toBeTruthy();
    $(editor, '[data-focus="search-back"]')!.click();
    await editor.updateComplete;
    await goOverview(editor);
    expect(await needs()).toBe(fromColumns);
  });

  it('finds from Layout Defaults a calendar option none of the card’s layouts applies', async () => {
    // Grid alone, with no narrow fallback: Split Across Days is List's and Columns'.
    const editor = await mountEditor(
      {
        config_version: Config.CURRENT_CONFIG_VERSION,
        view: 'grid',
        time_grid: { min_days_fallback: 'cramp' },
        entities: ['calendar.anna'],
      },
      { hass: fakeHass({ states: STATES }) },
    );
    for (const row of ['layout:shared', 'nav:which_events']) {
      $(editor, `[data-focus="${row}"]`)!.click();
      await editor.updateComplete;
    }
    await searchFromHeader(editor);
    await searchFor(editor, 'split multi');
    const hit = resultRows(editor).find((each) => each.id === 'calendar:split_multiday_events');
    expect(hit?.tag).toBe('Only in List and Day Cards');
    await chooseResult(editor, hit!.key);
    await editor.updateComplete;
    expect($(editor, `[data-field="${hit!.id}"]`)).not.toBeNull();
    expect(
      [
        ...editor.shadowRoot!.querySelectorAll(
          '[data-setting="calendar:split_multiday_events"] > .setting-head .fact',
        ),
      ].map((fact) => fact.textContent?.trim()),
    ).toContain('Only in List');
  });

  it('opens a calendar’s result from Layout Defaults’ search with what Layout Defaults offers', async () => {
    const editor = await mountEditor(
      { config_version: Config.CURRENT_CONFIG_VERSION, view: 'grid', entities: ['calendar.anna'] },
      { hass: fakeHass({ states: STATES }) },
    );
    const [key] = (editor as unknown as { _entryKeys: number[] })._entryKeys;
    for (const row of ['layout:shared', 'nav:which_events']) {
      $(editor, `[data-focus="${row}"]`)!.click();
      await editor.updateComplete;
    }
    await searchFromHeader(editor);
    await searchFor(editor, 'split multi');
    const hit = resultRows(editor).find(
      (each) => each.ownerKey === key && each.id.endsWith(':split_multiday_events'),
    )!;
    expect(hit.tag).toBe('Only in List');
    await chooseResult(editor, hit.key);
    await editor.updateComplete;
    expect($(editor, '.entry-page')).not.toBeNull();
    expect($(editor, `[data-field="${hit.id}"]`)).not.toBeNull();
    // Its writes are the calendar's, wherever its page edits.
    await changeField(editor, hit.id as never, 'split', entry(0));
    expect((editor as unknown as { _config: { entities: unknown } })._config.entities).toEqual([
      expect.objectContaining({ entity: 'calendar.anna', split_multiday_events: true }),
    ]);
  });

  it('is forgotten once the overview opens another page by its own rows', async () => {
    const editor = await mount();
    $(editor, '[data-focus="nav:card_header"]')!.click();
    await editor.updateComplete;
    await searchFromHeader(editor);
    $(editor, '[data-focus="nav:taps_refresh"]')!.click();
    await editor.updateComplete;
    $(editor, '[data-focus="back-top"]')!.click();
    await editor.updateComplete;
    expect($(editor, '.overview')).not.toBeNull();
    expect($(editor, '[data-focus="search-back"]')).toBeNull();
  });
});

describe('a profile filter the page does not draw', () => {
  const PROFILE = {
    config_version: Config.CURRENT_CONFIG_VERSION,
    toolbar: { show: true, legend: false as const },
    profiles: [{ id: 'anna', name: 'Anna', calendars: ['calendar.anna'] }],
  };

  it('opens the calendar filter, not a missing switch', async () => {
    const editor = await mountEditor(PROFILE, { hass: fakeHass({ states: STATES }) });
    await searchFor(editor, 'show in calendar filter');
    const hit = resultRows(editor).find((each) => each.key.includes('show_in_legend'));
    expect(hit?.tag).toBe('Needs a calendar filter in the toolbar');
    await chooseResult(editor, hit!.key);
    expect(editor.shadowRoot!.activeElement).toBe($(editor, '[data-field="card:toolbar.legend"]'));
    expect($(editor, '[data-focus="profile-filter"]')).toBeNull();
    expect(spoken(editor)).toBe('Show in Calendar Filter needs a calendar filter in the toolbar.');
  });

  it('opens the profile’s Show switch when Hidden by Default is left out', async () => {
    const editor = await mountEditor(
      {
        ...PROFILE,
        toolbar: { show: true, legend: 'menu' as const },
        profiles: [
          { id: 'anna', name: 'Anna', calendars: ['calendar.anna'], show_in_legend: false },
        ],
      },
      { hass: fakeHass({ states: STATES }) },
    );
    await searchFor(editor, 'hidden by default');
    const hit = resultRows(editor).find((each) => each.key.includes('hidden_by_default'));
    expect(hit?.tag).toBe('Needs Show in Calendar Filter');
    await chooseResult(editor, hit!.key);
    expect($(editor, '.profile-page')).not.toBeNull();
    expect(editor.shadowRoot!.activeElement).toBe($(editor, '[data-focus="profile-filter"]'));
    expect($(editor, '[data-field="calendar:show_in_legend"]')).toBeNull();
    expect(spoken(editor)).toBe('Hidden by Default needs Show in Calendar Filter.');
  });

  it('opens the toolbar’s Calendar Filter on a lists-only card too', async () => {
    const editor = await mountEditor(
      {
        config_version: Config.CURRENT_CONFIG_VERSION,
        toolbar: { show: true, legend: false as const },
        profiles: [{ id: 'anna', name: 'Anna', todo_lists: ['todo.groceries'] }],
      },
      {
        hass: fakeHass({
          states: {
            'todo.groceries': {
              entity_id: 'todo.groceries',
              state: '0',
              attributes: { friendly_name: 'Groceries' },
            },
          },
        }),
      },
    );
    await searchFor(editor, 'show in calendar filter');
    const hit = resultRows(editor).find((each) => each.key.includes('show_in_legend'));
    expect(hit?.tag).toBe('Needs a calendar filter in the toolbar');
    await chooseResult(editor, hit!.key);
    expect(editor.shadowRoot!.activeElement).toBe($(editor, '[data-field="card:toolbar.legend"]'));
    expect($(editor, '[data-focus="profile-filter"]')).toBeNull();
  });

  it('opens the toolbar when the toolbar itself is hidden', async () => {
    const editor = await mountEditor(
      { ...PROFILE, toolbar: { show: false } },
      { hass: fakeHass({ states: STATES }) },
    );
    await searchFor(editor, 'hidden by default');
    const hit = resultRows(editor).find((each) => each.key.includes('hidden_by_default'));
    expect(hit?.tag).toBe('Needs a calendar filter in the toolbar');
    await chooseResult(editor, hit!.key);
    expect(editor.shadowRoot!.activeElement).toBe($(editor, '[data-field="card:toolbar.show"]'));
    expect($(editor, '[data-focus="profile-filter"]')).toBeNull();
  });
});
