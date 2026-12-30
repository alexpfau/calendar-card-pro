/**
 * Move Here, on a profile's page (backlog item 821, RD3 §5): a list already under another profile
 * moves through Move & Copy's review, so a move between profiles that others see differently asks
 * to be acknowledged before anything is written. And the review itself, as Move & Copy draws it:
 * Who Sees It first, then each calendar or list beside what it will look like.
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

  it('opens the review at once where more viewers would see the list, and only there', async () => {
    const [anna, ben] = CARD.profiles;
    for (const [profiles, isAsked] of [
      [CARD.profiles, true],
      [[{ ...anna, visibility: undefined }, ben], false],
      [[anna, { ...ben, visibility: anna.visibility }], false],
    ] as const) {
      const editor = await mountEditor({ ...CARD, profiles });
      const driven = editor as unknown as Driven;
      driven._open({ kind: 'profile', id: 'ben' });
      await settle(editor);
      const before = reportsOf(editor).length;
      driven._addHere('ben', 'todo.chores');
      await settle(editor);
      expect($(editor, '.move-review') !== null).toBe(isAsked);
      expect($(editor, '[data-focus="profile-move-here"]')).not.toBeNull();
      expect(reportsOf(editor)).toHaveLength(before);
    }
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

describe('Move & Copy’s review', () => {
  /**
   * Opens Move & Copy from All Calendars & Lists, its one home (A34).
   *
   * @param editor - The editor
   */
  async function openMoveCopy(editor: Editor): Promise<void> {
    if ($(editor, '[data-sources-page]') === null)
      await click(editor, '[data-focus="all-sources"]');
    await click(editor, '[data-focus="sources-move-copy"]');
  }

  /** Anna's calendar, through every step, to Ben. */
  async function reviewAnnaToBen(editor: Editor): Promise<void> {
    await openMoveCopy(editor);
    await click(editor, '[data-focus="move-action:move"]');
    await click(editor, '[data-focus="move-next"]');
    await click(editor, '[data-group="anna"] [data-source^="entry:"] input');
    await click(editor, '[data-focus="move-next"]');
    await click(editor, '[data-focus="move-target:ben"]');
    await click(editor, '[data-focus="move-next"]');
  }

  it('keeps the name of the calendar that named the profile before the move emptied it', async () => {
    const [anna, ben] = CARD.profiles;
    const editor = await mountEditor({
      ...CARD,
      profiles: [
        { ...anna, calendars: [{ entity: 'calendar.anna', name: 'School' }], todo_lists: [] },
        ben,
      ],
    });
    await reviewAnnaToBen(editor);
    await click(editor, '[data-focus="check:acknowledge"]');
    await click(editor, '[data-focus="move-next"]');

    expect($(editor, '[data-move-emptied="anna"] > span')?.textContent).toBe(
      'School holds no calendars or lists now.',
    );
    expect($(editor, '[data-focus="move-emptied-remove:anna"]')?.textContent?.trim()).toBe(
      'Remove School',
    );
  });

  it('never names an emptied profile by its id, in its row or in the notice its removal leaves', async () => {
    // Backlog item 1068: the profile's id, `demo_leo`, showed where its name belongs.
    const [anna, ben] = CARD.profiles;
    const editor = await mountEditor({
      ...CARD,
      profiles: [
        {
          ...anna,
          id: 'demo_leo',
          calendars: [{ entity: 'calendar.anna', name: 'Leo' }],
          todo_lists: [],
        },
        ben,
      ],
    });
    await openMoveCopy(editor);
    await click(editor, '[data-focus="move-action:move"]');
    await click(editor, '[data-focus="move-next"]');
    await click(editor, '[data-group="demo_leo"] [data-source^="entry:"] input');
    await click(editor, '[data-focus="move-next"]');
    await click(editor, '[data-focus="move-target:ben"]');
    await click(editor, '[data-focus="move-next"]');
    await click(editor, '[data-focus="check:acknowledge"]');
    await click(editor, '[data-focus="move-next"]');
    await click(editor, '[data-focus="back-top"]');

    const row = $(editor, '[data-focus="profile-row:demo_leo"]');
    expect(row).not.toBeNull();
    expect(row!.textContent).toContain('Leo');
    expect(row!.textContent).not.toContain('demo_leo');
    expect(row!.getAttribute('aria-label') ?? '').not.toContain('demo_leo');

    await click(editor, '[data-focus="move-emptied-remove:demo_leo"]');
    expect($(editor, '.status-text')?.textContent).toBe('Removed Leo from this card.');
  });

  it('keeps a moved name through its own write’s echo, and forgets it for another card', async () => {
    const [anna, ben] = CARD.profiles;
    const editor = await mountEditor({
      ...CARD,
      profiles: [
        {
          ...anna,
          id: 'demo_leo',
          calendars: [{ entity: 'calendar.anna', name: 'Leo' }],
          todo_lists: [],
        },
        ben,
      ],
    });
    await openMoveCopy(editor);
    await click(editor, '[data-focus="move-action:move"]');
    await click(editor, '[data-focus="move-next"]');
    await click(editor, '[data-group="demo_leo"] [data-source^="entry:"] input');
    await click(editor, '[data-focus="move-next"]');
    await click(editor, '[data-focus="move-target:ben"]');
    await click(editor, '[data-focus="move-next"]');
    await click(editor, '[data-focus="check:acknowledge"]');
    await click(editor, '[data-focus="move-next"]');
    await click(editor, '[data-focus="back-top"]');

    // Home Assistant answers the write with what it holds.
    editor.setConfig(lastConfig(editor)!);
    await settle(editor);
    expect($(editor, '[data-focus="profile-row:demo_leo"]')?.textContent).toContain('Leo');
    expect($(editor, '[data-move-emptied="demo_leo"]')).not.toBeNull();

    // Another card, with an unnamed `demo_leo` of its own.
    editor.setConfig({
      config_version: Config.CURRENT_CONFIG_VERSION,
      profiles: [{ id: 'demo_leo' }, { id: 'ben', calendars: ['calendar.ben'] }],
    });
    await settle(editor);
    const row = $(editor, '[data-focus="profile-row:demo_leo"]');
    expect(row?.textContent).toContain('Demo Leo');
    expect(row?.textContent?.replace('Demo Leo', '')).not.toContain('Leo');
    expect($(editor, '[data-move-emptied="demo_leo"]')).toBeNull();
  });

  it('forgets a moved name for another card holding the very same profiles', async () => {
    const [anna, ben] = CARD.profiles;
    const editor = await mountEditor({
      ...CARD,
      profiles: [
        {
          ...anna,
          id: 'demo_leo',
          calendars: [{ entity: 'calendar.anna', name: 'Leo' }],
          todo_lists: [],
        },
        ben,
      ],
    });
    await openMoveCopy(editor);
    await click(editor, '[data-focus="move-action:move"]');
    await click(editor, '[data-focus="move-next"]');
    await click(editor, '[data-group="demo_leo"] [data-source^="entry:"] input');
    await click(editor, '[data-focus="move-next"]');
    await click(editor, '[data-focus="move-target:ben"]');
    await click(editor, '[data-focus="move-next"]');
    await click(editor, '[data-focus="check:acknowledge"]');
    await click(editor, '[data-focus="move-next"]');
    await click(editor, '[data-focus="back-top"]');
    expect($(editor, '[data-move-emptied="demo_leo"]')).not.toBeNull();

    // Another card: the same profiles, only its title differs.
    editor.setConfig({ ...lastConfig(editor)!, title: 'Another Card' });
    await settle(editor);
    const row = $(editor, '[data-focus="profile-row:demo_leo"]');
    expect(row?.textContent).toContain('Demo Leo');
    expect(row?.textContent?.replace('Demo Leo', '')).not.toContain('Leo');
    expect($(editor, '[data-move-emptied="demo_leo"]')).toBeNull();
  });

  it('uses the current profile name in the notice and Remove button after a rename', async () => {
    const [anna, ben] = CARD.profiles;
    const editor = await mountEditor({
      ...CARD,
      profiles: [{ ...anna, name: 'School', todo_lists: [] }, ben],
    });
    await reviewAnnaToBen(editor);
    await click(editor, '[data-focus="check:acknowledge"]');
    await click(editor, '[data-focus="move-next"]');
    await click(editor, '[data-focus="src-head:anna"]');
    const form = $(editor, '[data-focus="profile-name"] ha-form');
    expect(form).not.toBeNull();
    form!.dispatchEvent(
      new CustomEvent('value-changed', { detail: { value: { name: 'New name' } }, bubbles: true }),
    );
    await settle(editor);
    await click(editor, '[data-focus="back-top"]');

    expect($(editor, '[data-move-emptied="anna"] > span')?.textContent).toBe(
      'New name holds no calendars or lists now.',
    );
    expect($(editor, '[data-focus="move-emptied-remove:anna"]')?.textContent?.trim()).toBe(
      'Remove New name',
    );
  });

  it('lets a word badge use the comparison cell’s remaining space with or without an avatar', async () => {
    const [anna, ben] = CARD.profiles;
    const editor = await mountEditor({
      ...CARD,
      profiles: [
        { ...anna, calendars: [{ entity: 'calendar.anna', label: 'Health' }] },
        { ...ben, avatar: 'none' },
      ],
    });
    await reviewAnnaToBen(editor);
    const prefixes = [...editor.shadowRoot!.querySelectorAll('.move-prefix')];
    expect(prefixes.map((prefix) => !!prefix.querySelector('.ccp-avatar'))).toEqual([true, false]);
    for (const prefix of prefixes) {
      const badge = prefix.querySelector('.cal-badge-text')!;
      expect(badge.textContent?.trim()).toBe('Health');
      expect(getComputedStyle(prefix).maxInlineSize).toBe('100%');
      expect(getComputedStyle(badge).maxInlineSize).toBe('100%');
    }
  });

  it('says who sees it first, then compares each calendar now and after, in consequence order', async () => {
    const editor = await mountEditor(CARD);
    await reviewAnnaToBen(editor);
    const parts = [
      ...editor.shadowRoot!.querySelectorAll<HTMLElement>(
        '.move-review > [data-review], .move-review > [data-compare]',
      ),
    ].map((part) => part.dataset.review ?? 'compare');
    expect(parts).toEqual(['who', 'compare', 'stays']);
    // The acknowledgment sits inside the warning that asks for it.
    expect(
      $(editor, '[data-review="who"].warning [data-focus="check:acknowledge"]'),
    ).not.toBeNull();
    const table = $(editor, '[data-compare] .move-compare-table')!;
    const heads = [...table.querySelectorAll('thead th')].map((th) =>
      th.querySelector('.move-compare-who > span:last-child')?.textContent?.trim(),
    );
    // Named, without Home Assistant's names, after their first calendars.
    expect(heads).toEqual(['calendar.anna', 'calendar.ben']);
    const rows = [...table.querySelectorAll<HTMLElement>('tbody tr')].map((row) => [
      row.dataset.look,
      row.className,
      [...row.querySelectorAll('td')].map((cell) => cell.textContent!.replace(/\s+/g, ' ').trim()),
    ]);
    expect(rows.map(([look, className]) => [look, className])).toEqual([
      ['visibility', 'changed'],
      // Neither writes a color: Ben, the first holding a calendar once Anna holds none, draws the
      // card's accent Anna drew (DESIGN A22).
      ['color', 'same'],
      ['avatar', 'changed'],
      ['chip', 'changed'],
      ['lane', 'changed'],
    ]);
    expect(rows[0][2]).toEqual(['1 condition', 'Everyone']);
    expect(rows[1][2]).toEqual([
      "Automatic · Home Assistant's primary color",
      "Automatic · Home Assistant's primary color, no change",
    ]);
  });

  it('says a move out of a profile everyone sees narrows, and Show Twice narrows nothing', async () => {
    const editor = await mountEditor(CARD);
    const who = () => $(editor, '[data-review="who"] .move-review-text')!.textContent!;
    const through = async (action: string) => {
      await openMoveCopy(editor);
      await click(editor, `[data-focus="move-action:${action}"]`);
      await click(editor, '[data-focus="move-next"]');
      await click(editor, '[data-group="ben"] [data-source^="entry:"] input');
      await click(editor, '[data-focus="move-next"]');
      await click(editor, '[data-focus="move-target:anna"]');
      await click(editor, '[data-focus="move-next"]');
    };
    await through('move');
    expect(who()).toContain('fewer people');
    await click(editor, '[data-focus="move-cancel"]');
    await through('twice');
    expect(who()).toBe('No change.');
  });

  it('marks a pointer as the last input, which hides a moved-to title’s ring', async () => {
    const editor = await mountEditor(CARD);
    const inside = $(editor, '[data-focus="add"]')!;
    inside.dispatchEvent(new Event('pointerdown', { bubbles: true, composed: true }));
    expect(editor.hasAttribute('pointer')).toBe(true);
    inside.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, composed: true }),
    );
    expect(editor.hasAttribute('pointer')).toBe(false);
  });
});
