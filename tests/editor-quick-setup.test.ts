/**
 * Quick Setup in the editor (backlog item 188): a card started from an Example Story, with the
 * preview following every answer and Cancel putting the card back exactly as it was.
 *
 * Nothing is written before Apply; that the card in Home Assistant's dialog draws the answers is
 * `editor-preview-host.test.ts`'s. These tests run the editor against a host that echoes, and
 * against one that echoes late or not at all, and pin that: a change to the YAML closes Quick
 * Setup; Cancel leaves the card and the authorship it was opened with; Apply makes the result the
 * authored truth, so the next unrelated edit keeps every line the story wrote.
 */
import { mdiCreation } from '@mdi/js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parse } from 'yaml';

import {
  CARD,
  CHASSIS,
  changeField,
  changeFields,
  fakeHass,
  formsOf,
  goOverview,
  lastPages as lastConfig,
  lastConfig as lastYaml,
  mountEditor,
  openPanels,
  pagesOf,
  shownConfig,
} from './helpers/editor-host';
import * as Config from '../src/config/config';
import * as Profiles from '../src/rendering/editor/profiles';
import * as QuickSetup from '../src/rendering/editor/quick-setup';
import { storyById } from '../src/rendering/editor/stories';
import { chassisSubforms } from '../src/rendering/editor/subforms';
import * as Focus from '../src/rendering/editor/views/focus';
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

/** What the review shows without opening anything. */
const ANSWERS = '[data-quick-setup="review"] > div.wizard-card';

/**
 * The review's rows, each as "Term: value", a list's items joined by "; ".
 *
 * @param editor - The editor
 * @param from - The card read: the answers', or a folded one's
 * @returns The rows
 */
function reviewRows(editor: EditorHost, from = ANSWERS): string[] {
  const words = (cell: Element): string => {
    const items = [...cell.querySelectorAll('li')];
    return items.length > 0
      ? items.map((item) => item.textContent!.trim()).join('; ')
      : cell.textContent!.trim();
  };
  return [...root(editor).querySelectorAll(`${from} .quick-setup-review > div`)].map((row) =>
    [...row.children].map(words).join(': '),
  );
}

/** The notes the review draws under its rows, without the two lines every review ends on. */
function hints(editor: EditorHost): string[] {
  const all: string[] = [];
  let at = root(editor).querySelector('.quick-setup-groups')?.parentElement?.nextElementSibling;
  for (; at; at = at.nextElementSibling) {
    if (at.matches('p.hint')) all.push(at.textContent!.replace(/\s+/g, ' ').trim());
  }
  expect(all.splice(-2)).toEqual([
    'Settings Home Assistant keeps for this card, such as its size on the dashboard, stay as they are.',
    'Nothing changes until Apply. After it, Home Assistant’s Save keeps the card.',
  ]);
  return all;
}

/** The review's headings, each the page its rows are changed on later, with the rows under it. */
function reviewPlaces(editor: EditorHost, from = ANSWERS): string[] {
  return [...root(editor).querySelectorAll(`${from} .quick-setup-group`)].map(
    (group) =>
      `${group.querySelector('h3')?.textContent ?? ''}: ${[...group.querySelectorAll('dt')]
        .map((term) => term.textContent!.trim())
        .join(', ')}`,
  );
}

/** A list of radios or checkboxes, a chosen one marked, a kept one's reason beside its name. */
function choices(editor: EditorHost, selector: string): string[] {
  const nameOf = (input: HTMLInputElement): string => {
    const label = input.closest('label')!;
    const text = label.querySelector('.story-name') ?? label.querySelector('span')!;
    return input.getAttribute('aria-label') ?? text.textContent!.trim();
  };
  return [...root(editor).querySelectorAll<HTMLInputElement>(`${selector} input`)].map(
    (input) => `${input.checked ? '✓' : '○'} ${nameOf(input)}`,
  );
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
    // What is missing is said right above Next.
    const missing = () => root(editor).querySelector('.quick-setup-missing');
    expect(missing()!.textContent!.trim()).toBe('Choose an example to go on.');
    expect(missing()!.nextElementSibling!.classList).toContain('quick-setup-actions');
    expect(
      [...root(editor).querySelectorAll<HTMLElement>('.story-tile')].map((t) => t.dataset.story),
    ).toEqual([
      'simple_agenda',
      'family_hub',
      'team_and_todos',
      'year_on_the_wall',
      'small_card_big_picture',
      'now_and_next',
      'birthdays_and_holidays',
      'house_log',
    ]);
    // Each link is named for its example, so a list of links reads as eight different ones.
    const links = [...root(editor).querySelectorAll<HTMLAnchorElement>('.story-link')];
    expect(links.map((link) => link.textContent!.trim())).toEqual([
      'Read about Simple Agenda',
      'Read about Family Hub',
      'Read about Team & To-dos',
      'Read about Year on the Wall',
      'Read about Small Card, Big Picture',
      'Read about Compact Phone Agenda',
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

    expect(pagesOf(shownConfig(editor))).toMatchObject({
      title: 'Our Week',
      view: 'grid',
      weather_entity: 'weather.home',
      time_grid: { weather: { position: 'date' } },
      grid_options: { columns: 'full', rows: 'auto' },
      profiles: STORY_PROFILES,
    });
    expect(reports).toEqual([]);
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
    expect(pagesOf(shownConfig(editor))).toMatchObject({ title: 'Hall', profiles: STORY_PROFILES });

    await click(editor, '[data-quick-setup-next]');
    await changeField(editor, 'quick_setup:show_toolbar', true);
    expect(pagesOf(shownConfig(editor))).toMatchObject({ toolbar: { show: true } });

    await click(editor, '[data-quick-setup-next]');
    await changeField(editor, 'quick_setup:weather_entity', 'weather.home');
    // A story without a forecast of its own shows it in the layout it starts in.
    expect(pagesOf(shownConfig(editor))).toMatchObject({
      weather_entity: 'weather.home',
      list: { weather: { position: 'date' } },
    });
    expect(pagesOf(shownConfig(editor))).not.toHaveProperty('weather');

    await click(editor, '[data-quick-setup-next]');
    await changeField(editor, 'quick_setup:event_details', true);
    expect(pagesOf(shownConfig(editor))).toMatchObject({
      toolbar: { show: true },
      tap_action: { action: 'expand' },
    });
    // Yes to event details is the default, so Now & Next's Nothing goes and no line replaces it.
    expect(pagesOf(shownConfig(editor))).not.toHaveProperty('event_tap_action');
    expect(pagesOf(shownConfig(editor))).not.toHaveProperty('day_tap_action');
  });

  it('holds after Apply what it sent, before any echo comes back', async () => {
    // Picked Ben first: the profiles keep their order, so Anna's entries still come first. Apply
    // adopts the working form of the very payload it sends, so the two cannot drift apart.
    const { editor, reports } = await mount(OPENING, false);
    await click(editor, '[data-quick-setup-open]');
    await click(editor, '[data-story="now_and_next"]');
    await click(editor, '[data-quick-setup-next]');
    await changeField(editor, 'quick_setup:card_calendars', ['calendar.ben', 'calendar.anna']);
    while (root(editor).querySelector('[data-quick-setup-next]') !== null) {
      await click(editor, '[data-quick-setup-next]');
    }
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
    expect(lastConfig(editor)).toBeUndefined();
    expect(pagesOf(shownConfig(editor))).toEqual(OPENING);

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
    while (root(again).querySelector('[data-quick-setup-next]') !== null) {
      await press(again, '[data-quick-setup-next]');
    }
    await press(again, '[data-quick-setup-apply]');
    expect(step(again)).toBeUndefined();
    expect(lastYaml(again) ?? made).toEqual(made);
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
    while (root(again).querySelector('[data-quick-setup-next]') !== null) {
      await press(again, '[data-quick-setup-next]');
    }
    await press(again, '[data-quick-setup-apply]');
    expect(step(again)).toBeUndefined();
    expect(root(again).querySelector('[data-quick-setup-open]')).toBeNull();
    expect(root(again).activeElement).toBe(
      root(again).querySelector('[data-focus="search-clear"]'),
    );
  });

  it('takes Escape right after a story is picked, though the press focused nothing, as Safari’s', async () => {
    const { editor } = await mount();
    await click(editor, '[data-quick-setup-open]');
    document.body.appendChild(document.createElement('button')).focus();
    root(editor).querySelector<HTMLElement>('[data-story="family_hub"]')!.click();
    await editor.updateComplete;
    await editor.updateComplete;
    const active = root(editor).activeElement;
    expect(active?.matches('.quick-setup-title')).toBe(true);

    active!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }),
    );
    await editor.updateComplete;
    expect(step(editor)).toBeUndefined();

    // Focus the press did leave in the editor stays where it is.
    await click(editor, '[data-quick-setup-open]');
    const next = root(editor).querySelector<HTMLElement>('[data-quick-setup-cancel]')!;
    next.focus();
    await click(editor, '[data-story="now_and_next"]');
    await editor.updateComplete;
    expect(root(editor).activeElement).toBe(next);
  });

  it('applies, and the next unrelated edit keeps every line the story wrote', async () => {
    const { editor, reports } = await mount();
    await click(editor, '[data-quick-setup-open]');
    await click(editor, '[data-story="family_hub"]');
    await click(editor, '[data-quick-setup-next]');
    while (root(editor).querySelector('[data-quick-setup-next]') !== null) {
      await click(editor, '[data-quick-setup-next]');
    }
    expect(step(editor)).toBe('review');
    expect(reviewRows(editor)).toEqual([
      'Example: Family Hub',
      'People & Shared Spaces: calendar.anna: calendar.anna; calendar.ben: calendar.ben',
      'Wide Cards: Grid · Several Days',
      'Narrow Cards: Same as Wide Cards',
      'Layout Switcher offers: Agenda, Grid, Month, and Year',
      // Every layout the switcher offers, with its own days: a week here is not a week in List.
      // Grid names its hours, on the card's clock: it draws nothing entirely outside them.
      'Layouts: Grid · 7 days · 7:00 AM–10:00 PM; List · 3 days; Day Cards · 7 days; Month; Year',
      'Title: Our Week',
      // Show Toolbar turns on more than the switcher.
      'Toolbar: Date Navigation, Search, Add Event, Layout Switcher, Mode Button, Calendar Filter, Reset, and Refresh',
      'Now & Next: On',
      'Weather: weather.home',
      'Pressing an Event: Show Event Details',
      'Pressing a Day: Open Day',
      'Return to Start: None',
    ]);
    // Each under the page it is changed on later.
    expect(reviewPlaces(editor)).toEqual([
      ': Example',
      'Profiles: People & Shared Spaces',
      'Opening & Switching › Start & Layout Switcher: Wide Cards, Narrow Cards, Layout Switcher offers',
      'Layouts › How It Opens: Layouts',
      'Whole Card › Card & Header: Title, Toolbar, Now & Next',
      'Whole Card › Events, Weather & Language: Weather',
      'Whole Card › Taps & Refresh: Pressing an Event, Pressing a Day, Return to Start',
    ]);
    // Everything else it writes, folded: what the example brings beside the answers.
    const others = '[data-quick-setup-folded="others"]';
    expect(root(editor).querySelector(`${others} > summary`)!.textContent!.trim()).toBe(
      'Everything Else Apply Writes (20)',
    );
    expect(reviewPlaces(editor, others)).toEqual([
      'Whole Card › Card & Header: Calendar Filter',
      'Layouts › Layout Defaults › How It Opens: Days To Show',
      'Layouts › Layout Defaults › Which Events: Filter Duplicates, Shared Event Color',
      'Layouts › Layout Defaults › Size & Spacing: Event Gap',
      // Under a layout, only one of its modes is named beside a setting.
      'Layouts › Agenda › How It Opens: Calendar Lanes, Days To Show in List',
      'Layouts › Agenda › Size & Spacing: When Lanes Don’t Fit, Down To, Event Spacing in Day Cards',
      'Layouts › Agenda › Event Appearance: Event Background Opacity, Show Location in Day Cards',
      'Layouts › Agenda › Weather: Show The Forecast',
      'Layouts › Agenda › Which Events: Show Past Events in Day Cards, Past Event Opacity in Day Cards',
      'Layouts › Grid › How It Opens: First Hour, Last Hour',
      'Layouts › Grid › Size & Spacing: Height Per Hour',
      'Layouts › Grid › Weather: Show The Forecast',
      'Layouts › Month › How It Opens: Opens In',
    ]);
    // Nothing on the Hub opens full size, so the review says nothing of it.
    expect(hints(editor)).toEqual(['Grid leaves out events entirely outside its hours.']);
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

    const previewed = shownConfig(editor);
    const yaml = root(editor).querySelector('.quick-setup-yaml')!.textContent!;
    expect(reports).toEqual([]);
    await click(editor, '[data-quick-setup-apply]');
    // What the card showed, in one write, and what the review spelled out.
    expect(reports).toEqual([previewed]);
    expect(parse(yaml)).toEqual(reports[0]);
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
      while (root(editor).querySelector('[data-quick-setup-next]') !== null) {
        await click(editor, '[data-quick-setup-next]');
      }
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
    while (root(editor).querySelector('[data-quick-setup-next]') !== null) {
      await click(editor, '[data-quick-setup-next]');
    }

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
    while (root(editor).querySelector('[data-quick-setup-next]') !== null) {
      await click(editor, '[data-quick-setup-next]');
    }

    // A tap opens full size, on the home's 24-hour clock.
    expect(reviewRows(editor).filter((row) => /^(Layout|Full Size)/.test(row))).toEqual([
      'Layout: List · 3 days',
      'Full Size: Grid · 7 days · 7:00–22:00',
    ]);

    // The Family Hub's card opens nothing full size, and the review says nothing of it.
    for (let i = 0; i < 5; i++) await click(editor, '[data-quick-setup-back]');
    await click(editor, '[data-story="family_hub"]');
    while (root(editor).querySelector('[data-quick-setup-next]') !== null) {
      await click(editor, '[data-quick-setup-next]');
    }
    expect(reviewRows(editor).some((row) => row.startsWith('Full Size'))).toBe(false);
    expect(hints(editor)).toEqual(['Grid leaves out events entirely outside its hours.']);

    // A List card that opens nothing has neither note.
    for (let i = 0; i < 6; i++) await click(editor, '[data-quick-setup-back]');
    await click(editor, '[data-story="now_and_next"]');
    while (root(editor).querySelector('[data-quick-setup-next]') !== null) {
      await click(editor, '[data-quick-setup-next]');
    }
    expect(hints(editor)).toEqual([]);
  });

  it('lays each example out as one row, its link beside it, over the shared option style', async () => {
    // `.wizard-option` stacks its contents and comes later in the stylesheet, so an example's row
    // has to win on specificity, or its link drops onto a line of its own.
    const { editor } = await mount();
    await click(editor, '[data-quick-setup-open]');
    const rows = [...root(editor).querySelectorAll<HTMLElement>('.story-option')];
    expect(rows).toHaveLength(8);
    for (const row of rows) expect(getComputedStyle(row).flexDirection).toBe('row');
  });

  it('words a replaced setting as its control does, never as true or false', async () => {
    // `filter_duplicates: true` is a dropdown's older value; the review names the option it means.
    const { editor } = await mount({ ...OPENING, filter_duplicates: true });
    await click(editor, '[data-quick-setup-open]');
    await click(editor, '[data-story="simple_agenda"]');
    while (root(editor).querySelector('[data-quick-setup-next]') !== null) {
      await click(editor, '[data-quick-setup-next]');
    }
    const items = [...root(editor).querySelectorAll('[data-quick-setup-replaced] li')].map((item) =>
      item.textContent!.replace(/\s+/g, ' ').trim(),
    );
    expect(items).toContain('Filter Duplicates: Same title, start, end and location → Off');
    expect(items.join('|')).not.toMatch(/\b(true|false)\b/);
  });

  it('lists every setting Apply replaces, none of them folded', async () => {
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
    while (root(editor).querySelector('[data-quick-setup-next]') !== null) {
      await click(editor, '[data-quick-setup-next]');
    }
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
      'Day Spacing: 12px → 10px',
      'Event Font Size: 16px → 14px',
      'Show Countdown: On → Off',
      'Show Past Events in List: On → Off',
    ]);
    expect(root(editor).querySelector('[data-quick-setup-replaced] button')).toBeNull();
    // Simple Agenda keeps the title the card has: the user's, which Apply does not replace.
    expect(items().join('|')).not.toContain('Title');
  });

  it('names what applies where Apply leaves no line: in one mode, and by another setting', async () => {
    const { editor } = await mount({
      type: 'custom:calendar-card-pro',
      config_version: Config.CURRENT_CONFIG_VERSION,
      profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
      weekend_day_color: '#ff0000',
      agenda: { day_cards: { event_spacing: '9px' } },
      month: { event_font_size: '20px' },
      overlay: { day_spacing: '30px' },
    });
    await click(editor, '[data-quick-setup-open]');
    await click(editor, '[data-story="simple_agenda"]');
    while (root(editor).querySelector('[data-quick-setup-next]') !== null) {
      await click(editor, '[data-quick-setup-next]');
    }
    const items = [...root(editor).querySelectorAll('[data-quick-setup-replaced] li')].map((item) =>
      item.textContent!.trim(),
    );
    expect(items).toEqual([
      'Weekend Day Number Color: #ff0000 → Same as Day Number Color',
      'Event Spacing in Day Cards: 9px → 4px',
      'Event Font Size in Month: 20px → 14px',
      // What full size follows is the card, which no field of its own words.
      'Day Spacing, at full size: 30px → Default',
    ]);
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
    while (root(editor).querySelector('[data-quick-setup-next]') !== null) {
      await click(editor, '[data-quick-setup-next]');
    }
    const items = [...root(editor).querySelectorAll('[data-quick-setup-replaced] li')].map((item) =>
      item.textContent!.trim(),
    );

    // Whole-card settings first, then those every layout shares, as Stored Settings groups.
    expect(items).toEqual([
      'Starting Layout: Grid → Agenda',
      'Day Tap Action: Add Event → Same as Card Tap Action, Else Open Day',
      'Show Empty Days: Off → Default',
      'Filter Duplicates: Same title, start, end and location → Off',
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
    while (root(editor).querySelector('[data-quick-setup-next]') !== null) {
      await click(editor, '[data-quick-setup-next]');
    }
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

  it('marks its progress and the example picked, and asks step 5 with Home Assistant’s own switch', async () => {
    const { editor } = await mount();
    await click(editor, '[data-quick-setup-open]');
    const progress = (): string[] =>
      [...root(editor).querySelectorAll('.quick-setup-progress > li')].map(
        (each) => `${each.textContent!.trim()}:${each.className}`,
      );
    expect(progress()).toEqual([
      'Starting Point:current',
      'Title & Calendars:',
      'Layouts & Toolbar:',
      'Weather:',
      'Taps:',
      'Review:',
    ]);
    expect(root(editor).querySelectorAll('.story-option.checked')).toHaveLength(0);

    await click(editor, '[data-story="now_and_next"]');
    const picked = [...root(editor).querySelectorAll('.story-option.checked [data-story]')];
    expect(picked.map((each) => each.getAttribute('data-story'))).toEqual(['now_and_next']);

    for (let i = 0; i < 4; i++) await click(editor, '[data-quick-setup-next]');
    expect(step(editor)).toBe('taps');
    expect(progress().map((each) => each.split(':')[1])).toEqual([
      'done',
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
    ).toEqual([['boolean']]);
  });

  it('draws exactly the forms subforms.ts declares for it, and Narrow Start’s', async () => {
    // The i18n gate reads Quick Setup's strings through `chassisSubforms`, so a form drawn here
    // and not declared there would escape it.
    const drawn = new Set<string>();
    // One story asks for calendars alone, the other who uses the card, two of whom share one here.
    for (const story of ['simple_agenda', 'family_hub']) {
      const { editor } = await mount({
        config_version: Config.CURRENT_CONFIG_VERSION,
        profiles: ['anna', 'ben'].map((id) => ({ id, calendars: ['calendar.shifts'] })),
      });
      await click(editor, '[data-quick-setup-open]');
      await click(editor, `[data-story="${story}"]`);
      while (root(editor).querySelector('[data-quick-setup-next]') !== null) {
        await click(editor, '[data-quick-setup-next]');
        // What a narrow card opens in is asked with its own page's fields, under their own strings.
        for (const form of formsOf(editor, CHASSIS)) {
          if (form.schema[0].name !== 'view') drawn.add(JSON.stringify(form.schema));
        }
      }
      editor.remove();
    }

    expect([...drawn].sort()).toEqual(
      chassisSubforms()
        .filter((subform) => subform.path.join('.') === 'quick_setup')
        .map((subform) => JSON.stringify(subform.schema))
        .sort(),
    );
  });

  it('asks what a wide and a narrow card open in, and which layouts the switcher offers', async () => {
    const { editor } = await mount();
    await click(editor, '[data-quick-setup-open]');
    await click(editor, '[data-story="family_hub"]');
    for (let i = 0; i < 2; i++) await click(editor, '[data-quick-setup-next]');
    expect(step(editor)).toBe('layouts');

    expect(choices(editor, '[role="radiogroup"]')).toEqual([
      '○ Agenda',
      '✓ Grid',
      '○ Month',
      '○ Year',
    ]);
    const mode = '[data-qualifies="quick-setup-mode"]';
    expect(choices(editor, mode)).toEqual(['○ Day', '✓ Several Days']);
    const offers = '[data-qualifies="card:toolbar.view_switcher"]';
    expect(choices(editor, offers)).toEqual([
      '✓ Agenda',
      '✓ Grid, Starting Layout',
      '✓ Month',
      '✓ Year',
    ]);

    // Another start asks for its own modes, and the switcher keeps it.
    await click(editor, '[role="radiogroup"] [value="agenda"]');
    // The Hub's List runs in columns, until the plain one is picked.
    const starts = (picked: string) =>
      ['List', 'List in Columns', 'Day Cards', 'Summary'].map(
        (each) => `${each === picked ? '✓' : '○'} ${each}`,
      );
    expect(choices(editor, mode)).toEqual(starts('List in Columns'));
    await click(editor, `${mode} [value="list"]`);
    expect(choices(editor, mode)).toEqual(starts('List'));
    expect(shownConfig(editor)).not.toHaveProperty('agenda.list.columns');
    await click(editor, `${mode} [value="list_columns"]`);
    expect(choices(editor, mode)).toEqual(starts('List in Columns'));
    expect(shownConfig(editor)).toMatchObject({ agenda: { list: { columns: 'auto' } } });
    await click(editor, `${mode} [value="day_cards"]`);
    await click(editor, `${offers} [value="year"]`);
    expect(choices(editor, offers)).toEqual([
      '✓ Agenda, Starting Layout',
      '✓ Grid',
      '✓ Month',
      '○ Year',
    ]);
    expect(shownConfig(editor)).toMatchObject({
      agenda: { mode: 'day_cards' },
      views: ['agenda', 'time_grid', 'month'],
    });

    // Without a toolbar there is no switcher to ask about.
    await changeField(editor, 'quick_setup:show_toolbar', false);
    expect(root(editor).querySelector(offers)).toBeNull();
  });

  it('previews the start last answered, and says which it is', async () => {
    const { editor } = await mount();
    // As beside a card in Home Assistant's dialog.
    Object.defineProperty(editor, '_canPick', { value: true });
    await click(editor, '[data-quick-setup-open]');
    await click(editor, '[data-story="family_hub"]');
    for (let i = 0; i < 2; i++) await click(editor, '[data-quick-setup-next]');
    const want = () =>
      Profiles.toNested(
        (
          editor as unknown as { _previewedScope(): { config: Record<string, unknown> } }
        )._previewedScope().config,
      );
    expect(want()).not.toHaveProperty('narrow');
    const shows = () =>
      [...root(editor).querySelectorAll('.quick-setup .mode-choice')].map(
        (each) =>
          `${each.getAttribute('aria-pressed') === 'true' ? '✓' : '○'} ${each.textContent!.trim()}`,
      );
    expect(shows()).toEqual([]);
    expect(root(editor).querySelector('.scope-preview')?.textContent?.trim()).toBe(
      'Preview shows what wide and narrow cards open in',
    );

    // Drawn as the wide start is, whatever the preview's width and the card's own line.
    await changeField(editor, 'quick_setup:view', 'month');
    expect(want()).toMatchObject({ view: 'month' });
    expect(want()).not.toHaveProperty('narrow');
    expect(shows()).toEqual(['○ Wide Cards', '✓ Narrow Cards']);
    // How narrow is said above it, and asked on its own page alone.
    expect(formsOf(editor, CHASSIS)[0].schema.map(({ name }) => name)).toEqual(['view', 'mode']);
    // In dropdowns, where its own page has a list of radios.
    expect(
      formsOf(editor, CHASSIS)[0].schema.map((field) =>
        JSON.stringify(field).includes('"mode":"dropdown"'),
      ),
    ).toEqual([true, true]);
    await changeField(editor, 'quick_setup:mode', 'day_list');
    expect(want()).toMatchObject({ view: 'month', month: { mode: 'day_list' } });

    await click(editor, '[role="radiogroup"] [value="agenda"]');
    expect(want()).not.toHaveProperty('view');
    expect(want()).not.toHaveProperty('narrow');
    expect(shows()).toEqual(['✓ Wide Cards', '○ Narrow Cards']);
    // The switch changes the preview alone, and another step leaves it as it is.
    await click(editor, '[data-focus="mode:narrow"]');
    expect(want()).toMatchObject({ view: 'month', month: { mode: 'day_list' } });
    await click(editor, '[data-quick-setup-next]');
    expect(shows()).toEqual(['○ Wide Cards', '✓ Narrow Cards']);
    await click(editor, '[data-quick-setup-back]');
    while (root(editor).querySelector('[data-quick-setup-next]') !== null) {
      await click(editor, '[data-quick-setup-next]');
    }
    expect(reviewRows(editor)).toContain('Narrow Cards: Month · Day List');
    await click(editor, '[data-quick-setup-apply]');
    expect(lastYaml(editor)).toMatchObject({ narrow: { view: 'month', mode: 'day_list' } });
  });

  it('puts focus on a step’s heading, wherever the keyboard pressed Next, Back or Escape', async () => {
    const { editor } = await mount();
    const heading = () => root(editor).activeElement?.matches('.quick-setup-title');
    const go = async (selector: string) => {
      root(editor).querySelector<HTMLElement>(selector)!.focus();
      await click(editor, selector);
      await editor.updateComplete;
    };
    await go('[data-quick-setup-open]');
    expect(heading()).toBe(true);
    await go('[data-story="family_hub"]');
    await go('[data-quick-setup-next]');
    expect([step(editor), heading()]).toEqual(['people', true]);
    await go('[data-quick-setup-next]');
    expect([step(editor), heading()]).toEqual(['layouts', true]);
    await go('[data-quick-setup-back]');
    expect([step(editor), heading()]).toEqual(['people', true]);
    root(editor).activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }),
    );
    await editor.updateComplete;
    await editor.updateComplete;
    expect([step(editor), heading()]).toEqual(['story', true]);
  });

  it('reviews only the layouts someone can get to, and says that a year has no forecast', async () => {
    const { editor } = await mount();
    await click(editor, '[data-quick-setup-open]');
    await click(editor, '[data-story="simple_agenda"]');
    for (let i = 0; i < 2; i++) await click(editor, '[data-quick-setup-next]');
    await click(editor, '[role="radiogroup"] [value="year"]');
    await click(editor, '[data-quick-setup-next]');
    await changeField(editor, 'quick_setup:weather_entity', 'weather.home');
    const hints = () =>
      [...root(editor).querySelectorAll('.quick-setup .hint')].map((each) =>
        each.textContent!.replace(/\s+/g, ' ').trim(),
      );
    const alone = 'Year draws no forecast, and this card shows no other layout.';
    expect(hints()).toContain(alone);
    for (let i = 0; i < 2; i++) await click(editor, '[data-quick-setup-next]');
    expect(hints()).toContain(alone);
    expect(reviewRows(editor)).toContain('Layout: Year');
    expect(shownConfig(editor)).toMatchObject({ view: 'year', weather_entity: 'weather.home' });
    expect(JSON.stringify(shownConfig(editor))).not.toContain('position');

    // With a toolbar the switcher leads to the other layouts, and the first of them shows it.
    for (let i = 0; i < 3; i++) await click(editor, '[data-quick-setup-back]');
    await changeField(editor, 'quick_setup:show_toolbar', true);
    while (root(editor).querySelector('[data-quick-setup-next]') !== null) {
      await click(editor, '[data-quick-setup-next]');
    }
    expect(hints()).toContain('Year draws no forecast; other layouts do.');
    expect(shownConfig(editor)).toMatchObject({
      agenda: { list: { weather: { position: 'date' } } },
    });
    expect(reviewRows(editor)).toContain('Layout Switcher offers: Agenda, Grid, Month, and Year');
  });

  it('reviews Grid by the mode it opens in, and names what the switcher offers', async () => {
    const { editor } = await mount();
    await click(editor, '[data-quick-setup-open]');
    await click(editor, '[data-story="family_hub"]');
    for (let i = 0; i < 2; i++) await click(editor, '[data-quick-setup-next]');
    await click(editor, '[data-qualifies="quick-setup-mode"] [value="day"]');
    await click(editor, '[data-qualifies="card:toolbar.view_switcher"] [value="month"]');
    while (root(editor).querySelector('[data-quick-setup-next]') !== null) {
      await click(editor, '[data-quick-setup-next]');
    }
    const rows = reviewRows(editor);
    expect(rows.find((row) => row.startsWith('Layouts:'))).toMatch(/^Layouts: Grid · Day · 7:00/);
    expect(rows).toContain('Layout Switcher offers: Agenda, Grid, and Year');
  });

  it('counts To-do among what the switcher offers, beside a single layout too', async () => {
    const { editor } = await mount({
      type: 'custom:calendar-card-pro',
      config_version: Config.CURRENT_CONFIG_VERSION,
      profiles: [{ id: 'anna', calendars: ['calendar.anna'], todo_lists: ['todo.chores'] }],
      views: ['time_grid', 'month', 'todos'],
    });
    await click(editor, '[data-quick-setup-open]');
    await click(editor, '[data-story="family_hub"]');
    for (let i = 0; i < 2; i++) await click(editor, '[data-quick-setup-next]');
    const offers = '[data-qualifies="card:toolbar.view_switcher"]';
    for (const layout of ['agenda', 'month', 'year']) {
      await click(editor, `${offers} [value="${layout}"]`);
    }
    expect(shownConfig(editor).views).toEqual(['time_grid', 'todos']);
    while (root(editor).querySelector('[data-quick-setup-next]') !== null) {
      await click(editor, '[data-quick-setup-next]');
    }
    const rows = reviewRows(editor);
    expect(rows).toContain('Layout Switcher offers: Grid and To-do');
    expect(rows.find((row) => row.startsWith('Toolbar:'))).toContain('Layout Switcher');
  });

  it('says what the example’s toolbar holds, and that calendars come next', async () => {
    const { editor } = await mount({ type: 'custom:calendar-card-pro' });
    await click(editor, '[data-quick-setup-open]');
    expect(root(editor).querySelector('.quick-setup-note:not(.quick-setup-missing)')).toBeNull();
    await click(editor, '[data-story="small_card_big_picture"]');
    expect(root(editor).querySelector('.quick-setup-note')?.textContent).toContain(
      'The next step asks for your calendars.',
    );
    await click(editor, '[data-quick-setup-next]');
    await changeField(editor, 'quick_setup:card_calendars', ['calendar.anna']);
    await click(editor, '[data-quick-setup-next]');
    const form = formsOf(editor, CHASSIS).find(({ schema }) => schema[0].name === 'show_toolbar')!;
    expect(form.computeHelper!(form.schema[0])).toBe(
      'In this example: Date Navigation, Layout Switcher, Mode Button, and Open Full Size.',
    );
  });

  it('asks a shared screen when it goes back, and names no device for anyone', async () => {
    const { editor } = await mount();
    await click(editor, '[data-quick-setup-open]');
    await click(editor, '[data-story="simple_agenda"]');
    const steps = () => root(editor).querySelectorAll('.quick-setup-progress > li').length;
    expect(steps()).toBe(6);
    await click(editor, '[data-story="family_hub"]');
    expect(steps()).toBe(7);
    for (let i = 0; i < 3; i++) await click(editor, '[data-quick-setup-next]');
    expect(step(editor)).toBe('shared');
    const devices = '[aria-label="Which Devices Go Back?"]';
    expect(root(editor).querySelector(devices)).toBeNull();

    // With nothing to fall back to, minutes the card can't go by hold the step.
    const next = () => root(editor).querySelector<HTMLButtonElement>('[data-quick-setup-next]')!;
    await changeField(editor, 'quick_setup:return_after', 1.5);
    expect(next().disabled).toBe(true);
    await changeField(editor, 'quick_setup:return_after', 5);
    expect(next().disabled).toBe(false);
    expect(choices(editor, devices)).toEqual(['○ Every Device', '○ Only the Ones You Name']);
    expect(shownConfig(editor)).toMatchObject({ now_next: true, idle_return: { minutes: 5 } });
    await click(editor, `${devices} [value="all"]`);
    expect(shownConfig(editor).idle_return).toEqual({ minutes: 5, devices: 'all' });
    const returns = async () => {
      while (root(editor).querySelector('[data-quick-setup-next]') !== null) {
        await click(editor, '[data-quick-setup-next]');
      }
      const row = reviewRows(editor).find((each) => each.startsWith('Return to Start'));
      return row?.replace(/\s+/g, ' ');
    };
    expect(await returns()).toBe(
      'Return to Start: After 5 minutes without a touch: View, Date, and Filter; On every device',
    );

    for (let i = 0; i < 3; i++) await click(editor, '[data-quick-setup-back]');
    await click(editor, `${devices} [value="named"]`);
    expect(shownConfig(editor).idle_return).toEqual({ minutes: 5 });
    expect(root(editor).querySelector(devices)!.textContent).toContain(
      'You name them by Home Assistant user or screen size, after Apply: on Taps & Refresh under On Which Devices. Until then no device goes back.',
    );
    // What the card can't go by is said, and leaves the last it could.
    await changeField(editor, 'quick_setup:return_after', 1.5);
    const note = () => root(editor).querySelector('.quick-setup-note')?.textContent!.trim();
    expect(note()).toBe('Whole minutes only, at least 1. The card stays at 5.');
    expect(shownConfig(editor).idle_return).toEqual({ minutes: 5 });
    await changeField(editor, 'quick_setup:return_after', 5);
    expect(note()).toBeUndefined();
    await changeField(editor, 'quick_setup:say_now_next', false);
    await changeField(editor, 'quick_setup:lock_lanes', true);
    expect(await returns()).toContain('Nothing goes back yet: no device is named');
    expect(shownConfig(editor)).not.toHaveProperty('now_next');
    expect(shownConfig(editor)).toMatchObject({ time_grid: { lanes_switch: false } });
  });

  it('asks a year how the screen hangs, which months and which calendars', async () => {
    const { editor } = await mount();
    await click(editor, '[data-quick-setup-open]');
    await click(editor, '[data-story="year_on_the_wall"]');
    for (let i = 0; i < 2; i++) await click(editor, '[data-quick-setup-next]');
    const hangs = '[aria-label="How Does the Screen Hang?"]';
    expect(choices(editor, hangs)).toEqual(['✓ Across', '○ Upright']);
    expect(root(editor).querySelector('[data-qualifies="quick-setup-mode"]')).toBeNull();
    const calendars = '[data-qualifies="quick-setup-year-calendars"]';
    expect(choices(editor, calendars)).toEqual(['✓ calendar.anna', '✓ calendar.ben']);

    await click(editor, `${hangs} [value="month_columns"]`);
    await click(editor, '[data-qualifies="quick-setup-first-month"] [value="january"]');
    await click(editor, `${calendars} [value="calendar.ben"]`);
    expect(choices(editor, calendars)[0]).toContain('The last one stays');
    expect(shownConfig(editor)).toMatchObject({
      view: 'year',
      year: {
        mode: 'month_columns',
        month_columns: { months: 12 },
        start_month: 'january',
        sources: ['calendar.anna'],
      },
    });
    await click(editor, '[data-quick-setup-next]');
    // Nothing of days on the step of the shared screen: a year draws none.
    expect(formsOf(editor, CHASSIS).map(({ schema }) => schema[0].name)).toEqual(['return_after']);
    while (root(editor).querySelector('[data-quick-setup-next]') !== null) {
      await click(editor, '[data-quick-setup-next]');
    }
    const rows = reviewRows(editor);
    expect(rows).toContain('Wide Cards: Year · Month Columns');
    expect(rows).toContain('Which Twelve Months?: Calendar year, January to December');
    expect(rows).toContain('Calendars in Year: calendar.anna');

    const layouts = () => reviewRows(editor).find((row) => row.startsWith('Layouts: '));
    expect(layouts()).toMatch(/^Layouts: Year;/);

    // Hung across, the review says that all of it is in view, in words and not as a path.
    for (let i = 0; i < 4; i++) await click(editor, '[data-quick-setup-back]');
    await click(editor, `${hangs} [value="planner"]`);
    expect(shownConfig(editor)).toMatchObject({ year: { planner: { scroll: 'off' } } });
    while (root(editor).querySelector('[data-quick-setup-next]') !== null) {
      await click(editor, '[data-quick-setup-next]');
    }
    expect(layouts()).toMatch(/^Layouts: Year · All twelve months in view;/);
    expect(
      root(editor).querySelector('[data-quick-setup-folded="others"]')?.textContent ?? '',
    ).not.toMatch(/scroll/i);

    // Another example that opens in a year asks for its calendars alone.
    for (let i = 0; i < 6; i++) await click(editor, '[data-quick-setup-back]');
    await click(editor, '[data-story="simple_agenda"]');
    for (let i = 0; i < 2; i++) await click(editor, '[data-quick-setup-next]');
    expect(root(editor).querySelector(calendars)).toBeNull();
    await click(editor, '[role="radiogroup"] [value="year"]');
    expect(root(editor).querySelector(calendars)).not.toBeNull();
    expect(root(editor).querySelector(hangs)).toBeNull();
    expect(root(editor).querySelector('[data-qualifies="quick-setup-first-month"]')).toBeNull();
  });

  it('says in the review what a press on the card and a hold on an event do', async () => {
    const { editor } = await mount();
    await click(editor, '[data-quick-setup-open]');
    await click(editor, '[data-story="now_and_next"]');
    while (root(editor).querySelector('[data-quick-setup-next]') !== null) {
      await click(editor, '[data-quick-setup-next]');
    }
    const rows = reviewRows(editor);
    expect(rows).toContain('Pressing the Card: Toggle Compact/Expanded View');
    expect(rows).toContain('Pressing an Event: None');
    expect(rows).toContain('Holding an Event: Show Event Details');
  });

  it('starts each step at its top, wherever Next was pressed', async () => {
    const { editor } = await mount();
    const shown: string[] = [];
    const keepInView = vi.spyOn(Focus, 'keepInView').mockImplementation((_editor, element) => {
      shown.push(`${step(editor)}: ${element.className}`);
    });
    await click(editor, '[data-quick-setup-open]');
    await click(editor, '[data-story="family_hub"]');
    await click(editor, '[data-quick-setup-next]');
    await click(editor, '[data-quick-setup-next]');
    // A pick on a step leaves the page where it is.
    await click(editor, '[role="radiogroup"] [value="agenda"]');
    while (root(editor).querySelector('[data-quick-setup-next]') !== null) {
      await click(editor, '[data-quick-setup-next]');
    }
    await click(editor, '[data-quick-setup-apply]');
    await editor.updateComplete;
    keepInView.mockRestore();
    expect(shown).toEqual([
      'story: quick-setup wizard',
      'people: quick-setup wizard',
      'layouts: quick-setup wizard',
      'shared: quick-setup wizard',
      'weather: quick-setup wizard',
      'taps: quick-setup wizard',
      'review: quick-setup wizard',
      // And the overview, where the line saying what Apply did stands.
      'undefined: card-config',
    ]);
  });

  it('asks what a press on a day does, with the example’s own tap where it has one', async () => {
    const { editor } = await mount();
    await click(editor, '[data-quick-setup-open]');
    await click(editor, '[data-story="simple_agenda"]');
    for (let i = 0; i < 4; i++) await click(editor, '[data-quick-setup-next]');
    expect(step(editor)).toBe('taps');
    const day = '[role="radiogroup"]';
    expect(choices(editor, day)).toEqual([
      '○ Open Day',
      '○ Open Day Panel',
      '○ Add Event',
      '✓ Same as Pressing the Card',
    ]);
    expect(root(editor).querySelector(`${day} .checked .story-detail`)!.textContent).toBe(
      'Opens the card full size.',
    );

    await click(editor, `${day} [value="open-day"]`);
    expect(shownConfig(editor)).toMatchObject({ day_tap_action: { action: 'open-day' } });
    await click(editor, '[data-quick-setup-next]');
    expect(reviewRows(editor)).toContain('Pressing a Day: Open Day');
  });

  it('closes, restoring nothing, when the YAML changes underneath it', async () => {
    const { editor, reports } = await mount(OPENING, false);
    await click(editor, '[data-quick-setup-open]');
    await click(editor, '[data-story="family_hub"]');

    editor.setConfig({ ...OPENING, title: 'Edited in YAML' });
    await editor.updateComplete;

    expect(step(editor)).toBeUndefined();
    expect(reports).toEqual([]);
    // The panels come back closed, each mounting no form until it is opened.
    await openPanels(editor);
    expect(formsOf(editor, CARD)).not.toHaveLength(0);
  });

  it('keeps a title the user typed when the story changes', async () => {
    const { editor } = await mount({ ...OPENING, title: undefined });
    await click(editor, '[data-quick-setup-open]');
    await click(editor, '[data-story="family_hub"]');
    expect(shownConfig(editor).title).toBe('Family');

    await click(editor, '[data-story="birthdays_and_holidays"]');
    expect(shownConfig(editor).title).toBe('Coming Up');

    await click(editor, '[data-quick-setup-next]');
    await changeField(editor, 'quick_setup:card_title', 'Hall');
    await click(editor, '[data-quick-setup-back]');
    await click(editor, '[data-story="house_log"]');
    expect(shownConfig(editor).title).toBe('Hall');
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
  it('ends on the last of two stories picked in one turn, and applies it', async () => {
    const { editor, reports, current } = await mountLikeHomeAssistant();
    await click(editor, '[data-quick-setup-open]');
    root(editor).querySelector<HTMLButtonElement>('[data-story="family_hub"]')!.click();
    root(editor).querySelector<HTMLButtonElement>('[data-story="now_and_next"]')!.click();
    await editor.updateComplete;
    await new Promise((resolve) => setTimeout(resolve, 0));
    await editor.updateComplete;

    expect(reports).toEqual([]);
    expect(step(editor)).toBe('story');

    while (root(editor).querySelector('[data-quick-setup-next]') !== null) {
      await click(editor, '[data-quick-setup-next]');
    }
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

  it('cancels back to the card as it was in the turn two stories were picked', async () => {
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
