/**
 * The editor's half of the no-change proof for to-dos (`tests/todo-zero-impact.test.ts`, which says
 * what each record differed in, and why): what the editor shows and does for a card without a to-do
 * list, held to its records and to the control. Never run `vitest -u` on this file.
 */
import { describe, expect, it, vi } from 'vitest';

import { type CardRecord, todoWork } from './helpers/no-list-control';
import { Recorder, serializeDocument } from './helpers/zero-impact';
import {
  ANNA,
  BEN,
  NOW,
  VARIANTS,
  fakeHass,
  play,
  seededStorage,
  useCards,
} from './helpers/zero-impact-cards';
import type * as Types from '../src/config/types';
import { CalendarCardProEditor } from '../src/rendering/editor/element';
import * as Loader from '../src/utils/todos-loader';

// The card's import of todos.js goes through the real loader to the real module; only the fetch
// is replaced, by the module the build would have written.
vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

useCards();

/** The card the editor is opened on, before each variant is laid over it. */
const EDITOR_CONFIG = {
  type: 'custom:calendar-card-pro',
  entities: [ANNA, { entity: BEN, accent_color: '#64b5f6' }],
  view: 'list',
  title: 'Family',
  toolbar: { show: true },
};

/** The editor's tag here, its own so no other test's is reused. */
const EDITOR_TAG = 'calendar-card-pro-zero-impact-editor';

/** The editor, as the proof drives it. */
interface EditorUnderTest extends HTMLElement {
  hass: Types.Hass;
  setConfig(config: unknown): void;
  readonly updateComplete: Promise<unknown>;
}

/** Presses one of the editor's own controls, named by its `data-focus`. */
async function pressEditor(editor: EditorUnderTest, focus: string): Promise<boolean> {
  const control = editor.shadowRoot?.querySelector<HTMLElement>(`[data-focus="${focus}"]`);
  control?.click();
  await play(null, 100);
  return control !== null && control !== undefined;
}

/** Back to the overview, as a user goes: Back until there is none. */
async function editorOverview(editor: EditorUnderTest): Promise<void> {
  for (let guard = 0; guard < 4; guard += 1) {
    if (!(await pressEditor(editor, 'back-top'))) return;
  }
}

/** The `data-focus` keys of the rows drawn now that start with `prefix`. */
function rows(editor: EditorUnderTest, prefix: string): string[] {
  return [...(editor.shadowRoot?.querySelectorAll(`[data-focus^="${prefix}"]`) ?? [])].map((row) =>
    row.getAttribute('data-focus')!,
  );
}

/**
 * Every place the editor shows for one configuration: its overview, every page its overview
 * lists, the starting layout's page and each topic page under it, and each calendar's page, as a
 * user reaches them. Each place's record is the document while it shows.
 */
async function recordEditor(
  variant: (config: Record<string, unknown>) => Record<string, unknown>,
): Promise<{ places: Map<string, string>; activity: string; record: CardRecord }> {
  const recorder = new Recorder();
  const loadsBefore = vi.mocked(Loader.loadTodos).mock.calls.length;
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  recorder.install(seededStorage());
  const places = new Map<string, string>();
  const take = (place: string) =>
    places.set(place, serializeDocument({ 'ha-form': ['schema', 'data'] }));
  try {
    if (!customElements.get(EDITOR_TAG)) {
      customElements.define(EDITOR_TAG, class extends CalendarCardProEditor {});
    }
    const editor = document.createElement(EDITOR_TAG) as unknown as EditorUnderTest;
    editor.hass = fakeHass(recorder);
    editor.setConfig(variant(structuredClone(EDITOR_CONFIG)));
    document.body.appendChild(editor);
    await play(null);
    take('overview');
    for (const row of rows(editor, 'nav:')) {
      await pressEditor(editor, row);
      take(`page ${row.slice('nav:'.length)}`);
      await editorOverview(editor);
    }
    for (const layout of rows(editor, 'layout:').slice(0, 1)) {
      await pressEditor(editor, layout);
      take(`layout ${layout.slice('layout:'.length)}`);
      for (const topic of rows(editor, 'nav:')) {
        await pressEditor(editor, topic);
        take(`layout ${layout.slice('layout:'.length)} / ${topic.slice('nav:'.length)}`);
        await editorOverview(editor);
        await pressEditor(editor, layout);
      }
      await editorOverview(editor);
    }
    // Each profile's page, and each calendar entry's from it, as the landing reaches them.
    for (const row of rows(editor, 'profile-row:')) {
      await pressEditor(editor, row);
      take(`profile ${row.slice('profile-row:'.length)}`);
      for (const child of rows(editor, 'child:entry:')) {
        await pressEditor(editor, child);
        take(`calendar ${child.slice('child:entry:'.length)}`);
        await editorOverview(editor);
        await pressEditor(editor, row);
      }
      await editorOverview(editor);
    }
    // A few edits, as a user makes them, so what the editor writes is recorded too: the title, and
    // the toolbar off and on again, which the toolbar's minimization answers.
    editor.addEventListener('config-changed', (event) =>
      recorder.message(
        `config-changed ${JSON.stringify((event as CustomEvent<{ config: unknown }>).detail.config)}`,
      ),
    );
    await pressEditor(editor, 'nav:card_header');
    const forms = () => [
      ...(editor.shadowRoot?.querySelectorAll<HTMLElement & { data?: Record<string, unknown> }>(
        'ha-form',
      ) ?? []),
    ];
    const edit = async (key: string, next: (data: Record<string, unknown>) => unknown) => {
      const form = forms().find((candidate) => candidate.data && key in candidate.data);
      recorder.message(form ? `edit ${key}` : `no form edits ${key}`);
      form?.dispatchEvent(
        new CustomEvent('value-changed', {
          detail: { value: { ...form.data, [key]: next(form.data!) } },
          bubbles: true,
          composed: true,
        }),
      );
      await play(null, 100);
    };
    await edit('title', () => 'Family calendar');
    await edit('toolbar', (data) => ({ ...(data.toolbar as object), show: false }));
    await edit('toolbar', (data) => ({ ...(data.toolbar as object), show: true }));
    take('page card_header, after edits');
    await editorOverview(editor);
    editor.remove();
    await play(null);
    const activity = recorder.activity();
    return {
      places,
      activity: JSON.stringify(activity, null, 2),
      record: {
        // Its pages name to-dos on purpose, and what it writes is the configuration it was given.
        dom: '',
        activity: {
          ...activity,
          messages: activity.messages.filter((line) => !/^(?:config-changed|edit) /.test(line)),
        },
        loads: vi.mocked(Loader.loadTodos).mock.calls.length - loadsBefore,
        elementListeners: [...recorder.elementListeners],
        session: [...recorder.sessionCalls],
      },
    };
  } finally {
    document.body.replaceChildren();
    recorder.uninstall();
    vi.useRealTimers();
  }
}

/** Each variant's editor, recorded once for its record and its control. */
const edited = new Map<string, ReturnType<typeof recordEditor>>();

/**
 * What the editor shows and does for one variant.
 *
 * @param name - The variant's
 * @returns Its record
 */
function editorOf(name: string): ReturnType<typeof recordEditor> {
  const taking = edited.get(name) ?? recordEditor(VARIANTS.find(([each]) => each === name)![1]);
  edited.set(name, taking);
  return taking;
}

describe('the editor’s one Add', () => {
  it('is the only add button on the overview of a card without lists', async () => {
    if (!customElements.get(EDITOR_TAG)) {
      customElements.define(EDITOR_TAG, class extends CalendarCardProEditor {});
    }
    const editor = document.createElement(EDITOR_TAG) as unknown as EditorUnderTest;
    editor.hass = fakeHass(new Recorder());
    editor.setConfig(structuredClone(EDITOR_CONFIG));
    document.body.appendChild(editor);
    await editor.updateComplete;
    try {
      const adds = [...editor.shadowRoot!.querySelectorAll('.add-action')];
      expect(adds.map((add) => [add.getAttribute('data-focus'), add.textContent?.trim()])).toEqual([
        ['add', 'Add'],
      ]);
      expect(adds[0].closest('[data-heading="calendars"]')).not.toBeNull();
      const dom = serializeDocument({ 'ha-form': ['schema', 'data'] });
      expect(dom).not.toContain('add-todo-list');
    } finally {
      editor.remove();
      document.body.replaceChildren();
    }
  });
});

describe('the editor, for a card without a to-do list', () => {
  it('records the same in every place it shows', { timeout: 300_000 }, async () => {
    const byPlace = new Map<string, Map<string, string[]>>();
    const activities = new Map<string, string[]>();
    for (const [name] of VARIANTS) {
      const { places, activity } = await editorOf(name);
      for (const [place, dom] of places) {
        const variants = byPlace.get(place) ?? new Map<string, string[]>();
        variants.set(dom, [...(variants.get(dom) ?? []), name]);
        byPlace.set(place, variants);
      }
      activities.set(activity, [...(activities.get(activity) ?? []), name]);
    }
    expect(byPlace.size).toBeGreaterThan(10);
    for (const [place, variants] of byPlace) {
      const doms = [...variants];
      const text = [
        `# editor: ${place}`,
        ...doms.map(([, names], at) => `dom ${at + 1}: ${names.join(', ')}`),
        ...doms.map(([dom], at) => `## dom ${at + 1}\n${dom}`),
        '',
      ].join('\n');
      await expect(text).toMatchFileSnapshot(
        `./__snapshots__/todo-zero-impact/editor-${place.replace(/[^a-z0-9]+/gi, '-')}.txt`,
      );
    }
    const activityText = [
      '# editor: activity',
      ...[...activities].map(([, names], at) => `activity ${at + 1}: ${names.join(', ')}`),
      ...[...activities].map(([text], at) => `## activity ${at + 1}\n${text}`),
      '',
    ].join('\n');
    await expect(activityText).toMatchFileSnapshot(
      './__snapshots__/todo-zero-impact/editor-activity.txt',
    );
  });
});

describe('the editor, for a card without a to-do list, against the same build', () => {
  it('does no to-do work, whatever the card names', { timeout: 300_000 }, async () => {
    for (const [name] of VARIANTS) {
      expect(todoWork((await editorOf(name)).record, ''), name).toEqual([]);
    }
  });

  it('finds an editor that asks for a list', { timeout: 120_000 }, async () => {
    const { updated } = CalendarCardProEditor.prototype as unknown as {
      updated(...args: unknown[]): void;
    };
    let asked = false;
    vi.spyOn(
      CalendarCardProEditor.prototype as unknown as { updated(...args: unknown[]): void },
      'updated',
    ).mockImplementation(function (this: { hass: Types.Hass }, ...args) {
      updated.apply(this, args);
      if (!asked) void this.hass.callWS?.({ type: 'todo/item/list', entity_id: 'todo.chores' });
      asked = true;
    });
    const { record: work } = await recordEditor((config) => config);
    expect(todoWork(work, '')).toEqual([expect.stringMatching(/^a message: callWS /)]);
  });
});

/** Size lines in `overlay:`, at its top and in a layout's block, which the full-size card drops. */
const OVERLAY_SIZES = { card_height: '400px', time_grid: { max_height: '600px' } };

describe('the editor, for a card without a to-do list whose overlay: sets a size', () => {
  // The one record here not taken before to-dos existed: added with backlog item 608, which marks
  // such a line Not in Use on every card, so the change it makes to a card without lists is on
  // file. Recorded on feature/v7.0 before that change, the page differed from this record in the
  // two Not in Use tags and in the page note `editor-page-full-size.txt` holds, and nothing else.
  it('records Full-Size Settings', { timeout: 120_000 }, async () => {
    const { places } = await recordEditor((config) => ({ ...config, overlay: OVERLAY_SIZES }));
    const page = places.get('page full_size');
    expect(page, 'Full-Size Settings is a page of the overview').toBeDefined();
    await expect(
      ['# editor: page full_size, overlay: sets a size', page, ''].join('\n'),
    ).toMatchFileSnapshot(
      './__snapshots__/todo-zero-impact/editor-page-full-size-overlay-size.txt',
    );
  });
});
