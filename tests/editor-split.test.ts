/**
 * Split This Calendar: when it refuses and why, what it writes, and the task on
 * an entry's page that writes it.
 *
 * What it promises about the card, that every event lands in exactly one part, is proven through
 * the card's own pipeline in `split-membership.dst.test.ts`; what its review names, in
 * `editor-split-review.test.ts`. Here: every refusal, including an event type inherited from the
 * card, an own compact budget, an own allowlist and an unreadable pattern (refused by words,
 * allowed by type); the blocklist merge; the Match Against lock; the two parts in the entry's place,
 * All-Day first, with their labels and colors; one undo step; and the preview the card is shown on
 * the way, which Cancel and Escape take back. Mounted alone, the editor finds no preview beside it
 * and sends each preview to Home Assistant; beside the card's preview it draws them on the card
 * and writes nothing until Split (`editor-preview-host.test.ts`).
 */

import { afterEach, describe, expect, it } from 'vitest';

import '../src/calendar-card-pro';
import {
  entryAction,
  fakeHass,
  goEntry,
  goOverview,
  keysOf,
  lastConfig,
  mountEditor,
  openEntryMenu,
  reportsOf,
  storedEntries,
} from './helpers/editor-host';
import * as Config from '../src/config/config';
import type * as Types from '../src/config/types';
import { freeSwatch } from '../src/rendering/editor/colors';
import { toNested } from '../src/rendering/editor/profiles';
import { refusals, splitEntry, splitInList } from '../src/rendering/editor/split';
import { getEntityAccentColorWithOpacity } from '../src/utils/events';
import * as Zone from '../src/utils/zone';
import { createZoneEngine } from '../src/zone/engine';

afterEach(() => document.body.replaceChildren());

const card = (options: Partial<Types.Config> = {}): Types.Config =>
  ({ ...Config.DEFAULT_CONFIG, ...options }) as Types.Config;

describe('when Split refuses', () => {
  it('refuses nothing for an entry that keeps every event', () => {
    expect(refusals({ entity: 'calendar.ben' }, card())).toEqual({});
    expect(refusals('calendar.ben', card())).toEqual({});
  });

  it('refuses All-Day vs. With a Time for an entry that keeps one type, its own or the card’s', () => {
    expect(refusals({ entity: 'calendar.ben', event_type: 'all_day' }, card()).type).toBe(
      'split.refused.all_day',
    );
    expect(refusals({ entity: 'calendar.ben', event_type: 'timed' }, card()).type).toBe(
      'split.refused.timed',
    );
    expect(refusals({ entity: 'calendar.ben' }, card({ event_type: 'all_day' })).type).toBe(
      'split.refused.all_day_card',
    );
    expect(refusals({ entity: 'calendar.ben' }, card({ event_type: 'timed' })).type).toBe(
      'split.refused.timed_card',
    );
    // Its own `all` keeps every event whatever the card says, as `resolveEventType` reads it.
    expect(
      refusals({ entity: 'calendar.ben', event_type: 'all' }, card({ event_type: 'timed' })).type,
    ).toBeUndefined();
  });

  it('refuses By Words for an entry with its own allowlist, and allows it by type', () => {
    const refused = refusals({ entity: 'calendar.family', allowlist: 'School' }, card());

    expect(refused).toEqual({ words: 'split.refused.words' });
  });

  it('refuses By Words for a pattern the card cannot read, and allows it by type', () => {
    expect(refusals({ entity: 'calendar.family', blocklist: '[' }, card())).toEqual({
      pattern: 'split.refused.blocklist',
    });
    expect(refusals({ entity: 'calendar.family', allowlist: '(' }, card())).toEqual({
      pattern: 'split.refused.allowlist',
      words: 'split.refused.words',
    });
  });

  it('refuses both for an entry with its own Compact Events to Show, as the card reads it', () => {
    expect(refusals({ entity: 'calendar.ben', compact_events_to_show: 3 }, card()).budget).toBe(
      'split.refused.budget',
    );
    expect(refusals({ entity: 'calendar.ben', compact_events_to_show: 0 }, card()).budget).toBe(
      'split.refused.budget',
    );
    // A value the card discards is no budget of its own.
    const discarded = { entity: 'calendar.ben', compact_events_to_show: 'many' };
    expect(refusals(discarded as unknown as Types.EntityConfig, card()).budget).toBeUndefined();
  });

  it('holds Match Against to the field the entry’s own blocklist looks in', () => {
    expect(
      refusals({ entity: 'calendar.ben', blocklist: 'Field', filter_field: 'location' }, card())
        .field,
    ).toBe('location');
    expect(refusals({ entity: 'calendar.ben', blocklist: 'Soccer' }, card()).field).toBe('title');
    expect(refusals({ entity: 'calendar.ben', filter_field: 'location' }, card()).field).toBe(
      undefined,
    );
  });

  it('holds Match Words to how the entry’s own blocklist matches', () => {
    expect(
      refusals({ entity: 'calendar.ben', blocklist: 'T', filter_match: 'start' }, card()).match,
    ).toBe('start');
    expect(refusals({ entity: 'calendar.ben', blocklist: 'Soccer' }, card()).match).toBe(
      'anywhere',
    );
    expect(
      refusals({ entity: 'calendar.ben', filter_match: 'whole_words' }, card()).match,
    ).toBeUndefined();
  });

  it('reads a list in the entry’s Match Words, where the `u` flag refuses what `i` alone takes', () => {
    // `\-` compiles anywhere and not under the flag the whole-word modes add.
    expect(
      refusals({ entity: 'calendar.ben', blocklist: 'A\\-B' }, card()).pattern,
    ).toBeUndefined();
    expect(
      refusals({ entity: 'calendar.ben', blocklist: 'A\\-B', filter_match: 'whole_words' }, card())
        .pattern,
    ).toBe('split.refused.blocklist');
  });
});

describe('what Split writes', () => {
  const ben: Types.EntityConfig = {
    entity: 'calendar.ben',
    name: 'Ben',
    label: '⚽',
    accent_color: 'var(--blue-color)',
    days_of_week: 'weekdays',
    visibility: [
      { condition: 'user', users: ['anna'] },
    ] as unknown as Types.EntityConfig['visibility'],
  };

  it('writes the all-day part first, each keeping every other option', () => {
    const [allDay, timed] = splitEntry(ben, { kind: 'type' }, [
      ben,
      { ...ben, label: '🏃', accent_color: 'var(--teal-color)' },
    ]);

    expect(allDay).toEqual({ ...ben, event_type: 'all_day' });
    expect(timed).toEqual({
      ...ben,
      event_type: 'timed',
      label: '🏃',
      accent_color: 'var(--teal-color)',
    });
    // Copies, not one array shared by both parts and the original.
    expect(allDay.visibility).not.toBe(ben.visibility);
    expect(allDay.visibility).not.toBe(timed.visibility);
  });

  it('writes the words as one part’s allowlist and the other’s blocklist', () => {
    const [worded, other] = splitEntry(
      { entity: 'calendar.ben', filter_field: 'description' },
      { kind: 'words', terms: [' Training ', 'C++'], field: 'location' },
    );

    expect(worded).toEqual({
      entity: 'calendar.ben',
      allowlist: 'Training|C\\+\\+',
      filter_field: 'location',
    });
    expect(other).toEqual({
      entity: 'calendar.ben',
      blocklist: 'Training|C\\+\\+',
      filter_field: 'location',
    });

    // Matched against the title, the field is left to its default on both.
    const [titled] = splitEntry(
      { entity: 'calendar.ben', filter_field: 'description' },
      { kind: 'words', terms: ['Training'], field: 'title' },
    );
    expect(titled).toEqual({ entity: 'calendar.ben', allowlist: 'Training' });
  });

  it('writes how the words match on both parts, and nothing for anywhere', () => {
    const [worded, other] = splitEntry(
      { entity: 'calendar.ben' },
      { kind: 'words', terms: ['T'], field: 'title', match: 'start' },
    );
    expect(worded).toEqual({ entity: 'calendar.ben', allowlist: 'T', filter_match: 'start' });
    expect(other).toEqual({ entity: 'calendar.ben', blocklist: 'T', filter_match: 'start' });

    // The split's own choice governs both parts' lists, so an entry's other mode does not stay.
    const anywhere = splitEntry(
      { entity: 'calendar.ben', filter_match: 'whole_words' },
      { kind: 'words', terms: ['T'], field: 'title', match: 'anywhere' },
    );
    expect(anywhere).toEqual([
      { entity: 'calendar.ben', allowlist: 'T' },
      { entity: 'calendar.ben', blocklist: 'T' },
    ]);
  });

  it('joins the words to a blocklist the entry has, and keeps it beside the allowlist', () => {
    const [worded, other] = splitEntry(
      { entity: 'calendar.ben', blocklist: 'Soccer' },
      { kind: 'words', terms: ['Training'], field: 'title' },
    );

    expect(worded).toEqual({ entity: 'calendar.ben', blocklist: 'Soccer', allowlist: 'Training' });
    expect(other).toEqual({ entity: 'calendar.ben', blocklist: 'Soccer|Training' });
    expect(
      splitEntry(
        { entity: 'calendar.ben', blocklist: '^Bin' },
        { kind: 'words', terms: ['Training'], field: 'title' },
      )[1].blocklist,
    ).toBe('^Bin|Training');
  });

  it('takes a part’s label off where it is cleared, and its color where it follows the card', () => {
    const [first, second] = splitEntry(ben, { kind: 'type' }, [
      { ...ben, label: undefined, label_type: 'none', accent_color: undefined },
      { ...ben, accent_color: undefined },
    ]);

    expect(first.label).toBeUndefined();
    expect(first.accent_color).toBeUndefined();
    expect(second.label).toBe('⚽');
    expect(second.accent_color).toBeUndefined();
  });

  it('keeps an authored empty label and its type unless that part changes it', () => {
    const entry = {
      entity: 'calendar.ben',
      label: [],
      label_type: 'none',
    } satisfies Types.EntityConfig;
    const [kept, edited] = splitEntry(entry, { kind: 'type' }, [
      entry,
      { ...entry, label: 'mdi:run', label_type: 'text' },
    ]);
    expect(kept).toMatchObject({ label: [], label_type: 'none' });
    expect(edited).toMatchObject({ label: 'mdi:run', label_type: 'text' });
  });

  it('puts the parts in the entry’s place, part 2 right after it under a new key', () => {
    const pair = splitEntry(ben, { kind: 'type' });
    const state = {
      entities: ['calendar.anna', ben, 'calendar.leo', { entity: 'calendar.ben' }],
      keys: [1, 2, 3, 4],
    };

    expect(splitInList(state, 1, pair, 9)).toEqual({
      entities: ['calendar.anna', pair[0], pair[1], { entity: 'calendar.ben' }, 'calendar.leo'],
      keys: [1, 2, 9, 4, 3],
    });
  });
});

type Editor = Awaited<ReturnType<typeof mountEditor>>;

const STATES = {
  'calendar.ben': {
    entity_id: 'calendar.ben',
    state: 'off',
    attributes: { friendly_name: 'Ben', icon: 'mdi:calendar' },
  },
  'calendar.anna': {
    entity_id: 'calendar.anna',
    state: 'off',
    attributes: { friendly_name: 'Anna' },
  },
  'person.anna': {
    entity_id: 'person.anna',
    state: 'home',
    attributes: { friendly_name: 'Anna', entity_picture: '/local/anna.png' },
  },
};

/** Ben's upcoming events, as Home Assistant's REST answer gives them, around the moment now. */
function upcoming(): Types.CalendarEventData[] {
  const now = new Date();
  const day = (offset: number): string => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  };
  const at = (offset: number, hour: number): string =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, hour).toISOString();
  return [
    { summary: 'Soccer Tournament', start: { date: day(1) }, end: { date: day(2) } },
    { summary: 'Dentist', start: { dateTime: at(1, 16) }, end: { dateTime: at(1, 17) } },
    { summary: 'Soccer Training', start: { dateTime: at(2, 17) }, end: { dateTime: at(2, 18) } },
  ];
}

/**
 * A calendar entry as its profile stores it: the entry's own color is the child's `color`, and its
 * event color the child's `event_color` (DESIGN §1).
 *
 * @param entry - The entry, in the entry's spelling
 * @returns The child
 */
function asChild(entry: Types.EntityConfig): Record<string, unknown> {
  const { accent_color: own, color: events, ...rest } = entry as unknown as Record<string, unknown>;
  return {
    ...rest,
    ...(own === undefined ? {} : { color: own }),
    ...(events === undefined ? {} : { event_color: events }),
  };
}

/** The calendars a configuration the editor reported holds, in the entry's spelling. */
const written = (editor: Editor): unknown[] => storedEntries(lastConfig(editor));

/**
 * The editor on a card with Ben and Anna, each a profile of their own, on Ben's calendar's page.
 *
 * @param ben - Ben's entry
 * @param options - The card's own options, and a REST answer
 * @returns The editor and the REST requests it made
 */
async function onBensPage(
  ben: Types.EntityConfig = { entity: 'calendar.ben', accent_color: 'var(--blue-color)' },
  options: {
    card?: Record<string, unknown>;
    callApi?: (method: string, path: string) => unknown;
  } = {},
): Promise<{ editor: Editor; paths: string[] }> {
  const paths: string[] = [];
  const editor = await mountEditor(
    {
      config_version: Config.CURRENT_CONFIG_VERSION,
      profiles: [
        { id: 'ben', calendars: [asChild(ben)] },
        { id: 'anna', calendars: ['calendar.anna'] },
      ],
      ...options.card,
    },
    {
      hass: fakeHass({
        states: STATES,
        callApi: async (method: string, path: string) => {
          paths.push(path);
          return options.callApi ? options.callApi(method, path) : upcoming();
        },
      }),
    },
  );
  await goEntry(editor, keysOf(editor, 'entry')[0]);
  return { editor, paths };
}

const root = (editor: Editor): ShadowRoot => editor.shadowRoot!;

/** Presses a control by its `data-focus` key, and waits for the render. */
async function press(editor: Editor, focus: string): Promise<void> {
  const control = root(editor).querySelector<HTMLElement>(`[data-focus="${focus}"]`);
  if (control === null) throw new Error(`No control "${focus}"`);
  control.click();
  await editor.updateComplete;
}

/** Waits for the review's read to answer and the step to draw it. */
async function settle(editor: Editor): Promise<void> {
  for (let turn = 0; turn < 5; turn++) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await editor.updateComplete;
  }
}

const task = (editor: Editor): HTMLElement | null =>
  root(editor).querySelector<HTMLElement>('.split-task');

const text = (element: Element | null | undefined): string =>
  (element?.textContent ?? '').replace(/\s+/g, ' ').trim();

function splitLabelForm(editor: Editor, part: 0 | 1) {
  return root(editor).querySelector(`[data-split-label="${part}"]`) as HTMLElement & {
    data: Record<string, unknown>;
    schema: Array<{ name: string; selector: unknown }>;
  };
}

async function changeSplitLabel(editor: Editor, part: 0 | 1, change: Record<string, unknown>) {
  const form = splitLabelForm(editor, part);
  form.dispatchEvent(
    new CustomEvent('value-changed', { detail: { value: { ...form.data, ...change } } }),
  );
  await editor.updateComplete;
}

describe('Split This Calendar on an entry’s page', () => {
  it('opens the icon picker for an icon label and applies its two drafts as one Undo step', async () => {
    if (!customElements.get('ha-icon'))
      customElements.define('ha-icon', class extends HTMLElement {});
    const original = { entity: 'calendar.ben', label: 'mdi:swim' } as const;
    const { editor } = await onBensPage(original);
    await press(editor, 'split-row');
    await press(editor, 'split-next');
    const read = () => written(editor) as Types.EntityConfig[];
    expect(
      splitLabelForm(editor, 0).schema.find((field) => field.name === 'label')?.selector,
    ).toEqual({ icon: {} });

    await changeSplitLabel(editor, 1, { label_type: 'image' });
    expect(splitLabelForm(editor, 1).data.label).toBeUndefined();
    await changeSplitLabel(editor, 1, { label_image_source: 'person' });
    expect(
      splitLabelForm(editor, 1).schema.find((field) => field.name === 'label')?.selector,
    ).toEqual({ entity: { filter: { domain: 'person' } } });
    expect(splitLabelForm(editor, 0).data).toMatchObject({ label_type: 'icon', label: 'mdi:swim' });
    await changeSplitLabel(editor, 1, { label: 'person.anna' });
    expect(
      root(editor)
        .querySelectorAll('.split-part-head')[1]
        .querySelector('img')
        ?.getAttribute('src'),
    ).toBe('/local/anna.png');
    await changeSplitLabel(editor, 0, { label: 'mdi:run' });
    await changeSplitLabel(editor, 0, { label_icon_source: 'home_assistant' });
    expect(splitLabelForm(editor, 0).schema.some((field) => field.name === 'label')).toBe(false);
    expect(
      root(editor).querySelector<HTMLElement & { icon: string }>('.split-part-head ha-icon')?.icon,
    ).toBe('mdi:calendar');
    await changeSplitLabel(editor, 0, { label_icon_source: 'custom' });
    expect(splitLabelForm(editor, 0).data.label).toBe('mdi:calendar');
    await changeSplitLabel(editor, 0, { label_icon_source: 'home_assistant' });
    expect(keysOf(editor, 'entry')).toHaveLength(2);
    await press(editor, 'split-next');
    await settle(editor);
    await press(editor, 'split-apply');
    expect(read()[0]).toMatchObject({ label: 'home-assistant', event_type: 'all_day' });
    expect(read()[1]).toMatchObject({ label: 'person.anna', event_type: 'timed' });
    expect(read()[0]).not.toHaveProperty('label_type');
    expect(read()[1]).not.toHaveProperty('label_type');
    await press(editor, 'split-undo');
    expect(read()[0]).toEqual(original);
  });

  it('keeps ordered parts and raw paths editable, and Cancel restores the original exactly', async () => {
    const label = [{ tag: 'Work' }, '  ⚽  ', 'mdi:swim', '/local/shield.png', 'home-assistant'];
    const { editor } = await onBensPage({ entity: 'calendar.ben', label });
    await press(editor, 'split-row');
    await press(editor, 'split-next');
    expect(splitLabelForm(editor, 1).data).toMatchObject({
      label_type: 'parts',
      label: ['[Work]', ...label.slice(1)],
    });
    await changeSplitLabel(editor, 0, { label: ['[Work]', '[Home]', '⚽', 'mdi:run'] });
    await changeSplitLabel(editor, 1, { label_type: 'text' });
    await changeSplitLabel(editor, 1, { label: '/local/anna.png' });
    const read = () => written(editor) as Types.EntityConfig[];
    expect(read()[0].label).toEqual([{ tag: 'Work' }, { tag: 'Home' }, '⚽', 'mdi:run']);
    expect(read()[1].label).toBe('/local/anna.png');
    expect(read()[1].label_type).toBe('text');
    await changeSplitLabel(editor, 1, { label: '' });
    expect(read()[1]).not.toHaveProperty('label');
    await press(editor, 'split-close');
    expect(written(editor)).toEqual([{ entity: 'calendar.ben', label }, 'calendar.anna']);
  });

  it('uses the calendar types, including explicit Text, Tag and None, with their cleanup', async () => {
    const original = {
      entity: 'calendar.ben',
      label: 'mdi:swim',
      label_type: 'text',
      label_icon_color: 'red',
      label_image_size: '2em',
    } as const;
    const { editor } = await onBensPage(original);
    await press(editor, 'split-row');
    await press(editor, 'split-next');
    const read = () => written(editor) as Types.EntityConfig[];
    expect(splitLabelForm(editor, 0).data).toMatchObject({ label_type: 'text', label: 'mdi:swim' });
    expect(
      splitLabelForm(editor, 0).schema.find((field) => field.name === 'label_type')?.selector,
    ).toMatchObject({
      select: {
        options: ['none', 'text', 'tag', 'icon', 'image', 'parts'].map((value) =>
          expect.objectContaining({ value }),
        ),
      },
    });
    expect(root(editor).querySelector('.split-part-head .cal-badge')?.textContent?.trim()).toBe(
      'mdi:swim',
    );
    await changeSplitLabel(editor, 0, { label_type: 'tag' });
    await changeSplitLabel(editor, 0, { label: 'Home' });
    expect(read()[0]).toMatchObject({ label: 'Home', label_type: 'tag' });
    expect(read()[0]).not.toHaveProperty('label_icon_color');
    expect(read()[0]).not.toHaveProperty('label_image_size');
    expect(read()[1]).toMatchObject(original);
    await changeSplitLabel(editor, 0, { label_type: 'none' });
    expect(splitLabelForm(editor, 0).schema.map((field) => field.name)).toEqual(['label_type']);
    expect(
      root(editor).querySelectorAll('.split-part-head')[0].querySelector('.cal-badge'),
    ).toBeNull();
    expect(read()[0]).not.toHaveProperty('label');
  });

  it('keeps the second edit from a split label form before the next render', async () => {
    const { editor } = await onBensPage({ entity: 'calendar.ben', label: '⚽' });
    await press(editor, 'split-row');
    await press(editor, 'split-next');
    const one = changeSplitLabel(editor, 0, { label: 'person.anna' });
    const two = changeSplitLabel(editor, 0, { label: '⚽' });
    await Promise.all([one, two]);
    expect((written(editor)[0] as Types.EntityConfig).label).toBe('⚽');
  });

  it.each([
    { label_type: 'tag', label: 'Work' },
    { label_type: 'none', label: [{ tag: 'Work' }, '⚽'] },
  ] as const)(
    'opens an authored $label_type without changing it',
    async ({ label_type, label }) => {
      const original = {
        entity: 'calendar.ben',
        label_type,
        label: typeof label === 'string' ? label : [...label],
      };
      const { editor } = await onBensPage(original);
      await press(editor, 'split-row');
      await press(editor, 'split-next');
      expect(splitLabelForm(editor, 0).data.label_type).toBe(label_type);
      expect(splitLabelForm(editor, 0).schema.some((field) => field.name === 'label')).toBe(
        label_type === 'tag',
      );
      expect(written(editor)[0]).toMatchObject(original);
      expect(written(editor)[1]).toMatchObject(original);
    },
  );

  it.each([
    {
      name: 'Anna',
      from: [
        { id: 'ben', calendars: ['calendar.ben'] },
        { id: 'anna', calendars: ['calendar.anna'] },
      ],
      switchSource: false,
    },
    {
      name: 'Ben',
      from: [{ id: 'ben', calendars: [{ entity: 'calendar.ben', color: 'var(--blue-color)' }] }],
      switchSource: true,
    },
  ])(
    'uses the color the split draft gives Automatic for $name',
    async ({ name, from, switchSource }) => {
      const { editor } = await onBensPage(undefined, { card: { profiles: from } });
      const entity = `calendar.${name.toLowerCase()}`;
      if (!switchSource) await goEntry(editor, keysOf(editor, 'entry')[1]);
      await press(editor, 'split-row');
      await press(editor, 'split-next');
      const first = root(editor).querySelector<HTMLElement>('.split-part')!;
      if (switchSource) {
        first.querySelector<HTMLButtonElement>('.color-toggle')!.click();
        await editor.updateComplete;
        first.querySelector<HTMLInputElement>('[data-color-row="follow-card"] input')!.click();
        await editor.updateComplete;
      }

      const asDrawn = () => {
        const card = document.createElement('calendar-card-pro-dev');
        card.setConfig(lastConfig(editor)! as unknown as Types.Config);
        return getEntityAccentColorWithOpacity(entity, card.config);
      };
      const expected = asDrawn();
      expect(expected).toBe(
        switchSource ? Config.DEFAULT_CONFIG.accent_color : 'var(--deep-purple-color)',
      );
      expect(
        first
          .querySelector<HTMLElement>('.color-toggle .color-dot')
          ?.style.getPropertyValue('--dot')
          .trim(),
      ).toBe(expected);
      const headDot = () =>
        root(editor)
          .querySelector<HTMLElement>('.split-part-head .cal-dot')
          ?.style.getPropertyValue('--cal-dot');
      expect(headDot()).toBe(expected);
      await press(editor, 'split-next');
      expect(headDot()).toBe(expected);
      await settle(editor);
      await press(editor, 'split-apply');
      expect(asDrawn()).toBe(expected);
      const saved = written(editor) as Array<string | Types.EntityConfig>;
      expect(
        saved.find((entry) => typeof entry !== 'string' && entry.entity === entity),
      ).not.toHaveProperty('accent_color');
    },
  );

  it.each([
    { profileColor: '#5b6abf', inherited: '#5b6abf' },
    { profileColor: undefined, inherited: '#17354d' },
  ])(
    'preview and review follow Ben’s profile with color $profileColor',
    async ({ profileColor, inherited }) => {
      const { editor } = await onBensPage(undefined, {
        card: {
          accent_color: '#17354d',
          profiles: [{ id: 'ben', name: 'Ben', color: profileColor, calendars: ['calendar.ben'] }],
        },
      });
      const headDots = () =>
        [...root(editor).querySelectorAll<HTMLElement>('.split-part-head .cal-dot')].map((dot) =>
          dot.style.getPropertyValue('--cal-dot'),
        );
      await press(editor, 'split-row');
      await press(editor, 'split-next');

      const first = root(editor).querySelector<HTMLElement>('.split-part .color-toggle')!;
      expect(text(first.querySelector('.color-value'))).toBe('Same as Ben');
      expect(
        first.querySelector<HTMLElement>('.color-dot')?.style.getPropertyValue('--dot').trim(),
      ).toBe(inherited);
      const [, free] = written(editor) as Types.EntityConfig[];
      expect(free.accent_color).toMatch(/^var\(--.+-color\)$/);
      expect(headDots()).toEqual([inherited, free.accent_color]);

      first.click();
      await editor.updateComplete;
      const row = root(editor).querySelector('[data-color-row="follow-card"]')!;
      expect(text(row.querySelector('.color-row-label'))).toBe('Same as Ben');
      expect(row.querySelector('input')).toHaveProperty('checked', true);
      await press(editor, 'split-next');
      await settle(editor);
      expect(headDots()).toEqual([inherited, free.accent_color]);
      await press(editor, 'split-apply');
      expect(written(editor)).toEqual([
        { entity: 'calendar.ben', event_type: 'all_day' },
        { entity: 'calendar.ben', event_type: 'timed', accent_color: free.accent_color },
      ]);
    },
  );

  it('opens from the row under Which Events and as the first item of its row’s ⋮', async () => {
    const { editor } = await onBensPage();

    expect(
      root(editor)
        .querySelector('[data-heading="page.which_events"] .split-row')
        ?.getAttribute('aria-label'),
    ).toBe('Split This Calendar: Ben');
    // On its profile's page, the row's ⋮ offers it first (A34), and opens it on the entry's page.
    const ben = Number(root(editor).querySelector('.entry-page')!.getAttribute('data-entry-key'));
    await openEntryMenu(editor, ben);
    const first = root(editor).querySelector('.strip button');
    expect(first?.getAttribute('data-focus')).toBe(`strip:child:entry:${ben}:split`);
    // Starting with the words it shows, so a speech user can say them (WCAG 2.5.3).
    expect(first?.textContent?.trim()).toBe('Split This Calendar');
    expect(first?.getAttribute('aria-label')).toBe('Split This Calendar: Ben');

    await press(editor, `strip:child:entry:${ben}:split`);
    expect(root(editor).querySelector('.entry-page')?.getAttribute('data-entry-key')).toBe(
      String(ben),
    );
    expect(task(editor)?.getAttribute('role')).toBe('group');
    expect(task(editor)?.getAttribute('aria-label')).toBe('Split This Calendar');
    expect(root(editor).querySelector('.split-steps')?.getAttribute('aria-label')).toBe(
      'Step 1 of 3',
    );
    expect(text(root(editor).querySelector('.split-title'))).toBe('Split Ben');
    expect(root(editor).activeElement?.classList.contains('split-title')).toBe(true);
    // The row gives way to the task it opened.
    expect(root(editor).querySelector('.split-row')).toBeNull();
  });

  it('keeps its heading on every step and names the step in the line the heading reads', async () => {
    const { editor } = await onBensPage();
    await press(editor, 'split-row');
    const described = (): string => {
      const title = root(editor).querySelector('.split-title')!;
      const id = title.getAttribute('aria-describedby')!;
      return text(root(editor).querySelector(`#${id}`));
    };
    const progress = (): Array<[string, string | null]> =>
      [...root(editor).querySelectorAll('.split-steps > li')].map((step) => [
        step.className,
        step.getAttribute('aria-current'),
      ]);
    const names = [...root(editor).querySelectorAll('.split-steps > li')].map(text);

    expect(names).toEqual(['How', 'Colors', 'Review']);
    for (const [step, next] of [
      ['How', 'split-next'],
      ['Colors', 'split-next'],
      ['Review', undefined],
    ] as const) {
      const at = names.indexOf(step);
      expect(text(root(editor).querySelector('.split-title'))).toBe('Split Ben');
      expect(root(editor).activeElement?.classList.contains('split-title')).toBe(true);
      expect(described()).toBe(`Step ${at + 1} of 3 · ${step}`);
      expect(progress()).toEqual(
        names.map((_, each) =>
          each < at ? ['done', null] : each === at ? ['current', 'step'] : ['', null],
        ),
      );
      if (next) {
        await press(editor, next);
        await settle(editor);
      }
    }
  });

  // First the row, then the fields the entry stores under Which Events.
  it('draws its row first under Which Events, above the fields stored there', async () => {
    const { editor } = await onBensPage({
      entity: 'calendar.ben',
      blocklist: 'Dentist',
      event_type: 'timed',
    });
    const heading = root(editor).querySelector('[data-heading="page.which_events"]')!;
    const row = heading.querySelector('.split-row')!;
    const fields = [...heading.querySelectorAll('[data-field]')];
    expect(fields.length).toBeGreaterThan(0);
    for (const field of fields) {
      expect(row.compareDocumentPosition(field) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });

  it('splits All-Day vs. With a Time in one undo step, previewing both parts on the way', async () => {
    const { editor, paths } = await onBensPage();
    const [benKey, annaKey] = keysOf(editor, 'entry');
    await press(editor, 'split-row');
    const reported = (): number => (lastConfig(editor) === undefined ? 1 : written(editor).length);

    // How: All-Day vs. With a Time is chosen; nothing is sent yet.
    expect(
      root(editor).querySelector<HTMLInputElement>('[data-focus="split-how:type"]')?.checked,
    ).toBe(true);
    expect(lastConfig(editor)).toBeUndefined();

    // Colors: the card previews both parts, while the editor keeps the one entry.
    await press(editor, 'split-next');
    const preview = written(editor) as Types.EntityConfig[];
    expect(preview.map((each) => (typeof each === 'string' ? each : each.event_type))).toEqual([
      'all_day',
      'timed',
      'calendar.anna',
    ]);
    expect(preview[0].accent_color).toBe('var(--blue-color)');
    const free = freeSwatch(
      [{ entity: 'calendar.ben', accent_color: 'var(--blue-color)' }],
      card(),
    );
    expect(preview[1].accent_color).toBe(free);
    expect(keysOf(editor, 'entry')).toEqual([benKey, annaKey]);
    expect(text(task(editor))).toContain("Ben's color now.".replace(/'/g, '’'));
    expect(text(task(editor))).toContain('Not used by another calendar on this card.');

    // An echo of the preview changes nothing in the editor.
    editor.setConfig(lastConfig(editor) as unknown as Types.Config);
    await editor.updateComplete;
    expect(keysOf(editor, 'entry')).toEqual([benKey, annaKey]);
    expect(task(editor)).not.toBeNull();

    // Review: Ben's events, read over the card's REST path, under the part that keeps each.
    await press(editor, 'split-next');
    await settle(editor);
    expect(paths.some((path) => path.startsWith('calendars/calendar.ben?start='))).toBe(true);
    const cards = [...root(editor).querySelectorAll('.split-part')].map(text);
    expect(cards[0]).toContain('Ben · All-day events');
    expect(cards[0]).toContain('Only all-day events · Blue');
    expect(cards[0]).toContain('Days Ahead: 3 · Events: 1');
    expect(cards[0]).toContain('· Soccer Tournament');
    expect(cards[1]).toContain('Events: 2');
    // In the card's own clock: Home Assistant here names no 24-hour preference.
    expect(cards[1]).toContain('· 4:00 PM · Dentist');
    expect(text(task(editor))).toContain(
      'Every event Ben shows now lands in exactly one part: none shows twice, none goes missing.',
    );

    await press(editor, 'split-apply');
    expect(written(editor)).toEqual([preview[0], preview[1], 'calendar.anna']);
    // Both parts under Ben's profile, Anna's untouched.
    expect(lastConfig(editor)!.profiles).toEqual([
      { id: 'ben', calendars: [asChild(preview[0]), asChild(preview[1])] },
      { id: 'anna', calendars: ['calendar.anna'] },
    ]);
    const keys = keysOf(editor, 'entry');
    expect(keys[0]).toBe(benKey);
    expect(keys[2]).toBe(annaKey);
    expect(task(editor)).toBeNull();
    const panel = root(editor).querySelector('.split-done');
    expect(text(panel)).toContain('Split Ben into 2 entries. This page now edits the first.');
    expect(root(editor).activeElement).toBe(panel);
    expect([...panel!.querySelectorAll('.tag')].map(text)).toEqual(['New', 'New']);

    // One step back, to the one entry.
    await press(editor, 'split-undo');
    expect(written(editor)).toEqual([
      { entity: 'calendar.ben', accent_color: 'var(--blue-color)' },
      'calendar.anna',
    ]);
    expect(reported()).toBe(2);
    expect(root(editor).querySelector('.split-done')).toBeNull();
  });

  it('lists the two entries on their profile’s page, tagged New', async () => {
    const { editor } = await onBensPage();
    await press(editor, 'split-row');
    await press(editor, 'split-next');
    await press(editor, 'split-next');
    await press(editor, 'split-apply');
    await goOverview(editor);
    await press(editor, 'profile-row:ben');

    // Both are Ben's profile's calendars now, listed on its page.
    const page = root(editor).querySelector('[data-page="profile:ben"]')!;
    expect(page.querySelectorAll('.cal-row')).toHaveLength(2);
    const tagged = [...page.querySelectorAll('.cal-row')]
      .filter((row) => row.querySelector('.tag') !== null)
      .map((row) => text(row.querySelector('.cal-title')));
    // Each row stands alone on the page, so it names its calendar.
    expect(tagged).toEqual([
      'Ben, entry 1, All-day events New',
      'Ben, entry 2, Events with a time New',
    ]);
  });

  it('splits by words over the entry’s own blocklist, Match Against held to its field', async () => {
    const { editor } = await onBensPage({
      entity: 'calendar.ben',
      blocklist: 'Field',
      filter_field: 'location',
    });
    await press(editor, 'split-row');
    const words = root(editor).querySelector<HTMLInputElement>('[data-focus="split-how:words"]')!;
    words.checked = true;
    words.dispatchEvent(new Event('change'));
    await editor.updateComplete;
    const form = root(editor).querySelector<HTMLElement & { data: Record<string, unknown> }>(
      'ha-form.split-words',
    )!;
    expect(form.data).toEqual({ filter_field: 'location', filter_match: 'anywhere', words: [''] });
    // The field is shown as held, not as a choice that is then ignored.
    expect(matchAgainst(form).disabled).toBe(true);
    expect(
      root(editor).querySelector<HTMLButtonElement>('[data-focus="split-next"]')?.disabled,
    ).toBe(true);

    // A change of field is not taken: the blocklist looks in Location.
    form.dispatchEvent(
      new CustomEvent('value-changed', {
        detail: { value: { filter_field: 'title', words: ['Lake'] } },
      }),
    );
    await editor.updateComplete;
    await press(editor, 'split-next');
    await press(editor, 'split-next');
    await settle(editor);
    expect(text(task(editor))).toContain(
      'Writes Only Show Events Containing: Lake, matching the location',
    );
    expect(text(task(editor))).toContain(
      'Writes Hide Events Containing: Lake, matching the location',
    );

    await press(editor, 'split-apply');
    expect(written(editor).slice(0, 2)).toEqual([
      { entity: 'calendar.ben', blocklist: 'Field', filter_field: 'location', allowlist: 'Lake' },
      expect.objectContaining({ blocklist: 'Field|Lake', filter_field: 'location' }),
    ]);
  });

  it('splits by whole words at the start, and says so before it writes', async () => {
    const { editor } = await onBensPage();
    await press(editor, 'split-row');
    const words = root(editor).querySelector<HTMLInputElement>('[data-focus="split-how:words"]')!;
    words.checked = true;
    words.dispatchEvent(new Event('change'));
    await editor.updateComplete;
    const form = root(editor).querySelector<HTMLElement>('ha-form.split-words')!;
    expect(matchWords(form).disabled).toBe(false);
    form.dispatchEvent(
      new CustomEvent('value-changed', {
        detail: { value: { filter_field: 'title', filter_match: 'start', words: ['T'] } },
      }),
    );
    await editor.updateComplete;
    await press(editor, 'split-next');
    await press(editor, 'split-next');
    await settle(editor);
    expect(text(task(editor))).toContain('Event title contains T, as whole words at the start');
    expect(text(task(editor))).toContain(
      'Writes Only Show Events Containing: T, matching the event title, Match Words: As whole words at the start',
    );

    await press(editor, 'split-apply');
    expect(written(editor).slice(0, 2)).toEqual([
      expect.objectContaining({ allowlist: 'T', filter_match: 'start' }),
      expect.objectContaining({ blocklist: 'T', filter_match: 'start' }),
    ]);
  });

  it('holds Match Words to the entry’s blocklist, whatever the form sends', async () => {
    const { editor } = await onBensPage({
      entity: 'calendar.ben',
      blocklist: 'Field',
      filter_match: 'whole_words',
    });
    await press(editor, 'split-row');
    const words = root(editor).querySelector<HTMLInputElement>('[data-focus="split-how:words"]')!;
    words.checked = true;
    words.dispatchEvent(new Event('change'));
    await editor.updateComplete;
    const form = root(editor).querySelector<HTMLElement & { data: Record<string, unknown> }>(
      'ha-form.split-words',
    )!;
    expect(form.data.filter_match).toBe('whole_words');
    expect(matchWords(form).disabled).toBe(true);
    form.dispatchEvent(
      new CustomEvent('value-changed', {
        detail: { value: { filter_field: 'title', filter_match: 'anywhere', words: ['Lake'] } },
      }),
    );
    await editor.updateComplete;
    await press(editor, 'split-next');
    await press(editor, 'split-next');
    await settle(editor);
    await press(editor, 'split-apply');
    expect(written(editor).slice(0, 2)).toEqual([
      expect.objectContaining({ allowlist: 'Lake', filter_match: 'whole_words' }),
      expect.objectContaining({ blocklist: 'Field|Lake', filter_match: 'whole_words' }),
    ]);
  });

  it('leaves Match Against free where no blocklist holds it', async () => {
    const { editor } = await onBensPage();
    await press(editor, 'split-row');
    const words = root(editor).querySelector<HTMLInputElement>('[data-focus="split-how:words"]')!;
    words.checked = true;
    words.dispatchEvent(new Event('change'));
    await editor.updateComplete;
    const form = root(editor).querySelector<HTMLElement>('ha-form.split-words')!;

    expect(matchAgainst(form).disabled).toBe(false);
  });

  it('shows each part’s rule alone where the events cannot be read', async () => {
    const { editor } = await onBensPage(undefined, {
      callApi: () => Promise.reject(new Error('401')),
    });
    await press(editor, 'split-row');
    await press(editor, 'split-next');
    await press(editor, 'split-next');
    await settle(editor);

    const cards = [...root(editor).querySelectorAll('.split-part')].map(text);
    expect(cards[0]).toContain('Only all-day events');
    expect(cards[0]).toContain(
      'Ben’s upcoming events could not be read. The preview shows where they land.',
    );
    expect(cards[0]).not.toContain('Days Ahead');
  });

  it.each([
    ['Cancel', (editor: Editor) => press(editor, 'split-close')],
    [
      'Escape',
      async (editor: Editor) => {
        root(editor)
          .querySelector('.split-title')!
          .dispatchEvent(
            new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }),
          );
        await editor.updateComplete;
      },
    ],
  ])('takes the preview back on %s', async (_, close) => {
    const { editor } = await onBensPage();
    await press(editor, 'split-row');
    await press(editor, 'split-next');
    await press(editor, 'split-next');

    await close(editor);

    expect(task(editor)).toBeNull();
    expect(written(editor)).toEqual([
      { entity: 'calendar.ben', accent_color: 'var(--blue-color)' },
      'calendar.anna',
    ]);
    expect(root(editor).activeElement?.getAttribute('data-focus')).toBe('split-row');
  });

  it('writes the split on Apply after a genuine restore of an earlier preview was passed over', async () => {
    const { editor } = await onBensPage();
    await press(editor, 'split-row');
    await press(editor, 'split-next');
    const earlier = structuredClone(lastConfig(editor)!);
    // Back to How: the preview becomes the entry as it was, a later one.
    await press(editor, 'split-back');
    expect(reportsOf(editor).length).toBeGreaterThanOrEqual(2);

    // The earlier preview comes back: it reads as an echo, so the task stays as it is.
    editor.setConfig(structuredClone(earlier) as unknown as Types.Config);
    await editor.updateComplete;
    expect(task(editor)).not.toBeNull();

    await press(editor, 'split-next');
    await press(editor, 'split-next');
    await settle(editor);
    const before = reportsOf(editor).length;
    await press(editor, 'split-apply');

    const sent = reportsOf(editor);
    expect(sent.length).toBe(before + 1);
    expect(sent[sent.length - 1]).toEqual(earlier);
    expect(root(editor).querySelector('.split-done')).not.toBeNull();
  });

  it('ends on the card as it was when its preview and Cancel are both answered late, in order', async () => {
    const { editor } = await onBensPage();
    await press(editor, 'split-row');
    await press(editor, 'split-next');
    await press(editor, 'split-next');
    await press(editor, 'split-close');
    const sent = reportsOf(editor).map((config) => structuredClone(config));
    expect(sent.length).toBeGreaterThanOrEqual(2);

    for (const config of sent) {
      editor.setConfig(structuredClone(config) as unknown as Types.Config);
      await editor.updateComplete;
    }

    expect(
      storedEntries(
        toNested((editor as unknown as { _rawConfig: Record<string, unknown> })._rawConfig),
      ),
    ).toEqual([{ entity: 'calendar.ben', accent_color: 'var(--blue-color)' }, 'calendar.anna']);
  });

  it('is canceled by any other change, which then writes over the entry as it was', async () => {
    const { editor } = await onBensPage();
    await press(editor, 'split-row');
    await press(editor, 'split-next');

    // Any other change: here the calendar's Show Twice Here, from its row on its profile's page.
    const ben = Number(root(editor).querySelector('.entry-page')!.getAttribute('data-entry-key'));
    await entryAction(editor, ben, 'twice');

    expect(task(editor)).toBeNull();
    expect(written(editor)).toEqual([
      { entity: 'calendar.ben', accent_color: 'var(--blue-color)' },
      { entity: 'calendar.ben', accent_color: 'var(--blue-color)' },
      'calendar.anna',
    ]);
  });

  it('refuses with the reason and a way out, and keeps Next off for a budget', async () => {
    const { editor } = await onBensPage(
      { entity: 'calendar.ben', allowlist: 'School', compact_events_to_show: 2 },
      { card: { event_type: 'all_day' } },
    );
    await press(editor, 'split-row');

    const refused = [...root(editor).querySelectorAll('.split-refusal')].map(text);
    expect(refused).toEqual([
      expect.stringContaining(
        'Can’t split Ben: it has its own Compact Events to Show, which two entries would double.',
      ),
      expect.stringContaining(
        'it already shows only all-day events, following the card’s Event Type.',
      ),
      expect.stringContaining(
        'Can’t split Ben by words: it already shows only events containing “School”.',
      ),
    ]);
    for (const how of ['type', 'words']) {
      expect(
        root(editor).querySelector<HTMLInputElement>(`[data-focus="split-how:${how}"]`)?.disabled,
      ).toBe(true);
    }
    expect(
      root(editor).querySelector<HTMLButtonElement>('[data-focus="split-next"]')?.disabled,
    ).toBe(true);

    await press(editor, 'split-way:calendar:allowlist');
    expect(task(editor)).toBeNull();
    expect(root(editor).querySelector('.jump [data-field="calendar:allowlist"]')).not.toBeNull();
  });
});

describe('Split This Calendar in Stored Settings', () => {
  /** The audit's rows, by YAML path, with their group. */
  async function audit(editor: Editor): Promise<Record<string, string>> {
    await goOverview(editor);
    await press(editor, 'more:audit');
    return Object.fromEntries(
      [...root(editor).querySelectorAll<HTMLElement>('[data-audit]')].map((row) => [
        row.dataset.audit!,
        row.closest<HTMLElement>('.audit-group')!.dataset.heading!,
      ]),
    );
  }

  it('lists both parts after Split, as one undo step, and the one entry again after Undo', async () => {
    const { editor } = await onBensPage({ entity: 'calendar.ben', days_of_week: 'weekdays' });
    await press(editor, 'split-row');
    await press(editor, 'split-next');
    await press(editor, 'split-next');
    await press(editor, 'split-apply');
    const history = (editor as unknown as { _history: { undo(): unknown; redo(): unknown } })
      ._history;

    const split = await audit(editor);
    // Ben's two entries, under his profile (backlog item 821); the upgrade's own Show Avatar
    // lines aside.
    const ben = (paths: Record<string, string>) =>
      Object.keys(paths).filter(
        (path) => path.startsWith('profiles[0].calendars') && !path.endsWith('.show_avatar'),
      );
    expect(ben(split).sort()).toEqual([
      'profiles[0].calendars[0].days_of_week',
      'profiles[0].calendars[0].event_type',
      // Part 1 keeps Ben's color, which follows the card; part 2 takes a free swatch.
      'profiles[0].calendars[1].color',
      'profiles[0].calendars[1].days_of_week',
      'profiles[0].calendars[1].event_type',
    ]);
    expect(split['profiles[0].calendars[0].event_type']).not.toBe(
      split['profiles[0].calendars[1].event_type'],
    );

    // One step: Undo takes the whole split back, and nothing further is left to undo.
    await press(editor, 'undo');
    const undone = await audit(editor);
    expect(ben(undone)).toEqual(['profiles[0].calendars[0].days_of_week']);
    expect(history.undo()).toBeUndefined();
  });
});

/** The Match Words node of a By Words form's schema. */
function matchWords(form: HTMLElement): { disabled?: boolean } {
  const schema = (form as unknown as { schema: { name: string; disabled?: boolean }[] }).schema;
  return schema.find((node) => node.name === 'filter_match')!;
}

/** The Match Against node of a By Words form's schema. */
function matchAgainst(form: HTMLElement): { disabled?: boolean } {
  const schema = (form as unknown as { schema: { name: string; disabled?: boolean }[] }).schema;
  return schema.find((node) => node.name === 'filter_field')!;
}

describe('Split This Calendar when the editor goes away or a run is left behind', () => {
  it('takes the preview back when the editor is detached before Split', async () => {
    const { editor } = await onBensPage();
    await press(editor, 'split-row');
    await press(editor, 'split-next');
    expect(written(editor)).toHaveLength(3);

    editor.remove();

    expect(written(editor)).toEqual([
      { entity: 'calendar.ben', accent_color: 'var(--blue-color)' },
      'calendar.anna',
    ]);
  });

  it('ignores a change sent late by a form of a canceled run', async () => {
    const { editor } = await onBensPage({ entity: 'calendar.ben', label: '⚽' });
    await press(editor, 'split-row');
    await press(editor, 'split-next');
    const stale = root(editor).querySelector<HTMLElement>(
      'ha-form.split-form[data-split-label="0"]',
    )!;
    await press(editor, 'split-close');
    await press(editor, 'split-row');
    await press(editor, 'split-next');
    const sent = (): unknown => (written(editor) as Types.EntityConfig[])[0].label;
    const before = sent();

    stale.dispatchEvent(
      new CustomEvent('value-changed', { detail: { value: { label_type: 'text', label: 'Old' } } }),
    );
    await editor.updateComplete;

    expect(sent()).toBe(before);
    const fresh = root(editor).querySelector<HTMLElement & { data: Record<string, unknown> }>(
      'ha-form.split-form[data-split-label="0"]',
    )!;
    expect(fresh.data.label).toBe('⚽');
  });
});

describe('a word list the card cannot read', () => {
  it('is flagged at its field, through the form’s error map', async () => {
    const { editor } = await onBensPage({ entity: 'calendar.ben', blocklist: '[' });

    const form = root(editor).querySelector<HTMLElement & { error?: unknown }>(
      '[data-field="calendar:blocklist"] ha-form',
    );
    expect(form?.error).toEqual({
      blocklist: 'This pattern cannot be read, so the card ignores it.',
    });
    await press(editor, 'split-row');
    expect(text(task(editor))).toContain('its Hide Events Containing cannot be read');
  });

  it('is not flagged where the card reads it', async () => {
    const { editor } = await onBensPage({ entity: 'calendar.ben', blocklist: 'Soccer|School' });

    const form = root(editor).querySelector<HTMLElement & { error?: unknown }>(
      '[data-field="calendar:blocklist"] ha-form',
    );
    expect(form?.error).toBeUndefined();
  });
});

describe('Review across a change of the time zone (backlog item 900)', () => {
  afterEach(() => {
    Zone.use(undefined);
  });

  it('reads the events again for the window the new zone gives, and drops the old reply', async () => {
    const replies: Array<(events: Types.CalendarEventData[]) => void> = [];
    const { editor, paths } = await onBensPage(undefined, {
      callApi: () => new Promise((resolve) => replies.push(resolve)),
    });
    await press(editor, 'split-row');
    await press(editor, 'split-next');
    await press(editor, 'split-next');
    await settle(editor);
    expect(paths).toHaveLength(1);

    // The card's zone moves while the first read is still out; the editor draws again once it has.
    Zone.use(createZoneEngine('Pacific/Honolulu')!);
    editor.requestUpdate();
    await settle(editor);
    expect(paths).toHaveLength(2);
    const start = (path: string): number =>
      Date.parse(new URLSearchParams(path.split('?')[1]).get('start')!);
    // Honolulu's midnight is ten hours after UTC's, on today or the day before.
    expect([10, -14]).toContain((start(paths[1]) - start(paths[0])) / 3_600_000);

    replies[1](upcoming());
    await settle(editor);
    replies[0]([]);
    await settle(editor);
    const cards = [...root(editor).querySelectorAll('.split-part')].map(text);
    expect(cards[0]).toContain('· Soccer Tournament');

    // Nothing moved since: drawing again reads nothing more.
    editor.requestUpdate();
    await settle(editor);
    expect(paths).toHaveLength(2);
  });
});
