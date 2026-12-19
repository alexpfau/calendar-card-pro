/**
 * A calendar's label as the editor reads and writes it. The editor resolves labels with a mirror
 * of the card's resolver (`entities.ts` › `resolvedLabel`), held here to the card's answers, and a
 * label's shape and lines are stored as chosen on the calendar's page. Since the card holds its
 * calendars under profiles (backlog item 821) the landing's rows are profiles, which show the
 * profile's avatar rather than a calendar's label, so no row draws a calendar's label any more.
 */

import { afterEach, describe, expect, it } from 'vitest';

import { declarations } from './helpers/css-declarations';
import {
  changeField,
  entry,
  fakeHass,
  lastConfig,
  mountEditor,
  storedEntries,
} from './helpers/editor-host';
import * as Config from '../src/config/config';
import type * as Types from '../src/config/types';
import { resolvedLabel } from '../src/rendering/editor/entities';
import styles from '../src/rendering/editor/styles';
import { wordValue } from '../src/rendering/editor/summary';
import { resolveEntityLabel, resolveLabelParts } from '../src/utils/events';
import { resolveLabelType } from '../src/utils/helpers';

/**
 * A calendar's state, with an icon where given.
 *
 * @param id - Its entity id
 * @param name - Its name
 * @param icon - Its icon in Home Assistant
 * @returns The state
 */
function calendar(id: string, name: string, icon?: string): Record<string, unknown> {
  return { entity_id: id, state: 'off', attributes: { friendly_name: name, icon } };
}

const STATES = {
  'calendar.anna': calendar('calendar.anna', 'Anna', 'mdi:school'),
  'calendar.ben': calendar('calendar.ben', 'Ben'),
  'calendar.leo': calendar('calendar.leo', 'Leo'),
  'calendar.family': calendar('calendar.family', 'Family'),
  'calendar.trash': calendar('calendar.trash', 'Trash'),
  'calendar.work': calendar('calendar.work', 'Work'),
  'person.anna': {
    entity_id: 'person.anna',
    state: 'home',
    attributes: { friendly_name: 'Anna', entity_picture: '/api/image/serve/anna/256x256' },
  },
};

/** One of each kind of label, and a calendar with none. */
const ENTITIES: ReadonlyArray<string | Types.EntityConfig> = [
  { entity: 'calendar.anna', label: 'home-assistant' },
  { entity: 'calendar.ben', label: 'person.anna' },
  { entity: 'calendar.leo', label: 'mdi:soccer', label_icon_color: '#ff0000' },
  { entity: 'calendar.family', label: '/local/family.png' },
  { entity: 'calendar.trash', label: '🗑️' },
  { entity: 'calendar.work', label: 'W' },
  'calendar.none',
];

afterEach(() => {
  document.body.replaceChildren();
});

describe('the editor’s label resolution', () => {
  it('answers as the card’s does, for every kind and every override', () => {
    const hass = fakeHass({ states: STATES });
    const entries: Types.EntityConfig[] = [
      ...ENTITIES.filter((entry): entry is Types.EntityConfig => typeof entry === 'object'),
      { entity: 'calendar.ben', label: 'home-assistant' },
      { entity: 'calendar.anna', label: 'home-assistant', label_type: 'text' },
      { entity: 'calendar.ben', label: 'person.anna', label_type: 'text' },
      { entity: 'calendar.ben', label: 'person.nobody' },
      { entity: 'calendar.work', label: 'W', label_type: 'none' },
      { entity: 'calendar.work', label: '/local/w.png', label_type: 'text' },
      { entity: 'calendar.work' },
    ];
    for (const entry of entries) {
      const card = resolveEntityLabel(
        entry.entity,
        { ...Config.DEFAULT_CONFIG, entities: [entry] } as Types.Config,
        { _matchedConfig: entry } as Types.CalendarEventData,
        hass,
      );
      const type = card ? resolveLabelType(card, entry.label_type) : 'none';
      const person = type === 'image' && card !== entry.label ? (entry.label as string) : undefined;
      const expected =
        !card || type === 'none' ? undefined : { value: card, type, ...(person && { person }) };
      expect(resolvedLabel(entry, hass), JSON.stringify(entry)).toEqual(expected);
    }
  });
});

describe('a label of several parts', () => {
  it('answers as the card’s first drawn part does', () => {
    const hass = fakeHass({ states: STATES });
    const entries: Types.EntityConfig[] = [
      { entity: 'calendar.ben', label: ['person.anna', 'mdi:soccer'] },
      { entity: 'calendar.anna', label: ['person.nobody', 'home-assistant', 'W'] },
      { entity: 'calendar.ben', label: ['home-assistant', 'W'] },
      { entity: 'calendar.work', label: ['mdi:soccer', 'W'], label_type: 'text' },
      { entity: 'calendar.work', label: ['W'], label_type: 'none' },
      { entity: 'calendar.work', label: [] },
    ];
    for (const entry of entries) {
      const [card] = resolveLabelParts(
        entry.entity,
        { ...Config.DEFAULT_CONFIG, entities: [entry] } as Types.Config,
        { _matchedConfig: entry } as Types.CalendarEventData,
        hass,
      );
      const type = card ? resolveLabelType(card.value, entry.label_type) : 'none';
      const expected =
        !card || type === 'none'
          ? undefined
          : { value: card.value, type, ...(card.person && { person: card.person }) };
      expect(resolvedLabel(entry, hass), JSON.stringify(entry)).toEqual(expected);
    }
  });

  /**
   * The calendar as stored after one edit to its page.
   *
   * @param fields - The calendar's options before the edit
   * @param id - The field edited
   * @param value - Its new value
   * @returns The calendar as stored
   */
  const after = async (fields: Record<string, unknown>, id: string, value: unknown) => {
    // Under a profile already: an older card's person, picture or icon label becomes its avatar.
    const editor = await mountEditor(
      {
        config_version: Config.CURRENT_CONFIG_VERSION,
        profiles: [{ id: 'anna', calendars: [{ entity: 'calendar.anna', ...fields }] }],
      },
      { hass: fakeHass({ states: STATES }) },
    );
    await changeField(editor, id, value, entry(0));
    const stored = storedEntries(lastConfig(editor))[0];
    editor.remove();
    return stored;
  };

  it('is chosen from Label Type, starting from the label as it stood', async () => {
    expect(await after({ label: 'W' }, 'calendar:label_type', 'parts')).toEqual({
      entity: 'calendar.anna',
      label: ['W'],
    });
    // A literal that needed label_type keeps its words and leaves the type behind.
    expect(
      await after({ label: '/dev', label_type: 'text' }, 'calendar:label_type', 'parts'),
    ).toEqual({ entity: 'calendar.anna', label: ['/dev'] });
    // With nothing to start from, an empty list, which reads back as several parts.
    expect(await after({}, 'calendar:label_type', 'parts')).toEqual({
      entity: 'calendar.anna',
      label: [],
    });
  });

  it('stores its lines as written, an emptied one included', async () => {
    expect(
      await after({ label: ['person.anna'] }, 'calendar:label', ['person.anna', 'mdi:soccer', '']),
    ).toEqual({ entity: 'calendar.anna', label: ['person.anna', 'mdi:soccer', ''] });
  });

  it('keeps the first part of the shape chosen when it leaves for one', async () => {
    const parts = { label: ['⚽', 'person.anna', 'mdi:soccer', '/local/a.png'] };
    expect(await after(parts, 'calendar:label_type', 'icon')).toEqual({
      entity: 'calendar.anna',
      label: 'mdi:soccer',
    });
    expect(await after(parts, 'calendar:label_type', 'image')).toEqual({
      entity: 'calendar.anna',
      label: 'person.anna',
    });
    expect(await after(parts, 'calendar:label_type', 'text')).toEqual({
      entity: 'calendar.anna',
      label: '⚽',
    });
  });

  it('keeps a list hidden under label_type: none through an edit to another field', async () => {
    expect(
      await after(
        { label: ['person.anna', 'mdi:soccer'], label_type: 'none' },
        'calendar:name',
        'Anna',
      ),
    ).toEqual({
      entity: 'calendar.anna',
      name: 'Anna',
      label: ['person.anna', 'mdi:soccer'],
      label_type: 'none',
    });
  });

  it('keeps a shape the YAML gave the list through an edit to another field', async () => {
    expect(
      await after({ label: ['mdi:soccer', 'W'], label_type: 'text' }, 'calendar:name', 'Anna'),
    ).toEqual({
      entity: 'calendar.anna',
      name: 'Anna',
      label: ['mdi:soccer', 'W'],
      label_type: 'text',
    });
  });

  it('keeps Image Size and Label Icon Color while it holds them, and drops them for text', async () => {
    const image = { label: '/local/a.png', label_image_size: '2em' };
    expect(await after(image, 'calendar:label_type', 'parts')).toEqual({
      entity: 'calendar.anna',
      label: ['/local/a.png'],
      label_image_size: '2em',
    });
    // The path stays, as words, which is how leaving An Image for text has always read it.
    expect(await after(image, 'calendar:label_type', 'text')).toEqual({
      entity: 'calendar.anna',
      label: '/local/a.png',
      label_type: 'text',
    });
    expect(
      await after(
        { label: 'mdi:soccer', label_icon_color: '#ff0000' },
        'calendar:label_type',
        'parts',
      ),
    ).toEqual({ entity: 'calendar.anna', label: ['mdi:soccer'], label_icon_color: '#ff0000' });
  });

  it('reads its lines in turn where the editor words the value', () => {
    const lines = { node: { name: 'label', selector: { text: { multiple: true } } } };
    expect(wordValue(lines as never, ['person.anna', '', 'mdi:soccer'], 'en')).toBe(
      'person.anna, mdi:soccer',
    );
    expect(wordValue(lines as never, [''], 'en')).toBeUndefined();
  });

  it('stores Image Size as typed', async () => {
    expect(await after({ label: 'person.anna' }, 'calendar:label_image_size', '2.5em')).toEqual({
      entity: 'calendar.anna',
      label: 'person.anna',
      label_image_size: '2.5em',
    });
  });
});

describe('the calendar list’s geometry', () => {
  /**
   * The last px value a selector's declaration of a property takes, in cascade order.
   *
   * @param selector - The selector, as written
   * @param property - The property
   * @returns Its px value
   */
  function px(selector: string, property: string): number {
    const found = declarations(styles.cssText).filter(
      (each) => each.selectors.includes(selector) && each.property === property,
    );
    const value = found[found.length - 1]?.value ?? '';
    if (!/^\d+px$/.test(value))
      throw new Error(`${selector} { ${property} } is ${value || 'unset'}`);
    return Number.parseFloat(value);
  }

  it('starts an indented entry’s dot, label and name where a single row’s start', () => {
    // A single row: its drag handle, the row's gap, then the body's own padding.
    const single =
      px('.drag-handle', 'width') +
      px('.cal-row', 'gap') +
      px('.drag-handle + .cal-body', 'padding-inline-start');
    // An entry of a calendar listed twice: its margin, the line it hangs from, its body's padding.
    const entry =
      px('.cal-block .cal-row-entry', 'margin-inline-start') +
      Number.parseFloat(
        /^(\d+)px/.exec(
          declarations(styles.cssText).filter(
            (each) =>
              each.selectors.includes('.cal-block .cal-row-entry') &&
              each.property === 'border-inline-start',
          )[0]?.value ?? '',
        )?.[1] ?? 'NaN',
      ) +
      px('.cal-block .cal-row-entry > .cal-body', 'padding-inline-start');

    expect(single).toBe(48);
    expect(entry).toBe(single);
  });
});

describe('an edit to another field of a calendar keeps what it did not touch', () => {
  const edited = async (fields: Record<string, unknown>, id: string, value: unknown) => {
    const editor = await mountEditor({
      config_version: Config.CURRENT_CONFIG_VERSION,
      profiles: [{ id: 'anna', calendars: [{ entity: 'calendar.anna', ...fields }] }],
    });
    await changeField(editor, id, value, entry(0));
    const kept = storedEntries(lastConfig(editor))[0];
    editor.remove();
    return kept;
  };

  it('keeps a literal label and a label under label_type: none', async () => {
    // `label_type: text` is how the word home-assistant is meant literally, not as the sentinel.
    expect(
      await edited({ label: 'home-assistant', label_type: 'text' }, 'calendar:name', 'Anna'),
    ).toEqual({
      entity: 'calendar.anna',
      name: 'Anna',
      label: 'home-assistant',
      label_type: 'text',
    });
    expect(await edited({ label: 'Anna', label_type: 'none' }, 'calendar:name', 'Anna')).toEqual({
      entity: 'calendar.anna',
      name: 'Anna',
      label: 'Anna',
      label_type: 'none',
    });
  });

  it('keeps its profile’s visibility as written, an empty one included', async () => {
    for (const visibility of [{}, []]) {
      const editor = await mountEditor({
        config_version: Config.CURRENT_CONFIG_VERSION,
        profiles: [
          { id: 'anna', visibility, calendars: [{ entity: 'calendar.anna', label: 'A' }] },
        ],
      });
      await changeField(editor, 'calendar:label', 'B', entry(0));
      expect(lastConfig(editor)!.profiles).toEqual([
        { id: 'anna', visibility, calendars: [{ entity: 'calendar.anna', label: 'B' }] },
      ]);
      editor.remove();
    }
  });
});
