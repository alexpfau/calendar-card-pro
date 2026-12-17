/**
 * Move Here, on a profile's page (backlog item 821, RD3 §5): a list already under another profile
 * moves through Move & Copy's review, so a move between profiles that others see differently asks
 * to be acknowledged before anything is written.
 */

import { describe, expect, it } from 'vitest';

import { lastConfig, mountEditor, reportsOf } from './helpers/editor-host';
import * as Config from '../src/config/config';
import * as Profiles from '../src/rendering/editor/profiles';

type Editor = Awaited<ReturnType<typeof mountEditor>>;

/** The editor's own methods this suite drives, as a press on their controls would. */
interface Driven {
  _open(route: { kind: 'profile'; id: string }): void;
  _addHere(id: string, entity: string): void;
  _moveCopy?: { readonly fixedTarget?: string; readonly target?: string };
}

const $ = (editor: Editor, selector: string): HTMLElement | null =>
  editor.shadowRoot!.querySelector<HTMLElement>(selector);

async function settle(editor: Editor): Promise<void> {
  await editor.updateComplete;
  await new Promise((resolve) => setTimeout(resolve));
  await editor.updateComplete;
}

async function click(editor: Editor, selector: string): Promise<void> {
  const target = $(editor, selector);
  expect(target, selector).not.toBeNull();
  target!.click();
  await settle(editor);
}

/** Anna's Chores is for one user; Ben's profile has no conditions. */
const CARD = {
  config_version: Config.CURRENT_CONFIG_VERSION,
  profiles: [
    {
      id: 'anna',
      visibility: [{ condition: 'user', users: ['u1'] }],
      calendars: ['calendar.anna'],
      todo_lists: ['todo.chores'],
    },
    { id: 'ben', calendars: ['calendar.ben'] },
  ],
};

describe('Move Here on a profile’s page', () => {
  it('opens at the review, asks to acknowledge who sees it, and moves the list on Apply', async () => {
    const editor = await mountEditor(CARD);
    const driven = editor as unknown as Driven;
    driven._open({ kind: 'profile', id: 'ben' });
    await settle(editor);
    driven._addHere('ben', 'todo.chores');
    await settle(editor);
    const before = reportsOf(editor).length;

    await click(editor, '[data-focus="profile-move-here"]');
    expect($(editor, '[data-move-dialog]')).not.toBeNull();
    // At the review, the move chosen and Ben fixed: no step before it to answer.
    expect($(editor, '.move-review')).not.toBeNull();
    const apply = () => $(editor, '[data-focus="move-next"]') as HTMLButtonElement;
    expect(apply().disabled).toBe(true);
    expect(reportsOf(editor)).toHaveLength(before);

    await click(editor, '[data-focus="check:acknowledge"]');
    expect(apply().disabled).toBe(false);
    await click(editor, '[data-focus="move-next"]');

    expect(reportsOf(editor)).toHaveLength(before + 1);
    const profiles = Profiles.toNested(lastConfig(editor)!).profiles as Array<
      Record<string, unknown>
    >;
    expect(profiles.map((profile) => [profile.id, profile.todo_lists])).toEqual([
      ['anna', undefined],
      ['ben', ['todo.chores']],
    ]);
    // It stays on Ben's page, where Move Here was pressed.
    expect($(editor, '[data-move-dialog]')).toBeNull();
    expect($(editor, '.page')?.dataset.page).toBe('profile:ben');
  });

  it('keeps the offer, and focus on it, when its review is canceled', async () => {
    const editor = await mountEditor(CARD);
    const driven = editor as unknown as Driven;
    driven._open({ kind: 'profile', id: 'ben' });
    await settle(editor);
    driven._addHere('ben', 'todo.chores');
    await settle(editor);
    const before = reportsOf(editor).length;
    await click(editor, '[data-focus="profile-move-here"]');
    await click(editor, '[data-focus="move-cancel"]');
    expect($(editor, '[data-move-dialog]')).toBeNull();
    expect(reportsOf(editor)).toHaveLength(before);
    const offer = $(editor, '[data-focus="profile-move-here"]');
    expect(offer).not.toBeNull();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(editor.shadowRoot!.activeElement).toBe(offer);
  });

  it('lets go of the profile once another is chosen on the way, and ends on the landing', async () => {
    const editor = await mountEditor({
      ...CARD,
      profiles: [...CARD.profiles, { id: 'carl', calendars: ['calendar.carl'] }],
    });
    const driven = editor as unknown as Driven;
    driven._open({ kind: 'profile', id: 'ben' });
    await settle(editor);
    driven._addHere('ben', 'todo.chores');
    await settle(editor);
    await click(editor, '[data-focus="profile-move-here"]');
    expect(driven._moveCopy?.fixedTarget).toBe('ben');
    await click(editor, '[data-focus="move-back"]');
    await click(editor, '[data-focus="move-target:carl"]');
    expect(driven._moveCopy).toMatchObject({ target: 'carl', fixedTarget: undefined });
    await click(editor, '[data-focus="move-next"]');
    await click(editor, '[data-focus="check:acknowledge"]');
    await click(editor, '[data-focus="move-next"]');
    const profiles = Profiles.toNested(lastConfig(editor)!).profiles as Array<
      Record<string, unknown>
    >;
    expect(profiles.map((profile) => [profile.id, profile.todo_lists])).toEqual([
      ['anna', undefined],
      ['ben', undefined],
      ['carl', ['todo.chores']],
    ]);
    expect($(editor, '.page')?.dataset.page ?? 'overview').not.toBe('profile:ben');
  });
});
