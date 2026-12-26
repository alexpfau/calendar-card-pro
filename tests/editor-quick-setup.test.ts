/**
 * Quick Setup in the editor (backlog item 188): a card started from an Example Story, with the
 * preview following every answer and Cancel putting the card back exactly as it was.
 *
 * The hard part is the echo. Mounted alone, as in a stack card's editor, the editor finds no
 * preview beside it, so every answer is a real write, which Home Assistant hands back through
 * `setConfig`, sometimes after a later write has gone out. Beside the card's preview in Home
 * Assistant's dialog, the card draws the answers and nothing is written until Apply:
 * `editor-preview-host.test.ts`. So these tests run the editor
 * against a host that echoes, and against one that echoes late or not at all, and pin that:
 * an echo of any preview leaves Quick Setup open; anything else closes it; Cancel restores the
 * card and the authorship it was opened with; Apply makes the result the authored truth, so the
 * next unrelated edit keeps every line the story wrote.
 */
import { mdiCreation } from '@mdi/js';
import { afterEach, describe, expect, it } from 'vitest';

import {
  CARD,
  CHASSIS,
  changeField,
  changeFields,
  fakeHass,
  formsOf,
  goOverview,
  lastConfig,
  mountEditor,
  openPanels,
} from './helpers/editor-host';
import * as Config from '../src/config/config';
import type { HaFormSchema } from '../src/rendering/editor/ha-form';
import * as Profiles from '../src/rendering/editor/profiles';
import * as QuickSetup from '../src/rendering/editor/quick-setup';
import { storyById } from '../src/rendering/editor/stories';
import { chassisSubforms } from '../src/rendering/editor/subforms';
import { entitySuggestion } from '../src/translations/starter-names';

interface EditorHost extends HTMLElement {
  hass: unknown;
  setConfig(config: Record<string, unknown>): void;
  readonly updateComplete: Promise<unknown>;
}

// A card the editor wrote (backlog item 821): its calendars under profiles, every id written.
const OPENING = {
  type: 'custom:calendar-card-pro',
  config_version: Config.CURRENT_CONFIG_VERSION,
  title: 'Our Week',
  show_empty_days: false,
  profiles: [
    {
      id: 'anna',
      calendars: ['calendar.anna', { entity: 'calendar.anna', event_type: 'all_day' }],
    },
    { id: 'ben', color: '#123456', calendars: ['calendar.ben'] },
  ],
  grid_options: { columns: 'full', rows: 'auto' },
};

/** What a story writes for Anna and Ben: the story's color on Anna, who had none. */
const STORY_PROFILES = [
  {
    id: 'anna',
    color: '#ff6c92',
    calendars: ['calendar.anna', { entity: 'calendar.anna', event_type: 'all_day' }],
  },
  { id: 'ben', color: '#123456', calendars: ['calendar.ben'] },
];

/** Quick Setup's result for a card, as the YAML holds it, built as the editor builds it. */
function storyFor(
  config: Record<string, unknown>,
  id: Parameters<typeof QuickSetup.initialAnswers>[1],
): Record<string, unknown> {
  const opening = Profiles.open(config).working;
  return Profiles.toNested(
    QuickSetup.buildQuickSetupConfig(
      opening,
      QuickSetup.initialAnswers(opening, id, PICKER_STATES),
    ),
  );
}

const PICKER_STATES = {
  'calendar.ben': { state: 'off' },
  'calendar.anna': {
    state: 'off',
    attributes: { start_time: '2099-12-04 12:00:00', end_time: '2099-12-04 13:00:00' },
  },
  'weather.home': {},
};

async function mount(config: Record<string, unknown> = OPENING, echo = true) {
  const editor = await mountEditor(structuredClone(config), {
    hass: fakeHass({ states: PICKER_STATES }),
  });
  const reports: Record<string, unknown>[] = [];
  editor.addEventListener('config-changed', (event) => {
    const reported = (event as CustomEvent<{ config: Record<string, unknown> }>).detail.config;
    reports.push(structuredClone(reported));
    if (echo) editor.setConfig(structuredClone(reported));
  });
  return { editor, reports };
}

function root(editor: EditorHost): ShadowRoot {
  return editor.shadowRoot!;
}

function step(editor: EditorHost): string | undefined {
  return root(editor).querySelector<HTMLElement>('[data-quick-setup]')?.dataset.quickSetup;
}

async function click(editor: EditorHost, selector: string): Promise<void> {
  const button = root(editor).querySelector<HTMLButtonElement>(selector);
  expect(button, selector).not.toBeNull();
  button!.click();
  await editor.updateComplete;
}

/** The review's rows, each as "Term: value", a list's items joined by "; ". */
function reviewRows(editor: EditorHost): string[] {
  const words = (cell: Element): string => {
    const items = [...cell.querySelectorAll('li')];
    return items.length > 0
      ? items.map((item) => item.textContent!.trim()).join('; ')
      : cell.textContent!.trim();
  };
  return [...root(editor).querySelectorAll('.quick-setup-review > div')].map((row) =>
    [...row.children].map(words).join(': '),
  );
}

/** The notes the review draws under its rows, without the line every review ends on. */
function hints(editor: EditorHost): string[] {
  const all: string[] = [];
  let at = root(editor).querySelector('.quick-setup-review')?.nextElementSibling;
  for (; at; at = at.nextElementSibling) {
    if (at.matches('p.hint')) all.push(at.textContent!.trim());
  }
  expect(all[all.length - 1]).toMatch(/^Settings Home Assistant keeps/);
  return all.slice(0, -1);
}

afterEach(() => document.body.replaceChildren());

describe('Quick Setup', () => {
  it('is offered on a fresh card as a banner with Dismiss, and always under More', async () => {
    const fresh = {
      type: 'custom:calendar-card-pro',
      config_version: Config.CURRENT_CONFIG_VERSION,
      profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
      days_to_show: 3,
    };
    const { editor } = await mount(fresh);
    const entry = root(editor).querySelector<HTMLElement>('.quick-setup-entry')!;
    const [open, dismiss] = entry.querySelectorAll('button');

    expect(entry.querySelectorAll('button')).toHaveLength(2);
    expect(open.hasAttribute('data-quick-setup-open')).toBe(true);
    expect(open.textContent!.replace(/\s+/g, ' ').trim()).toBe(
      'Quick Setup Start from an example card and answer a few questions.',
    );
    expect(open.querySelector('svg path')?.getAttribute('d')).toBe(mdiCreation);
    expect(dismiss.getAttribute('aria-label')).toBe('Dismiss Quick Setup');

    // Kept after adding a calendar: the session started fresh. Added as a user adds one, with
    // Add, which opens the new profile's page; the banner is the overview's.
    (editor as unknown as { _openAdd(opener: string, sources: string[]): void })._openAdd('add', [
      'calendar.ben',
    ]);
    await editor.updateComplete;
    await click(editor, '[data-focus="add-confirm"]');
    expect(lastConfig(editor)?.profiles).toEqual([
      { id: 'anna', calendars: ['calendar.anna'] },
      // Home Assistant names no calendar here, so its id is the name Add shows, slugged.
      // Automatic: Anna draws the card's accent, so the swatch farthest from it outside the lists'
      // palette (DESIGN A22).
      { id: 'calendar_ben', color: 'var(--red-color)', calendars: ['calendar.ben'] },
    ]);
    await goOverview(editor);
    const kept = root(editor).querySelector<HTMLElement>('.quick-setup-entry');
    expect(kept).not.toBeNull();
    expect(kept!.querySelectorAll('button')[1]).toBe(dismiss);

    dismiss.click();
    await editor.updateComplete;
    expect(root(editor).querySelector('.quick-setup-entry')).toBeNull();
    const more = root(editor).querySelector<HTMLElement>('[data-focus="more:example"]')!;
    expect(more.hasAttribute('data-quick-setup-open')).toBe(true);
    expect(more.textContent!.replace(/\s+/g, ' ').trim()).toBe(
      'Start From an Example Quick Setup: an example card and a few questions',
    );
  });

  it('names the calendar a fresh card was started with, and opens it to change it', async () => {
    const fresh = Config.pickerStarter(['calendar.anna']);
    const { editor } = await mount(fresh);
    const line = () => root(editor).querySelector<HTMLElement>('[data-started-with]');
    expect(line()!.textContent!.replace(/\s+/g, ' ').trim()).toBe(
      'Home Assistant started this card with calendar.anna. Change Calendar',
    );

    await click(editor, '[data-focus="started-with"]');
    await new Promise((resolve) => setTimeout(resolve));
    expect(root(editor).activeElement).toBe(
      root(editor).querySelector('[data-focus="entry-calendar"]'),
    );

    // Once the card holds a calendar someone chose, nothing is said.
    editor.setConfig({ ...fresh, profiles: [{ id: 'ben', calendars: ['calendar.ben'] }] });
    await goOverview(editor);
    expect(line()).toBeNull();
  });

  it('offers to change all picker calendars and retires the note for edited starter YAML', async () => {
    const fresh = Config.pickerStarter(['calendar.anna', 'calendar.ben']);
    const { editor } = await mount(fresh);
    const line = () => root(editor).querySelector<HTMLElement>('[data-started-with]');
    expect(line()?.textContent).toContain('Home Assistant selected the calendars below.');
    await click(editor, '[data-focus="started-with"]');
    await new Promise((resolve) => setTimeout(resolve));
    // The first calendar's profile, whose page changes it.
    expect(root(editor).activeElement?.getAttribute('data-focus')).toBe('profile-row:anna');

    editor.setConfig({
      ...fresh,
      profiles: [
        { calendars: [{ entity: 'calendar.anna', color: '#123456' }] },
        { calendars: [{ entity: 'calendar.ben', color: '#f4511e' }] },
      ],
    });
    await editor.updateComplete;
    expect(line()).toBeNull();
  });

  it('offers no banner on a card that already stores settings', async () => {
    const { editor } = await mount();
    expect(root(editor).querySelector('.quick-setup-entry')).toBeNull();
    expect(root(editor).querySelector('[data-quick-setup-open]')).not.toBeNull();
  });

  it('opens on the starting point without writing anything', async () => {
    const { editor, reports } = await mount();
    // A closed panel mounts no form: open every panel, so the forms Quick Setup hides are there.
    await openPanels(editor);
    expect(formsOf(editor, CARD)).not.toHaveLength(0);

    await click(editor, '[data-quick-setup-open]');

    expect(step(editor)).toBe('story');
    expect(formsOf(editor, CARD)).toHaveLength(0);
    expect(root(editor).querySelector<HTMLButtonElement>('[data-quick-setup-next]')!.disabled).toBe(
      true,
    );
    expect(
      [...root(editor).querySelectorAll<HTMLElement>('.story-tile')].map((t) => t.dataset.story),
    ).toEqual([
      'simple_agenda',
      'family_hub',
      'small_card_big_picture',
      'now_and_next',
      'birthdays_and_holidays',
      'house_log',
    ]);
    // Each link is named for its example, so a list of links reads as six different ones.
    const links = [...root(editor).querySelectorAll<HTMLAnchorElement>('.story-link')];
    expect(links.map((link) => link.textContent!.trim())).toEqual([
      'Read about Simple Agenda',
      'Read about Family Hub',
      'Read about Small Card, Big Picture',
      'Read about Now & Next',
      'Read about Birthdays & Holidays',
      'Read about House Log',
    ]);
    expect(links[0].href).toBe(
      'https://calendar-card-pro.alexpfau.com/guide/usage#your-first-card',
    );
    // The panel is a heading, which a screen reader's list of headings finds.
    expect(root(editor).querySelector('h2#quick-setup-title')!.textContent!.trim()).toBe(
      'Quick Setup',
    );
    expect(reports).toEqual([]);
  });

  it('previews a story on the card’s own calendars as soon as it is picked', async () => {
    const { editor, reports } = await mount();
    await click(editor, '[data-quick-setup-open]');
    await click(editor, '[data-story="family_hub"]');

    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({
      title: 'Our Week',
      view: 'grid',
      weather_entity: 'weather.home',
      time_grid: { weather: { position: 'date' } },
      grid_options: { columns: 'full', rows: 'auto' },
      profiles: STORY_PROFILES,
    });
    // The echo of its own preview leaves Quick Setup where it was.
    expect(step(editor)).toBe('story');
  });

  it('follows each answer, and brings a removed calendar’s blocks back', async () => {
    const { editor } = await mount();
    await click(editor, '[data-quick-setup-open]');
    await click(editor, '[data-story="now_and_next"]');
    await click(editor, '[data-quick-setup-next]');
    expect(step(editor)).toBe('calendars');

    await changeField(editor, 'quick_setup:card_calendars', []);
    expect(root(editor).querySelector('.quick-setup-note')).not.toBeNull();
    expect(root(editor).querySelector<HTMLButtonElement>('[data-quick-setup-next]')!.disabled).toBe(
      true,
    );

    await changeFields(editor, {
      'quick_setup:card_title': 'Hall',
      'quick_setup:card_calendars': ['calendar.ben', 'calendar.anna'],
    });
    // Ben keeps his own color; Anna, with none, takes the story's first, on her profile. The
    // profiles keep their order, which is their chips', whatever order the calendars are picked.
    expect(lastConfig(editor)).toMatchObject({ title: 'Hall', profiles: STORY_PROFILES });

    await click(editor, '[data-quick-setup-next]');
    await changeField(editor, 'quick_setup:weather_entity', 'weather.home');
    // A story without a forecast of its own shows it in the layout it starts in.
    expect(lastConfig(editor)).toMatchObject({
      weather_entity: 'weather.home',
      list: { weather: { position: 'date' } },
    });
    expect(lastConfig(editor)).not.toHaveProperty('weather');

    await click(editor, '[data-quick-setup-next]');
    await changeFields(editor, {
      'quick_setup:show_toolbar': true,
      'quick_setup:event_details': true,
      'quick_setup:day_adds': false,
    });
    expect(lastConfig(editor)).toMatchObject({
      toolbar: { show: true },
      tap_action: { action: 'expand' },
    });
    // Yes to event details is the default, so Now & Next's Nothing goes and no line replaces it.
    expect(lastConfig(editor)).not.toHaveProperty('event_tap_action');
    expect(lastConfig(editor)).not.toHaveProperty('day_tap_action');
  });

  it('holds after Apply what it sent, before any echo comes back', async () => {
    // Picked Ben first: the profiles keep their order, so Anna's entries still come first. Apply
    // adopts the working form of the very payload it sends, so the two cannot drift apart.
    const { editor, reports } = await mount(OPENING, false);
    await click(editor, '[data-quick-setup-open]');
    await click(editor, '[data-story="now_and_next"]');
    await click(editor, '[data-quick-setup-next]');
    await changeField(editor, 'quick_setup:card_calendars', ['calendar.ben', 'calendar.anna']);
    for (let i = 0; i < 3; i++) await click(editor, '[data-quick-setup-next]');
    await click(editor, '[data-quick-setup-apply]');
    const sent = reports[reports.length - 1];
    const held = (editor as unknown as { _config: { entities: Array<Record<string, unknown>> } })
      ._config.entities;
    const order = (sent.profiles as Array<{ id: string; calendars: unknown[] }>).flatMap(
      (profile) => profile.calendars.map(() => profile.id),
    );
    expect(held.map((entry) => entry._ownerId)).toEqual(order);
    expect(order).toEqual(['anna', 'anna', 'ben']);
  });

  it('cancels back to the card as it was, authorship included', async () => {
    const { editor } = await mount();
    await click(editor, '[data-quick-setup-open]');
    await click(editor, '[data-story="family_hub"]');
    await click(editor, '[data-story="now_and_next"]');
    await click(editor, '[data-quick-setup-cancel]');

    expect(step(editor)).toBeUndefined();
    expect(lastConfig(editor)).toEqual(OPENING);

    // `show_empty_days: false` equals the default; it stays because the YAML holds it.
    // The panels come back closed, each mounting no form until it is opened.
    await openPanels(editor);
    await changeField(editor, 'card:title', 'After');
    expect(lastConfig(editor)).toEqual({ ...OPENING, title: 'After' });
  });

  it('cancels without writing when nothing was picked', async () => {
    const { editor, reports } = await mount();
    await click(editor, '[data-quick-setup-open]');
    await click(editor, '[data-quick-setup-cancel]');

    expect(reports).toEqual([]);
    // The panels come back closed, each mounting no form until it is opened.
    await openPanels(editor);
    expect(formsOf(editor, CARD)).not.toHaveLength(0);
  });

  it('puts focus back on Quick Setup’s button when its Cancel or an unchanged Apply closes it', async () => {
    // Each press takes away the button that holds focus, which would leave it on nothing.
    const press = async (editor: EditorHost, selector: string) => {
      root(editor).querySelector<HTMLButtonElement>(selector)!.focus();
      await click(editor, selector);
      await new Promise((resolve) => setTimeout(resolve));
      await editor.updateComplete;
    };
    const opener = (editor: EditorHost) => root(editor).querySelector('[data-quick-setup-open]');

    const { editor } = await mount();
    await press(editor, '[data-quick-setup-open]');
    await press(editor, '[data-story="family_hub"]');
    await press(editor, '[data-quick-setup-cancel]');
    expect(step(editor)).toBeUndefined();
    expect(root(editor).activeElement).toBe(opener(editor));

    // Applied on a card it already made, the story changes nothing, so no status line takes
    // focus.
    const made = storyFor(OPENING, 'family_hub');
    const again = (await mount(made)).editor;
    await press(again, '[data-quick-setup-open]');
    await press(again, '[data-story="family_hub"]');
    for (let i = 0; i < 4; i++) await press(again, '[data-quick-setup-next]');
    await press(again, '[data-quick-setup-apply]');
    expect(step(again)).toBeUndefined();
    expect(lastConfig(again) ?? made).toEqual(made);
    expect(root(again).querySelector('[data-status-bar]')).toBeNull();
    expect(root(again).activeElement).toBe(opener(again));
  });

  it('leaves focus where a press left it, and finds a place when a search hides Quick Setup’s button', async () => {
    const press = async (editor: EditorHost, selector: string, focus = true) => {
      if (focus) root(editor).querySelector<HTMLButtonElement>(selector)!.focus();
      await click(editor, selector);
      await new Promise((resolve) => setTimeout(resolve));
      await editor.updateComplete;
    };

    // A mouse press that focuses nothing, as Safari's, leaves focus on a control outside the editor.
    const { editor } = await mount();
    const outside = document.body.appendChild(document.createElement('button'));
    await press(editor, '[data-quick-setup-open]');
    await press(editor, '[data-story="family_hub"]');
    outside.focus();
    await press(editor, '[data-quick-setup-cancel]', false);
    expect(step(editor)).toBeUndefined();
    expect(document.activeElement).toBe(outside);

    // A fresh card keeps its banner while a search hides More; once the banner goes with an Apply
    // that changes nothing, the search's Clear takes focus.
    const fresh = {
      type: 'custom:calendar-card-pro',
      config_version: Config.CURRENT_CONFIG_VERSION,
      profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
    };
    const made = storyFor(fresh, 'family_hub');
    const again = (await mount(fresh)).editor;
    again.setConfig(structuredClone(made));
    await again.updateComplete;
    await changeField(again, 'filter:search', 'font');
    expect(root(again).querySelector('[data-focus="more:example"]')).toBeNull();
    await press(again, '[data-quick-setup-open]');
    await press(again, '[data-story="family_hub"]');
    for (let i = 0; i < 4; i++) await press(again, '[data-quick-setup-next]');
    await press(again, '[data-quick-setup-apply]');
    expect(step(again)).toBeUndefined();
    expect(root(again).querySelector('[data-quick-setup-open]')).toBeNull();
    expect(root(again).activeElement).toBe(
      root(again).querySelector('[data-focus="search-clear"]'),
    );
  });

  it('applies, and the next unrelated edit keeps every line the story wrote', async () => {
    const { editor, reports } = await mount();
    await click(editor, '[data-quick-setup-open]');
    await click(editor, '[data-story="family_hub"]');
    await click(editor, '[data-quick-setup-next]');
    // The calendars step shows the color the example gives each calendar chosen.
    expect(
      [...root(editor).querySelectorAll('.quick-setup-colors .quick-setup-swatches li')].map(
        (item) => item.textContent!.trim(),
      ),
    ).toEqual(['calendar.anna']);
    for (let i = 0; i < 3; i++) await click(editor, '[data-quick-setup-next]');
    expect(step(editor)).toBe('review');
    expect(reviewRows(editor)).toEqual([
      'Example: Family Hub',
      'Calendars: calendar.anna and calendar.ben',
      'Colors From the Example: calendar.anna',
      // Every layout the switcher offers, with its own days: a week here is not a week in List.
      // Grid names its hours, on the card's clock: it draws nothing entirely outside them.
      'Layouts: Grid · 7 days · 7:00 AM–10:00 PM; List · 3 days; Columns · 7 days; Month',
      'Title: Our Week',
      'Weather: weather.home',
      // Show Toolbar turns on more than the switcher.
      'Toolbar: Date Navigation, Search, Add Event, View Switcher, Calendar Filter, Reset, and Refresh',
    ]);
    expect(root(editor).querySelector('.quick-setup-review + .hint')?.textContent).toBe(
      'Each layout keeps its own number of days. Change one on that layout’s Which Events page once applied.',
    );
    // Nothing on the Hub opens full size, so the review says nothing of it.
    expect(hints(editor)).toEqual([
      'Each layout keeps its own number of days. Change one on that layout’s Which Events page once applied.',
      'Grid leaves out events entirely outside its hours.',
    ]);
    // The example's color beside its calendar, drawn.
    expect(
      root(editor)
        .querySelector<HTMLElement>('.quick-setup-review .quick-setup-swatches .cal-dot')
        ?.style.getPropertyValue('--cal-dot'),
    ).not.toBe('');
    // Named setting by setting, rather than "every setting not listed here".
    expect(
      root(editor).querySelector('[data-quick-setup-replaced]')!.textContent!.replace(/\s+/g, ' '),
    ).toBe(' Apply replaces 1 setting: Show Empty Days: Off → Default ');

    const written = reports.length;
    await click(editor, '[data-quick-setup-apply]');
    // Apply always writes the result, here once more what the last preview already held.
    expect(reports).toHaveLength(written + 1);
    expect(reports[reports.length - 1]).toEqual(reports[written - 1]);
    expect(step(editor)).toBeUndefined();

    // The panels come back closed, each mounting no form until it is opened.
    await openPanels(editor);
    await changeField(editor, 'card:title', 'Kitchen');
    const after = lastConfig(editor)!;
    expect(after.title).toBe('Kitchen');
    const shell = storyById('family_hub').shell();
    for (const key of ['list', 'column', 'time_grid', 'toolbar', 'duplicate_accent_color']) {
      expect(after[key], key).toEqual(shell[key]);
    }
  });

  it('leaves the upgrade’s show_avatar: false behind on a card the upgrade read, and only there', async () => {
    // Backlog item 895: the editor tells Quick Setup the profile upgrade read the card.
    const apply = async (
      config: Record<string, unknown>,
      before?: (editor: EditorHost) => Promise<void>,
    ) => {
      const { editor, reports } = await mount(config);
      await before?.(editor);
      await goOverview(editor);
      await click(editor, '[data-quick-setup-open]');
      await click(editor, '[data-story="family_hub"]');
      for (let i = 0; i < 4; i++) await click(editor, '[data-quick-setup-next]');
      expect(step(editor)).toBe('review');
      await click(editor, '[data-quick-setup-apply]');
      const written = reports[reports.length - 1].profiles as Array<{ calendars: unknown[] }>;
      editor.remove();
      return written.map((profile) => profile.calendars);
    };
    expect(
      await apply({ type: 'custom:calendar-card-pro', entities: ['calendar.family'] }),
    ).toEqual([['calendar.family']]);
    expect(
      await apply({
        type: 'custom:calendar-card-pro',
        config_version: 7,
        profiles: [{ calendars: [{ entity: 'calendar.family', show_avatar: false }] }],
      }),
    ).toEqual([[{ entity: 'calendar.family', show_avatar: false }]]);
    // Written by a change that is no field's, as Move & Copy writes, the line is the user's too.
    expect(
      await apply(
        {
          type: 'custom:calendar-card-pro',
          entities: [{ entity: 'calendar.family', label: 'mdi:home' }],
        },
        async (editor) => {
          const raw = editor as unknown as {
            _writeYaml(make: (raw: Record<string, unknown>) => Record<string, unknown>): void;
          };
          raw._writeYaml((yaml) => ({
            ...yaml,
            entities: (yaml.entities as Array<Record<string, unknown>>).map((entry) => ({
              ...entry,
              show_avatar: false,
            })),
          }));
          await editor.updateComplete;
        },
      ),
    ).toEqual([[{ entity: 'calendar.family', show_avatar: false }]]);
    // Turned on and off again in the editor, the line is the user's.
    expect(
      await apply(
        { type: 'custom:calendar-card-pro', entities: ['calendar.family'] },
        async (editor) => {
          const entry = { kind: 'entry', index: 0 } as const;
          await changeField(editor, 'calendar:show_avatar', true, entry);
          await changeField(editor, 'calendar:show_avatar', false, entry);
        },
      ),
    ).toEqual([[{ entity: 'calendar.family', show_avatar: false }]]);
  });

  it('says what the card opens full size with, and that the preview does not open it', async () => {
    // Backlog item 438. Simple Agenda's tap opens full size, which the editor's preview refuses.
    const { editor } = await mount();
    await click(editor, '[data-quick-setup-open]');
    await click(editor, '[data-story="simple_agenda"]');
    for (let i = 0; i < 4; i++) await click(editor, '[data-quick-setup-next]');

    expect(reviewRows(editor).filter((row) => /^(Layout|Full Size)/.test(row))).toEqual([
      'Layout: List · 3 days',
      // Grid and a week, whatever the card itself shows.
      'Full Size: Grid · 7 days · 7:00 AM–10:00 PM',
    ]);
    expect(hints(editor)).toEqual([
      'Grid leaves out events entirely outside its hours.',
      'Full size opens on the dashboard, not in this preview.',
    ]);
  });

  it('names full size, on the home’s clock, only where something on the card opens it', async () => {
    const editor = await mountEditor(structuredClone(OPENING), {
      hass: fakeHass({
        states: { 'calendar.anna': {}, 'calendar.ben': {} },
        locale: { language: 'en', time_format: '24' },
      }),
    });
    editor.addEventListener('config-changed', (event) =>
      editor.setConfig(
        structuredClone((event as CustomEvent<{ config: Record<string, unknown> }>).detail.config),
      ),
    );
    await click(editor, '[data-quick-setup-open]');
    await click(editor, '[data-story="simple_agenda"]');
    for (let i = 0; i < 4; i++) await click(editor, '[data-quick-setup-next]');

    // A tap opens full size, on the home's 24-hour clock.
    expect(reviewRows(editor).filter((row) => /^(Layout|Full Size)/.test(row))).toEqual([
      'Layout: List · 3 days',
      'Full Size: Grid · 7 days · 7:00–22:00',
    ]);

    // The Family Hub's card opens nothing full size, and the review says nothing of it.
    for (let i = 0; i < 4; i++) await click(editor, '[data-quick-setup-back]');
    await click(editor, '[data-story="family_hub"]');
    for (let i = 0; i < 4; i++) await click(editor, '[data-quick-setup-next]');
    expect(reviewRows(editor).some((row) => row.startsWith('Full Size'))).toBe(false);
    expect(hints(editor)).toEqual([
      'Each layout keeps its own number of days. Change one on that layout’s Which Events page once applied.',
      'Grid leaves out events entirely outside its hours.',
    ]);

    // A List card that opens nothing has neither note.
    for (let i = 0; i < 4; i++) await click(editor, '[data-quick-setup-back]');
    await click(editor, '[data-story="now_and_next"]');
    for (let i = 0; i < 4; i++) await click(editor, '[data-quick-setup-next]');
    expect(hints(editor)).toEqual([]);
  });

  it('lays each example out as one row, its link beside it, over the shared option style', async () => {
    // `.wizard-option` stacks its contents and comes later in the stylesheet, so an example's row
    // has to win on specificity, or its link drops onto a line of its own.
    const { editor } = await mount();
    await click(editor, '[data-quick-setup-open]');
    const rows = [...root(editor).querySelectorAll<HTMLElement>('.story-option')];
    expect(rows).toHaveLength(6);
    for (const row of rows) expect(getComputedStyle(row).flexDirection).toBe('row');
  });

  it('words a replaced setting as its control does, never as true or false', async () => {
    // `filter_duplicates: true` is a dropdown's older value; the review names the option it means.
    const { editor } = await mount({ ...OPENING, filter_duplicates: true });
    await click(editor, '[data-quick-setup-open]');
    await click(editor, '[data-story="simple_agenda"]');
    for (let i = 0; i < 4; i++) await click(editor, '[data-quick-setup-next]');
    const items = [...root(editor).querySelectorAll('[data-quick-setup-replaced] li')].map((item) =>
      item.textContent!.replace(/\s+/g, ' ').trim(),
    );
    expect(items).toContain('Filter Duplicates: Same title, start, end and location → Default');
    expect(items.join('|')).not.toMatch(/\b(true|false)\b/);
  });

  it('lists five settings Apply replaces, then all of them on Show All', async () => {
    const { editor } = await mount({
      ...OPENING,
      title: 'Everything',
      days_to_show: 7,
      day_spacing: '12px',
      show_location: false,
      show_month: false,
      event_font_size: '16px',
      show_countdown: true,
      list: { show_past_events: true },
    });
    await click(editor, '[data-quick-setup-open]');
    await click(editor, '[data-story="simple_agenda"]');
    for (let i = 0; i < 4; i++) await click(editor, '[data-quick-setup-next]');
    const items = () =>
      [...root(editor).querySelectorAll('[data-quick-setup-replaced] li')].map((item) =>
        item.textContent!.trim(),
      );

    expect(root(editor).querySelector('#quick-setup-replaces')!.textContent!.trim()).toBe(
      'Apply replaces 6 settings:',
    );
    expect(items()).toEqual([
      'Show Empty Days: Off → Default',
      'Days To Show: 7 → 3',
      'Day Spacing: 12px → Default',
      'Event Font Size: 16px → Default',
      'Show Countdown: On → Default',
    ]);
    await click(editor, '[data-focus="quick-setup-show-all"]');
    expect(items().slice(5)).toEqual(['Show Past Events in List: On → Default']);
    expect(root(editor).querySelector('[data-focus="quick-setup-show-all"]')).toBeNull();
    // Simple Agenda keeps the title the card has: the user's, which Apply does not replace.
    expect(items().join('|')).not.toContain('Title');
  });

  it('names whole-card settings Apply replaces, each value in words', async () => {
    const { editor } = await mount({
      ...OPENING,
      view: 'grid',
      filter_duplicates: true,
      day_tap_action: { action: 'add-event' },
    });
    await click(editor, '[data-quick-setup-open]');
    await click(editor, '[data-story="simple_agenda"]');
    for (let i = 0; i < 4; i++) await click(editor, '[data-quick-setup-next]');
    const items = [...root(editor).querySelectorAll('[data-quick-setup-replaced] li')].map((item) =>
      item.textContent!.trim(),
    );

    // Whole-card settings first, then those every layout shares, as Stored Settings groups.
    expect(items).toEqual([
      'Starting Layout: Grid → Default',
      'Day Tap Action: Add Event → Default',
      'Show Empty Days: Off → Default',
      'Filter Duplicates: Same title, start, end and location → Default',
    ]);
  });

  it('keeps whether events may be edited or deleted, without listing either as replaced', async () => {
    // Backlog item 437: Apply used to hand editing back to a card that had turned it off.
    const { editor } = await mount({
      ...OPENING,
      allow_event_edit: false,
      allow_event_delete: false,
    });
    await click(editor, '[data-quick-setup-open]');
    await click(editor, '[data-story="family_hub"]');
    for (let i = 0; i < 4; i++) await click(editor, '[data-quick-setup-next]');
    const items = [...root(editor).querySelectorAll('[data-quick-setup-replaced] li')].map((item) =>
      item.textContent!.trim(),
    );

    expect(items).toEqual(['Show Empty Days: Off → Default']);
    await click(editor, '[data-quick-setup-apply]');
    expect(lastConfig(editor)).toMatchObject({
      allow_event_edit: false,
      allow_event_delete: false,
    });
  });

  it('starts a fresh card with no calendars chosen, even when the picker seeded several', async () => {
    const fresh = Config.pickerStarter(['calendar.anna', 'calendar.ben']);
    // By the time the editor opens, a different calendar could be the picker’s first choice.
    const editor = await mountEditor(fresh, {
      hass: fakeHass({ states: { 'calendar.ben': { state: 'off' }, 'calendar.anna': {} } }),
    });
    await click(editor, '[data-quick-setup-open]');
    await click(editor, '[data-story="simple_agenda"]');
    await click(editor, '[data-quick-setup-next]');
    expect(step(editor)).toBe('calendars');
    expect(root(editor).querySelector<HTMLButtonElement>('[data-quick-setup-next]')!.disabled).toBe(
      true,
    );
    expect(root(editor).querySelector('.quick-setup-note')!.textContent!.trim()).toBe(
      'Choose at least one calendar to go on.',
    );
  });

  it('keeps the calendar the user picked in By entity even when By card would pick it too', async () => {
    const hass = fakeHass({ states: PICKER_STATES });
    const [plain] = entitySuggestion(hass, 'calendar.anna')!;
    expect(plain.config.profiles).toEqual([{ calendars: ['calendar.anna'] }]);
    const { editor } = await mount(plain.config);
    expect(root(editor).querySelector('[data-started-with]')).toBeNull();
    await click(editor, '[data-quick-setup-open]');
    await click(editor, '[data-story="simple_agenda"]');
    await click(editor, '[data-quick-setup-next]');
    expect(step(editor)).toBe('calendars');
    expect(root(editor).querySelector<HTMLButtonElement>('[data-quick-setup-next]')!.disabled).toBe(
      false,
    );
  });

  it('offers its banner on the picker’s card of up to three calendars, and not on one of lists', async () => {
    const banner = async (config: Record<string, unknown>) => {
      const { editor } = await mount(config);
      const shown = root(editor).querySelector('.quick-setup-banner') !== null;
      document.body.replaceChildren();
      return shown;
    };
    for (const calendars of [
      ['calendar.anna'],
      ['calendar.anna', 'calendar.ben', 'calendar.leo'],
    ]) {
      expect(await banner(Config.pickerStarter(calendars))).toBe(true);
    }
    // A home without calendars starts from its lists, which Quick Setup, needing one, cannot take.
    const lists = Config.getStubConfig({ states: { 'todo.shopping': { state: '2' } } });
    expect(await banner(lists)).toBe(false);
  });

  it('drops the picker metadata when the editor writes an edit', async () => {
    const fresh = Config.pickerStarter(['calendar.anna']);
    const { editor } = await mount(fresh);
    await changeField(editor, 'card:title', 'Family');
    expect(lastConfig(editor)).toMatchObject({
      title: 'Family',
      profiles: [{ id: 'anna', color: '#1e88e5', calendars: ['calendar.anna'] }],
    });
    expect(lastConfig(editor)).not.toHaveProperty(Config.PICKER_CALENDAR_KEY);
  });

  it('marks its progress and the example picked, and asks step 4 with Home Assistant’s own switches', async () => {
    const { editor } = await mount();
    await click(editor, '[data-quick-setup-open]');
    const progress = (): string[] =>
      [...root(editor).querySelectorAll('.quick-setup-progress > li')].map(
        (each) => `${each.textContent!.trim()}:${each.className}`,
      );
    expect(progress()).toEqual([
      'Starting Point:current',
      'Title & Calendars:',
      'Weather:',
      'Taps & Toolbar:',
      'Review:',
    ]);
    expect(root(editor).querySelectorAll('.story-option.checked')).toHaveLength(0);

    await click(editor, '[data-story="now_and_next"]');
    const picked = [...root(editor).querySelectorAll('.story-option.checked [data-story]')];
    expect(picked.map((each) => each.getAttribute('data-story'))).toEqual(['now_and_next']);

    for (let i = 0; i < 3; i++) await click(editor, '[data-quick-setup-next]');
    expect(step(editor)).toBe('taps');
    expect(progress().map((each) => each.split(':')[1])).toEqual([
      'done',
      'done',
      'done',
      'current',
      '',
    ]);
    const [taps] = formsOf(editor, CHASSIS);
    expect(taps.classList.contains('boxed')).toBe(true);
    expect(
      taps.schema.map((field) => ('selector' in field ? Object.keys(field.selector) : [])),
    ).toEqual([['boolean'], ['boolean'], ['boolean']]);
  });

  it('draws exactly the forms subforms.ts declares for it, one per step, in order', async () => {
    // The i18n gate reads Quick Setup's strings through `chassisSubforms`, so a form drawn here
    // and not declared there would escape it.
    const { editor } = await mount();
    await click(editor, '[data-quick-setup-open]');
    await click(editor, '[data-story="family_hub"]');

    const drawn: Array<ReadonlyArray<HaFormSchema>> = [];
    for (let i = 0; i < 4; i++) {
      for (const form of formsOf(editor, CHASSIS)) drawn.push(form.schema);
      await click(editor, '[data-quick-setup-next]');
    }

    expect(drawn).toEqual(
      chassisSubforms()
        .filter((subform) => subform.path.join('.') === 'quick_setup')
        .map((subform) => subform.schema),
    );
  });

  it('keeps going when an earlier preview’s echo arrives after a later one', async () => {
    const { editor, reports } = await mount(OPENING, false);
    await click(editor, '[data-quick-setup-open]');
    await click(editor, '[data-story="family_hub"]');
    await click(editor, '[data-story="now_and_next"]');
    expect(reports).toHaveLength(2);

    editor.setConfig(structuredClone(reports[0]));
    await editor.updateComplete;
    expect(step(editor)).toBe('story');

    editor.setConfig(structuredClone(reports[1]));
    await editor.updateComplete;
    expect(step(editor)).toBe('story');
  });

  it('writes the result on Apply after a genuine restore of an earlier preview', async () => {
    const { editor, reports } = await mount(OPENING, false);
    await click(editor, '[data-quick-setup-open]');
    await click(editor, '[data-story="family_hub"]');
    await click(editor, '[data-story="now_and_next"]');
    expect(reports).toHaveLength(2);
    editor.setConfig(structuredClone(reports[1]));

    // Home Assistant's Undo puts the first preview back. It reads as an echo of that preview, so
    // the run goes on, and Home Assistant holds a preview that is not the last one sent.
    editor.setConfig(structuredClone(reports[0]));
    await editor.updateComplete;
    expect(step(editor)).toBe('story');

    for (let i = 0; i < 4; i++) await click(editor, '[data-quick-setup-next]');
    expect(step(editor)).toBe('review');
    const written = reports.length;
    await click(editor, '[data-quick-setup-apply]');

    expect(reports).toHaveLength(written + 1);
    expect(reports[written]).toEqual(reports[1]);
    expect(reports[written]).not.toEqual(reports[0]);
  });

  it('closes, restoring nothing, when the YAML changes underneath it', async () => {
    const { editor, reports } = await mount(OPENING, false);
    await click(editor, '[data-quick-setup-open]');
    await click(editor, '[data-story="family_hub"]');

    editor.setConfig({ ...OPENING, title: 'Edited in YAML' });
    await editor.updateComplete;

    expect(step(editor)).toBeUndefined();
    expect(reports).toHaveLength(1);
    // The panels come back closed, each mounting no form until it is opened.
    await openPanels(editor);
    expect(formsOf(editor, CARD)).not.toHaveLength(0);
  });

  it('keeps a title the user typed when the story changes', async () => {
    const { editor } = await mount({ ...OPENING, title: undefined });
    await click(editor, '[data-quick-setup-open]');
    await click(editor, '[data-story="family_hub"]');
    expect(lastConfig(editor)!.title).toBe('Family');

    await click(editor, '[data-story="birthdays_and_holidays"]');
    expect(lastConfig(editor)!.title).toBe('Coming Up');

    await click(editor, '[data-quick-setup-next]');
    await changeField(editor, 'quick_setup:card_title', 'Hall');
    await click(editor, '[data-quick-setup-back]');
    await click(editor, '[data-story="house_log"]');
    expect(lastConfig(editor)!.title).toBe('Hall');
  });
});

/**
 * A host that echoes the way Home Assistant's `hui-element-editor` does: it records each write
 * as its current value and, after an await, hands the editor that current value, not the one the
 * write carried. So writes sent in one turn are all answered with the newest.
 */
async function mountLikeHomeAssistant(config: Record<string, unknown> = OPENING) {
  let current = structuredClone(config);
  const editor = await mountEditor(structuredClone(current), {
    hass: fakeHass({ states: { 'calendar.anna': {}, 'calendar.ben': {}, 'weather.home': {} } }),
  });
  const reports: Record<string, unknown>[] = [];
  editor.addEventListener('config-changed', (event) => {
    current = structuredClone(
      (event as CustomEvent<{ config: Record<string, unknown> }>).detail.config,
    );
    reports.push(structuredClone(current));
    void Promise.resolve().then(() => editor.setConfig(structuredClone(current)));
  });
  return { editor, reports, current: () => current };
}

describe('Quick Setup against Home Assistant’s echo', () => {
  it('ends on the last story picked when picks outrun their echoes, and applies it', async () => {
    const { editor, reports, current } = await mountLikeHomeAssistant();
    await click(editor, '[data-quick-setup-open]');
    root(editor).querySelector<HTMLButtonElement>('[data-story="family_hub"]')!.click();
    root(editor).querySelector<HTMLButtonElement>('[data-story="now_and_next"]')!.click();
    await editor.updateComplete;
    await new Promise((resolve) => setTimeout(resolve, 0));
    await editor.updateComplete;

    expect(reports).toHaveLength(2);
    expect(step(editor)).toBe('story');

    for (let i = 0; i < 4; i++) await click(editor, '[data-quick-setup-next]');
    await click(editor, '[data-quick-setup-apply]');
    await new Promise((resolve) => setTimeout(resolve, 0));
    await editor.updateComplete;

    expect(step(editor)).toBeUndefined();
    expect(current()).toMatchObject({ days_to_show: 2, tap_action: { action: 'expand' } });
    expect(current()).not.toHaveProperty('view');
    // The panels come back closed, each mounting no form until it is opened.
    await openPanels(editor);
    await changeField(editor, 'card:title', 'Hall');
    expect(lastConfig(editor)).toMatchObject({ title: 'Hall', days_to_show: 2 });
  });

  it('cancels back to the card as it was when Cancel outruns the previews’ echoes', async () => {
    const { editor, current } = await mountLikeHomeAssistant();
    await click(editor, '[data-quick-setup-open]');
    root(editor).querySelector<HTMLButtonElement>('[data-story="family_hub"]')!.click();
    root(editor).querySelector<HTMLButtonElement>('[data-story="now_and_next"]')!.click();
    root(editor).querySelector<HTMLButtonElement>('[data-quick-setup-cancel]')!.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await editor.updateComplete;

    expect(current()).toEqual(OPENING);
    // The panels come back closed, each mounting no form until it is opened.
    await openPanels(editor);
    expect(formsOf(editor, CARD)).not.toHaveLength(0);
    await changeField(editor, 'card:title', 'After');
    expect(current()).toEqual({ ...OPENING, title: 'After' });
  });
});
