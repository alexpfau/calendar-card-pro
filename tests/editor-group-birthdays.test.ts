/**
 * The Group field's Birthdays offer in the visual editor, and how a group travels with an entry.
 *
 * Google's Birthdays calendar is identified by Home Assistant's entity registry (`platform`
 * `google`, `translation_key` `birthdays`). The offer is one button under the Group field that
 * writes `group: Birthdays`, in one history step, and only for such an entry that has no group.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  entry,
  fakeHass,
  formsOf,
  goEntry,
  keysOf,
  lastConfig,
  mountEditor,
  unfoldAll,
} from './helpers/editor-host';
import type { MountedEditor } from './helpers/editor-host';
import * as Config from '../src/config/config';
import * as Groups from '../src/config/groups';
import * as Entities from '../src/rendering/editor/entities';
import { walkSchema } from '../src/rendering/editor/panels';

const BIRTHDAYS = 'calendar.birthdays';
const ANNA = 'calendar.anna';

type Registry = Record<string, { platform?: string; translation_key?: string }>;

const GOOGLE_BIRTHDAYS: Registry = {
  [BIRTHDAYS]: { platform: 'google', translation_key: 'birthdays' },
  [ANNA]: { platform: 'google' },
};

/** Mounts the editor on the given entries, with the registry as Home Assistant sends it. */
async function render(
  entities: ReadonlyArray<unknown>,
  registry: Registry = GOOGLE_BIRTHDAYS,
  toolbar: Record<string, unknown> | null = { show: true, legend: 'chips' },
) {
  const states = Object.fromEntries(
    [BIRTHDAYS, ANNA].map((id) => [id, { entity_id: id, state: 'off', attributes: {} }]),
  );
  const element = await mountEditor(
    {
      config_version: Config.CURRENT_CONFIG_VERSION,
      entities,
      ...(toolbar ? { toolbar } : {}),
    },
    { hass: fakeHass({ states, entities: registry }) },
  );
  return element;
}

function $(editor: MountedEditor, selector: string): HTMLElement | null {
  return editor.shadowRoot!.querySelector<HTMLElement>(selector);
}

/** Lets a step's render and the focus that follows it land. */
async function settle(editor: MountedEditor): Promise<void> {
  await editor.updateComplete;
  await new Promise((resolve) => setTimeout(resolve));
  await editor.updateComplete;
}

/** Opens an entry's page and returns the offer's button, if it is drawn. */
async function offerOf(editor: MountedEditor, index: number): Promise<HTMLElement | null> {
  await goEntry(editor, keysOf(editor, 'entry')[index]!);
  await settle(editor);
  // Group is an added setting, folded to its head until pressed, as a user would.
  await unfoldAll(editor);
  await settle(editor);
  return $(editor, '[data-birthdays-offer] button');
}

describe('the Birthdays offer', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('is drawn for Google’s Birthdays calendar, and writes the group in one undoable step', async () => {
    const editor = await render([BIRTHDAYS, ANNA]);

    const button = await offerOf(editor, 0);
    expect(button).not.toBeNull();
    expect(button!.textContent).toContain('Group as Birthdays');

    button!.click();
    await settle(editor);
    const written = lastConfig(editor) as { entities: unknown[] };
    expect(written.entities[0]).toEqual({ entity: BIRTHDAYS, group: 'Birthdays' });
    expect(written.entities[1]).toBe(ANNA);
    // The entry now has a group, so the offer has nothing left to offer.
    expect($(editor, '[data-birthdays-offer]')).toBeNull();

    $(editor, '.history-controls [data-focus="undo"]')!.click();
    await settle(editor);
    const undone = lastConfig(editor) as { entities: unknown[] };
    expect(undone.entities).toEqual([BIRTHDAYS, ANNA]);
  });

  it('is not drawn for another platform, another translation key, or an entry with a group', async () => {
    const cases: Array<[string, ReadonlyArray<unknown>, Registry]> = [
      ['not in the registry', [BIRTHDAYS], {}],
      [
        'another platform',
        [BIRTHDAYS],
        { [BIRTHDAYS]: { platform: 'caldav', translation_key: 'birthdays' } },
      ],
      [
        'another key',
        [BIRTHDAYS],
        { [BIRTHDAYS]: { platform: 'google', translation_key: 'calendar' } },
      ],
      ['no key', [BIRTHDAYS], { [BIRTHDAYS]: { platform: 'google' } }],
      ['already grouped', [{ entity: BIRTHDAYS, group: 'Family' }], GOOGLE_BIRTHDAYS],
    ];

    for (const [name, entities, registry] of cases) {
      document.body.innerHTML = '';
      const editor = await render(entities, registry);
      expect([name, await offerOf(editor, 0)]).toEqual([name, null]);
    }
  });

  it('is not drawn where the card has no calendar filter, since the Group field is not there either', async () => {
    const editor = await render([{ entity: BIRTHDAYS }], GOOGLE_BIRTHDAYS, null);
    expect(await offerOf(editor, 0)).toBeNull();
  });

  it('is drawn for the control case, so the cases above are not all null', async () => {
    const editor = await render([{ entity: BIRTHDAYS }], GOOGLE_BIRTHDAYS);
    expect(await offerOf(editor, 0)).not.toBeNull();
  });

  it('is drawn for an entry whose group is empty or blank, which names no group', async () => {
    for (const group of ['', '   ']) {
      document.body.innerHTML = '';
      const editor = await render([{ entity: BIRTHDAYS, group }], GOOGLE_BIRTHDAYS);
      expect([group, await offerOf(editor, 0)]).not.toEqual([group, null]);
    }
  });

  it('is drawn only on the Group field’s own page, never on a calendar that is not a Birthdays one', async () => {
    const editor = await render([BIRTHDAYS, ANNA]);
    expect(await offerOf(editor, 1)).toBeNull();
    const groupForms = formsOf(editor, entry(1)).flatMap((form) =>
      [...walkSchema(form.schema)].map(({ node }) => node.name),
    );
    expect(groupForms).toContain('group');
  });
});

describe('a group travels with its entry', () => {
  beforeEach(() => Entities.clearCopiedSettings());

  it('is carried by Copy Settings and Paste', () => {
    const entities: unknown[] = [{ entity: ANNA, group: 'Family' }, { entity: BIRTHDAYS }];
    Entities.copySettings(entities[0] as never);
    const pasted = Entities.pasteSettings(entities as never, 1) as unknown as Array<
      Record<string, unknown>
    >;
    expect(pasted[1]).toMatchObject({ entity: BIRTHDAYS, group: 'Family' });
  });

  it('is kept as written when another option of the entry changes', () => {
    const entities = [{ entity: ANNA, group: 'Family' }];
    const form = Entities.toEntityFormData(entities[0] as never, entities as never);
    const written = Entities.writeEntity(entities as never, 0, {
      ...form,
      show_time: false,
    }) as unknown as Array<Record<string, unknown>>;
    expect(written[0]).toMatchObject({ group: 'Family' });
  });
});

describe('a calendar with entries in a group and outside it', () => {
  it('has the switches the editor writes to every entry read the same by its group and by itself', () => {
    const entities = [
      { entity: ANNA, group: 'Family' },
      { entity: ANNA, show_time: false },
    ];
    const form = Entities.toEntityFormData(entities[0] as never, entities as never);
    const written = Entities.writeEntity(entities as never, 0, {
      ...form,
      hidden_by_default: true,
    }) as unknown as Array<Record<string, unknown>>;

    expect(written.map((e) => e.hidden_by_default)).toEqual([true, true]);
    expect(Groups.unitFlag(written, Groups.groupUnitKey('Family'), 'hidden_by_default')).toBe(true);
    expect(Groups.unitFlag(written, ANNA, 'hidden_by_default')).toBe(true);
    expect(written.map((e) => e.group)).toEqual(['Family', undefined]);
  });
});
