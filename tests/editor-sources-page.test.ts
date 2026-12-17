/**
 * All Calendars & Lists on the mounted editor (backlog item 852): every profile's head with its
 * calendars and lists, each moved by its handle within its profile or into another one, the
 * question a move that widens who sees something asks, a row's ⋮, and Move & Copy carrying the
 * page's search. Select is gone.
 */

import { afterEach, describe, expect, it } from 'vitest';

import { fakeHass, lastConfig, mountEditor } from './helpers/editor-host';
import type { EditorElement } from './helpers/editor-host';

type Raw = Record<string, unknown>;
type Page = EditorElement &
  HTMLElement & {
    _openAllSources(opener: string): void;
    _moveCopy?: { query: string; only: string };
    updateComplete: Promise<unknown>;
  };

const roots: HTMLElement[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) root.remove();
});

const state = (id: string, name: string) => ({
  entity_id: id,
  state: 'off',
  attributes: { friendly_name: name },
});
const hass = fakeHass({
  states: {
    'calendar.anna': state('calendar.anna', 'Anna'),
    'calendar.work': state('calendar.work', 'Work'),
    'calendar.ben': state('calendar.ben', 'Ben'),
    'todo.anna': state('todo.anna', 'Errands'),
  },
} as never);

/** Anna is seen by one user only; Ben by everyone; Leo holds nothing. */
const CARD = {
  type: 'custom:calendar-card-pro',
  config_version: 7,
  profiles: [
    {
      id: 'anna',
      name: 'Anna',
      visibility: [{ condition: 'user', users: ['u1'] }],
      calendars: ['calendar.anna', 'calendar.work'],
      todo_lists: ['todo.anna'],
    },
    { id: 'ben', name: 'Ben', calendars: ['calendar.ben'] },
    { id: 'leo', name: 'Leo' },
  ],
};

async function open(config: unknown = CARD): Promise<Page> {
  const editor = (await mountEditor(config, { hass })) as unknown as Page;
  roots.push(editor);
  editor._openAllSources('all-sources');
  await editor.updateComplete;
  return editor;
}

const root = (editor: Page) => editor.shadowRoot!;
const $ = (editor: Page, selector: string) => root(editor).querySelector<HTMLElement>(selector);
/** The row named so, by its title. */
const rowOf = (editor: Page, name: string) =>
  [...root(editor).querySelectorAll<HTMLElement>('[data-src]')].find(
    (row) => row.querySelector('.cal-title')?.textContent?.trim() === name,
  )!;
const handleOf = (editor: Page, name: string) =>
  $(editor, `[data-focus="src-handle:${rowOf(editor, name).dataset.src}"]`)!;
async function key(editor: Page, target: HTMLElement, name: string): Promise<void> {
  target.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, composed: true }));
  await editor.updateComplete;
}
const profiles = (editor: Page) => lastConfig(editor)?.profiles as Raw[] | undefined;

describe('the page', () => {
  it('draws each profile’s head with what it holds, and no Select', async () => {
    const editor = await open();
    const heads = [...root(editor).querySelectorAll('[data-src-head]')].map((head) =>
      [head.querySelector('.src-head-name'), head.querySelector('.src-head-count')]
        .map((part) => part?.textContent?.trim())
        .join(' ')
        .trim(),
    );
    expect(heads).toEqual(['Anna 2 calendars · 1 list', 'Ben 1 calendar', 'Leo']);
    expect(root(editor).querySelector('.src-empty')?.textContent?.trim()).toBe(
      'No calendars or lists yet.',
    );
    expect($(editor, '[data-focus="sources-select"]')).toBeNull();
    expect(root(editor).querySelectorAll('.src-handle')).toHaveLength(4);
  });

  it('hides the handles while a search narrows the list, and says so', async () => {
    const editor = await open();
    const search = $(editor, '[data-focus="sources-only-search"]') as HTMLInputElement;
    search.value = 'work';
    search.dispatchEvent(new Event('input'));
    await editor.updateComplete;
    expect(root(editor).querySelectorAll('[data-src]')).toHaveLength(1);
    expect(root(editor).querySelectorAll('.src-handle')).toHaveLength(0);
    expect(root(editor).textContent).toContain(
      'Show all, with no search, to drag calendars and lists.',
    );
  });

  it('hides the handles while a chip narrows the list too', async () => {
    const editor = await open();
    $(editor, '[data-focus="sources-only:list"]')!.click();
    await editor.updateComplete;
    expect(root(editor).querySelectorAll('[data-src]')).toHaveLength(1);
    expect(root(editor).querySelectorAll('.src-handle')).toHaveLength(0);
  });

  it('opens Move & Copy with the page’s search and chip', async () => {
    const editor = await open();
    const search = $(editor, '[data-focus="sources-only-search"]') as HTMLInputElement;
    search.value = 'an';
    search.dispatchEvent(new Event('input'));
    await editor.updateComplete;
    $(editor, '[data-focus="sources-only:calendar"]')!.click();
    await editor.updateComplete;
    $(editor, '[data-focus="sources-move-copy"]')!.click();
    await editor.updateComplete;
    expect(editor._moveCopy).toMatchObject({ query: 'an', only: 'calendar' });
  });
});

describe('the handle', () => {
  it('walks every place across profiles from the keyboard, writing only on the drop', async () => {
    const editor = await open();
    const ben = handleOf(editor, 'Ben');
    await key(editor, ben, ' ');
    expect(ben.getAttribute('aria-pressed')).toBe('true');
    // Ben's own place, then Leo's one: the line says where it would land and what it takes.
    await key(editor, ben, 'ArrowDown');
    expect($(editor, '[data-grab-status]')?.textContent).toContain('Ben: Under Leo, 1 of 1.');
    expect(lastConfig(editor)).toBeUndefined();
    await key(editor, ben, ' ');
    expect(profiles(editor)).toEqual([
      CARD.profiles[0],
      { id: 'ben', name: 'Ben' },
      { id: 'leo', name: 'Leo', calendars: ['calendar.ben'] },
    ]);
    expect($(editor, '.status-bar')?.textContent).toContain('Moved Ben: Under Leo, 1 of 1');
  });

  it('reorders within its profile, and Escape puts it back writing nothing', async () => {
    const editor = await open();
    const work = handleOf(editor, 'Work');
    await key(editor, work, ' ');
    await key(editor, work, 'ArrowUp');
    await key(editor, work, 'Escape');
    expect(lastConfig(editor)).toBeUndefined();
    expect(work.getAttribute('aria-pressed')).toBe('false');
    await key(editor, work, ' ');
    await key(editor, work, 'ArrowUp');
    await key(editor, work, ' ');
    expect(profiles(editor)?.[0].calendars).toEqual(['calendar.work', 'calendar.anna']);
  });

  it('asks first where more people may see it, Cancel writing nothing and Move moving it', async () => {
    const editor = await open();
    const work = handleOf(editor, 'Work');
    await key(editor, work, ' ');
    // Anna's second place is its own; Ben's first is next.
    await key(editor, work, 'ArrowDown');
    expect($(editor, '[data-grab-status]')?.textContent).toContain(
      'More people may see it there, so dropping it asks first.',
    );
    await key(editor, work, ' ');
    const question = $(editor, '[data-src-question]')!;
    expect(question.textContent).toContain(
      'Who Sees It for Work changes from Anna’s to Ben’s, so other people may see these events.',
    );
    expect(lastConfig(editor)).toBeUndefined();
    // Escape is Cancel: nothing written, the row back where it was.
    await key(editor, question, 'Escape');
    expect($(editor, '[data-src-question]')).toBeNull();
    expect(lastConfig(editor)).toBeUndefined();
    await key(editor, work, ' ');
    await key(editor, work, 'ArrowDown');
    await key(editor, work, ' ');
    $(editor, '[data-focus="src-question-move"]')!.click();
    await editor.updateComplete;
    expect(profiles(editor)?.[1]).toEqual({
      id: 'ben',
      name: 'Ben',
      calendars: ['calendar.work', 'calendar.ben'],
    });
  });

  it('takes a tap on a handle as a click, which picks the row up, and leaves every handle working', async () => {
    const editor = await open();
    const ben = handleOf(editor, 'Ben');
    const pointer = (type: string) =>
      ben.dispatchEvent(
        new PointerEvent(type, { pointerId: 1, isPrimary: true, button: 0, bubbles: true }),
      );
    pointer('pointerdown');
    pointer('pointerup');
    ben.click();
    await editor.updateComplete;
    expect(ben.getAttribute('aria-pressed')).toBe('true');
    // Escape anywhere on the page puts it back; then a second tap picks it up again.
    root(editor)
      .querySelector('.page-title')!
      .dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }),
      );
    await editor.updateComplete;
    expect(ben.getAttribute('aria-pressed')).toBe('false');
    pointer('pointerdown');
    pointer('pointerup');
    ben.click();
    await editor.updateComplete;
    expect(ben.getAttribute('aria-pressed')).toBe('true');
  });

  it('puts the question’s row back when the search changes, writing nothing', async () => {
    const editor = await open();
    const work = handleOf(editor, 'Work');
    await key(editor, work, ' ');
    await key(editor, work, 'ArrowDown');
    await key(editor, work, ' ');
    expect($(editor, '[data-src-question]')).not.toBeNull();
    const search = $(editor, '[data-focus="sources-only-search"]') as HTMLInputElement;
    search.value = 'anna';
    search.dispatchEvent(new Event('input'));
    await editor.updateComplete;
    expect($(editor, '[data-src-question]')).toBeNull();
    expect(lastConfig(editor)).toBeUndefined();
  });

  it('lets go of the question on leaving the page, and offers Copy Settings only with settings', async () => {
    const editor = await open();
    const work = handleOf(editor, 'Work');
    await key(editor, work, ' ');
    await key(editor, work, 'ArrowDown');
    await key(editor, work, ' ');
    expect($(editor, '[data-src-question]')).not.toBeNull();
    $(editor, '[data-focus="src-head:anna"]')!.click();
    await editor.updateComplete;
    expect($(editor, '[data-page="profile:anna"]')).not.toBeNull();
    // Whatever way it comes back, the question is gone: leaving let go of it.
    expect((editor as unknown as { _sources: { ask?: unknown } })._sources.ask).toBeUndefined();
    expect(lastConfig(editor)).toBeUndefined();
    editor._openAllSources('all-sources');
    await editor.updateComplete;
    // Move & Copy, opened while the question asks, lets go of it too.
    const again = handleOf(editor, 'Work');
    await key(editor, again, ' ');
    await key(editor, again, 'ArrowDown');
    await key(editor, again, ' ');
    expect($(editor, '[data-src-question]')).not.toBeNull();
    $(editor, '[data-focus="sources-move-copy"]')!.click();
    await editor.updateComplete;
    expect((editor as unknown as { _sources: { ask?: unknown } })._sources.ask).toBeUndefined();
    (editor as unknown as { _moveCopy?: unknown })._moveCopy = undefined;
    await editor.updateComplete;
    const row = rowOf(editor, 'Work').dataset.src!;
    $(editor, `[data-focus="more:src:${row}"]`)!.click();
    await editor.updateComplete;
    expect(($(editor, `[data-focus="strip:src:${row}:copy"]`) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });

  it('moves up and down among its profile’s from its ⋮', async () => {
    const editor = await open();
    const work = rowOf(editor, 'Work').dataset.src!;
    $(editor, `[data-focus="more:src:${work}"]`)!.click();
    await editor.updateComplete;
    expect(($(editor, `[data-focus="strip:src:${work}:down"]`) as HTMLButtonElement).disabled).toBe(
      true,
    );
    $(editor, `[data-focus="strip:src:${work}:up"]`)!.click();
    await editor.updateComplete;
    expect(profiles(editor)?.[0].calendars).toEqual(['calendar.work', 'calendar.anna']);
  });
});
