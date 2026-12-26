/**
 * Every way the editor gives a calendar on the card another place (`held-back.ts`): what the card kept
 * back of it, that it is private and its filters, is kept back there too, and where more viewers see it
 * the editor says so or asks. Names are invented.
 */
import { afterEach, describe, expect, it } from 'vitest';

import { fakeHass, lastConfig, mountEditor, reportsOf } from './helpers/editor-host';
import * as Config from '../src/config/config';
import * as Entities from '../src/rendering/editor/entities';
import { heldBack, heldTo } from '../src/rendering/editor/held-back';
import * as Profiles from '../src/rendering/editor/profiles';
import { splitEntry } from '../src/rendering/editor/split';

type Raw = Record<string, unknown>;
type Editor = Awaited<ReturnType<typeof mountEditor>>;

/** The editor's own methods, as a press on their controls calls them. */
interface Driven {
  _entryKeys: number[];
  _adding?: { opener: string; name: string; sources: string[] };
  _attachNote?: { text: string };
  _entryNotice?: { text: string };
  _open(route: { kind: 'profile'; id: string }): void;
  _addHere(id: string, entity: string): void;
  _duplicateProfile(id: string): void;
  _duplicateEntry(key: number): void;
  _repoint(key: number, entity: string): void;
  _openMoveCopy(options: Raw): void;
}

const SHIFTS = 'calendar.shifts';
const HELD = {
  private: true,
  allowlist: '^Opening',
  filter_match: 'whole_words',
  event_type: 'timed',
  replace_with: 'Busy',
};
/** Anna's shifts are private and filtered, and one user sees them; everyone sees Ben. */
const CARD = {
  type: 'custom:calendar-card-pro',
  config_version: Config.CURRENT_CONFIG_VERSION,
  profiles: [
    {
      id: 'anna',
      name: 'Anna',
      color: '#123456',
      visibility: [{ condition: 'user', users: ['u1'] }],
      calendars: [{ entity: SHIFTS, label: 'S', ...HELD }],
      todo_lists: ['todo.jobs'],
    },
    { id: 'ben', name: 'Ben', color: '#654321', calendars: ['calendar.ben'] },
  ],
};
const LIKE = 'Shifts (private and filtered, as under Anna)';
const wider = (to: string, source = 'Shifts') =>
  `Not everyone sees Anna. Under ${to}, ${source} shows to everyone who sees ${to}.`;

const named = (name: string) => ({ state: '', attributes: { friendly_name: name } });
const hass = fakeHass({
  states: {
    [SHIFTS]: named('Shifts'),
    'calendar.ben': named('Ben'),
    'todo.jobs': named('Jobs'),
  },
} as never);

const driven = (editor: Editor): Driven => editor as unknown as Driven;
const settle = async (editor: Editor): Promise<void> => {
  await editor.updateComplete;
  await new Promise((resolve) => setTimeout(resolve));
  await editor.updateComplete;
};
const click = async (editor: Editor, selector: string): Promise<void> => {
  const target = editor.shadowRoot!.querySelector<HTMLElement>(selector);
  expect(target, selector).not.toBeNull();
  target!.click();
  await settle(editor);
};
const texts = (editor: Editor, selector: string): string[] =>
  [...editor.shadowRoot!.querySelectorAll(selector)].map((each) =>
    each.textContent!.replace(/\s+/g, ' ').trim(),
  );
const keyOf = (editor: Editor, at: number): number => driven(editor)._entryKeys[at];
const profiles = (editor: Editor): Raw[] =>
  Profiles.toNested(lastConfig(editor)!).profiles as Raw[];
/** What each profile holds of the shifts. */
const shifts = (editor: Editor): Record<string, Raw[]> =>
  Object.fromEntries(
    profiles(editor).map(({ id, calendars = [] }) => [
      id,
      (calendars as unknown[])
        .filter((each) => Profiles.entityOf(each) === SHIFTS)
        .map((each) => Entities.asEntityConfig(each as never) as unknown as Raw),
    ]),
  );
const mount = async (config: Raw = CARD): Promise<Editor> => {
  const editor = await mountEditor(structuredClone(config), { hass });
  await settle(editor);
  return editor;
};

afterEach(() => {
  document.body.replaceChildren();
  Entities.clearCopiedSettings();
});

/** Goes through Move & Copy to Ben, who sees it asked about on the way. */
const through = async (editor: Editor, action: 'twice' | 'move'): Promise<void> => {
  driven(editor)._openMoveCopy({
    opener: 'x',
    picked: [{ kind: 'entry', key: keyOf(editor, 0) }],
    action,
    step: 'target',
  });
  await settle(editor);
  await click(editor, '[data-focus="move-target:ben"]');
  await click(editor, '[data-focus="move-next"]');
  await click(editor, '[data-focus="check:acknowledge"]');
  await click(editor, '[data-focus="move-next"]');
};

/** Add Here's question where it asks one, acknowledged and answered, and the line it leaves. */
const asked = async (editor: Editor): Promise<string[]> => {
  const said = texts(editor, '[data-ask-like], [data-ask-dialog] .move-review-text');
  if (editor.shadowRoot!.querySelector('[data-ask-dialog]') !== null) {
    await click(editor, '[data-focus="check:acknowledge"]');
    await click(editor, '[data-focus="ask-confirm"]');
  }
  return [...said, ...texts(editor, '[data-attach-note]')];
};

/** Each way, where the shifts stand afterward beside or in place of Anna's, and what is said of it. */
const WAYS: ReadonlyArray<
  readonly [
    name: string,
    way: (editor: Editor) => Promise<unknown>,
    at: string,
    said: string[] | undefined,
  ]
> = [
  [
    'Add',
    async (editor) => {
      driven(editor)._adding = { opener: 'add', name: 'Lou', sources: [SHIFTS] };
      await settle(editor);
      const said = [
        ...texts(editor, '.add-dialog .cal-title, .add-dialog [data-picked] .cal-title'),
        ...texts(editor, '.add-dialog [data-wider]'),
      ];
      await click(editor, '[data-focus="add-confirm"]');
      return said;
    },
    'lou',
    [LIKE, wider('Lou')],
  ],
  [
    'Add Here',
    async (editor) => {
      driven(editor)._open({ kind: 'profile', id: 'ben' });
      await settle(editor);
      driven(editor)._addHere('ben', SHIFTS);
      await settle(editor);
      return asked(editor);
    },
    'ben',
    [LIKE, wider('Ben'), `Put ${LIKE} under Ben.`],
  ],
  [
    'another calendar picked for an entry',
    async (editor) => {
      driven(editor)._repoint(keyOf(editor, 1), SHIFTS);
      const text = driven(editor)._entryNotice!.text;
      await settle(editor);
      return [text];
    },
    'ben',
    [`Ben now reads ${LIKE}. ${wider('Ben')}`],
  ],
  // The rest copy the entry itself, so each keeps all of it.
  [
    'Duplicate, of a profile',
    async (editor) => driven(editor)._duplicateProfile('anna'),
    'anna_2',
    undefined,
  ],
  [
    'Show Twice Here',
    async (editor) => driven(editor)._duplicateEntry(keyOf(editor, 0)),
    'anna',
    undefined,
  ],
  ['Show a Calendar Twice', (editor) => through(editor, 'twice'), 'ben', undefined],
  ['Move', (editor) => through(editor, 'move'), 'ben', undefined],
];

describe('a calendar on the card, given another place by', () => {
  it.each(WAYS)('%s keeps back what the card did', async (_name, way, at, said) => {
    const editor = await mount();
    const told = await way(editor);
    await settle(editor);
    const places = shifts(editor);
    expect(Object.keys(places)).toContain(at);
    expect(Object.values(places).flat().length).toBeGreaterThan(0);
    for (const each of Object.values(places).flat()) expect(each).toMatchObject(HELD);
    expect(places[at].length).toBe(at === 'anna' ? 2 : 1);
    if (said !== undefined) expect(told).toEqual(said);
    // What only styles Anna's comes along with her entry alone.
    expect(places[at][0].label).toBe(said === undefined ? 'S' : undefined);
  });

  it('a split keeps back all but the event type it splits by', () => {
    const parts = splitEntry({ entity: SHIFTS, ...HELD } as never, { kind: 'type' });
    expect(parts.map((part) => part.event_type)).toEqual(['all_day', 'timed']);
    for (const part of parts) expect({ ...part, event_type: 'timed' }).toMatchObject(HELD);
  });
});

describe('a calendar in two places that keep back different events', () => {
  const only = [{ condition: 'user', users: ['u1'] }];
  const place = (id: string, name: string, held: Raw, visibility?: Raw[]) => ({
    id,
    name,
    ...(visibility && { visibility }),
    calendars: [{ entity: SHIFTS, ...held }],
  });
  const OPENING = { allowlist: 'Opening' };
  const CLOSING = { allowlist: 'Closing', blocklist: 'Doctor' };
  const jorg = (held: Raw) => place('jorg', 'Jörg', held, only);
  /** The two of them and Ben, given the shifts by each way that writes a new entry. */
  const each = async (places: Raw[]): Promise<Array<{ said: string; held: Raw }>> => {
    const results: Array<{ said: string; held: Raw }> = [];
    for (const [, way, at, said] of WAYS) {
      if (said === undefined) continue;
      const editor = await mount({ ...CARD, profiles: [...places, CARD.profiles[1]] });
      // The calendar picked for Ben's own entry stands third here.
      if (at === 'ben' && results.length === 2) {
        driven(editor)._repoint(keyOf(editor, 2), SHIFTS);
        results.push({ said: driven(editor)._entryNotice!.text, held: shifts(editor).ben[0] });
      } else {
        const told = (await way(editor)) as string[];
        results.push({ said: told.join(' '), held: shifts(editor)[at][0] });
      }
      document.body.replaceChildren();
    }
    expect(results).toHaveLength(3);
    return results;
  };

  it('is as the one everybody sees, by every way, whatever filters the other has', async () => {
    const anna = place('anna', 'Anna', OPENING);
    for (const places of [
      [anna, jorg(CLOSING)],
      [jorg(CLOSING), anna],
    ]) {
      for (const { said, held } of await each(places)) {
        expect(held).toEqual({ entity: SHIFTS, ...OPENING });
        expect(said).toContain('Shifts (filtered, as under Anna)');
        expect(said).not.toContain('Not everyone');
      }
    }
  });

  it('is said to show to more viewers where the one it is like is for some', async () => {
    const both = [place('anna', 'Anna', OPENING), jorg({ ...CLOSING, private: true })];
    for (const { said, held } of await each(both)) {
      expect(held).toEqual({ entity: SHIFTS, ...CLOSING, private: true });
      expect(said).toContain('Shifts (private and filtered, as under Jörg)');
      expect(said).toContain('Not everyone sees Jörg.');
    }
  });
});

describe('Add Here, where more viewers would see the calendar', () => {
  const dialog = (editor: Editor) => editor.shadowRoot!.querySelector('[data-ask-dialog]');
  const ask = async (): Promise<Editor> => {
    const editor = await mount();
    driven(editor)._open({ kind: 'profile', id: 'ben' });
    await settle(editor);
    driven(editor)._addHere('ben', SHIFTS);
    await settle(editor);
    return editor;
  };

  it('asks first, writes nothing until it is acknowledged, and then once', async () => {
    const editor = await ask();
    const before = reportsOf(editor).length;
    expect(texts(editor, '#ask-dialog-title')).toEqual(['Add Shifts']);
    const confirm = editor.shadowRoot!.querySelector<HTMLButtonElement>(
      '[data-focus="ask-confirm"]',
    )!;
    expect(confirm.disabled).toBe(true);
    await click(editor, '[data-focus="check:acknowledge"]');
    expect(reportsOf(editor)).toHaveLength(before);
    expect(confirm.disabled).toBe(false);
    await click(editor, '[data-focus="ask-confirm"]');
    expect(dialog(editor)).toBeNull();
    expect(reportsOf(editor)).toHaveLength(before + 1);
    expect(shifts(editor).ben).toHaveLength(1);
  });

  it.each([
    ['Cancel', (editor: Editor) => click(editor, '[data-focus="ask-cancel"]')],
    [
      'Escape',
      async (editor: Editor) => {
        const event = new KeyboardEvent('keydown', {
          key: 'Escape',
          bubbles: true,
          composed: true,
          cancelable: true,
        });
        dialog(editor)!.querySelector('#ask-dialog-title')!.dispatchEvent(event);
        await settle(editor);
        // Past the dialog, Escape would close Home Assistant's whole editor.
        expect(event.defaultPrevented).toBe(true);
      },
    ],
  ])('writes nothing on %s, and asks anew the next time', async (_name, leave) => {
    const editor = await ask();
    const before = reportsOf(editor).length;
    await click(editor, '[data-focus="check:acknowledge"]');
    await leave(editor);
    expect(dialog(editor)).toBeNull();
    expect(reportsOf(editor)).toHaveLength(before);
    expect(texts(editor, '[data-attach-note]')).toEqual([]);
    expect(editor.shadowRoot!.querySelector('.page')!.getAttribute('data-page')).toBe(
      'profile:ben',
    );
    driven(editor)._addHere('ben', SHIFTS);
    await settle(editor);
    expect(
      editor.shadowRoot!.querySelector<HTMLButtonElement>('[data-focus="ask-confirm"]')!.disabled,
    ).toBe(true);
  });

  it('adds at once where the same viewers see both', async () => {
    const [anna, ben] = CARD.profiles;
    const editor = await mount({
      ...CARD,
      profiles: [anna, { ...ben, visibility: anna.visibility }],
    });
    driven(editor)._open({ kind: 'profile', id: 'ben' });
    await settle(editor);
    driven(editor)._addHere('ben', SHIFTS);
    await settle(editor);
    expect(dialog(editor)).toBeNull();
    expect(shifts(editor).ben).toHaveLength(1);
    expect(texts(editor, '[data-attach-note]')).toEqual([`Put ${LIKE} under Ben.`]);
  });
});

describe('what is written stays as it was', () => {
  it('for a calendar that holds nothing back, and one new to the card', async () => {
    const open = {
      ...CARD,
      profiles: [{ id: 'anna', calendars: [{ entity: SHIFTS, label: 'S' }] }, CARD.profiles[1]],
    };
    const editor = await mount(open);
    driven(editor)._open({ kind: 'profile', id: 'ben' });
    await settle(editor);
    driven(editor)._addHere('ben', SHIFTS);
    await settle(editor);
    driven(editor)._addHere('ben', 'calendar.new');
    await settle(editor);
    expect(texts(editor, '[data-attach-note]')).toEqual([]);
    expect(profiles(editor)[1].calendars).toEqual(['calendar.ben', SHIFTS, 'calendar.new']);
  });

  it('for a list, which has nothing of its own to keep back, but for who sees it', async () => {
    const editor = await mount();
    driven(editor)._adding = { opener: 'add', name: 'Lou', sources: ['todo.jobs'] };
    await settle(editor);
    expect(texts(editor, '.add-dialog [data-wider]')).toEqual([wider('Lou', 'Jobs')]);
    await click(editor, '[data-focus="add-confirm"]');
    expect(profiles(editor).map(({ id, todo_lists }) => [id, todo_lists])).toEqual([
      ['anna', undefined],
      ['ben', undefined],
      ['lou', ['todo.jobs']],
    ]);
  });
});

it('gives a split calendar whole, each entry with a key of its own', async () => {
  const halves = [{ private: true, event_type: 'timed' }, { event_type: 'all_day' }];
  const editor = await mount({
    ...CARD,
    profiles: [
      { id: 'anna', name: 'Anna', calendars: halves.map((each) => ({ entity: SHIFTS, ...each })) },
      CARD.profiles[1],
    ],
  });
  driven(editor)._addHere('ben', SHIFTS);
  await settle(editor);
  expect(shifts(editor).ben).toEqual(halves.map((each) => ({ entity: SHIFTS, ...each })));
  const keys = driven(editor)._entryKeys;
  expect(keys).toHaveLength(5);
  expect(new Set(keys).size).toBe(5);

  // One entry cannot be both: picked for one, it is the half that shows the least, and private.
  const config = Profiles.open({
    ...CARD,
    profiles: [{ id: 'anna', calendars: halves.map((each) => ({ entity: SHIFTS, ...each })) }],
  }).working;
  const own = { entity: SHIFTS, blocklist: 'Mine', label: 'B' };
  expect(heldTo(own, heldBack(config, SHIFTS)!)).toEqual({
    entity: SHIFTS,
    label: 'B',
    event_type: 'timed',
    private: true,
  });
});

describe('settings copied onto a private calendar', () => {
  it('leave it private, by Paste and by Copy Settings', async () => {
    Entities.copySettings({ entity: 'calendar.ben', label: 'B' } as never);
    expect(Entities.pasteSettings([{ entity: SHIFTS, ...HELD } as never], 0)[0]).toEqual({
      entity: SHIFTS,
      private: true,
      label: 'B',
    });
  });
});
