/**
 * "Which list?" (RD8 §3, backlog item 821): the add form a profile's + opens when the profile has
 * several lists. It offers those lists alone, each led by its profile's avatar and its own mark,
 * chooses none, and keeps Add from sending until one is picked.
 *
 * A grouped profile's block in the sidebar opens it from its + (`profile-groups.ts` › `whichList`).
 */

import { describe, expect, it, vi } from 'vitest';

import {
  $,
  ANNA,
  CHORES,
  type Card,
  ERRANDS,
  LIST_CARD,
  SHOPPING,
  adds,
  home,
  mount,
  text,
  useMoveCard,
} from './helpers/todo-move-card';
import { settle } from './helpers/zero-impact';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

useMoveCard();

/** Ben holds a calendar and two lists, the household one. */
const PROFILES = {
  ...LIST_CARD,
  config_version: 7,
  entities: undefined,
  todo_lists: undefined,
  profiles: [
    {
      id: 'ben',
      name: 'Ben',
      color: '#3f51b5',
      calendars: [ANNA],
      todo_lists: [CHORES, ERRANDS],
    },
    { id: 'household', name: 'Household', todo_lists: [SHOPPING] },
  ],
};

/** Opens Ben's + in the sidebar, which asks "Which list?" of his lists, and shows the form. */
async function ask() {
  const at = home();
  const card = await mount(PROFILES, at);
  const requests: Array<{ dialogTag: string; dialogParams: unknown }> = [];
  card.addEventListener('show-dialog', (ev) =>
    requests.push((ev as Event & { detail: (typeof requests)[number] }).detail),
  );
  $(card, '[data-block-key="profile:ben"] .todo-add-to')!.click();
  await settle([card]);
  const request = requests[requests.length - 1];
  const element = document.createElement(request.dialogTag) as Card & {
    showDialog(params: unknown): void;
  };
  element.hass = at.hass;
  element.showDialog(request.dialogParams);
  document.body.appendChild(element);
  await settle([element, card]);
  const root = element.shadowRoot!;
  const draw = () => settle([element, card]);
  const choices = () => [...root.querySelectorAll<HTMLButtonElement>('.todo-which-choice')];
  const add = () =>
    [...root.querySelectorAll<HTMLButtonElement>('button')].find((each) => text(each) === 'Add');
  return { at, card, root, draw, choices, add };
}

describe('Which list?', () => {
  it('offers the profile’s lists alone, each led by its avatar, none chosen', async () => {
    const { root, choices } = await ask();
    expect(text(root.querySelector('.todo-which-label'))).toBe('Which list?');
    expect(choices().map((choice) => choice.dataset.list)).toEqual([CHORES, ERRANDS]);
    expect(choices().map((choice) => text(choice.querySelector('.todo-which-name')))).toEqual([
      'Chores',
      'Errands',
    ]);
    expect(choices().map((choice) => choice.getAttribute('aria-checked'))).toEqual([
      'false',
      'false',
    ]);
    // Each choice leads with its profile's avatar, as its rows do (`list-avatar.ts`).
    for (const choice of choices()) {
      const avatar = choice.querySelector('.ccp-avatar.row-avatar');
      expect(avatar, choice.dataset.list).not.toBeNull();
      expect(avatar!.classList).toContain('ccp-avatar-initials');
      expect(text(avatar)).toBe('B');
    }
    // No List row beside it.
    expect(root.querySelector('.cell.calendar')).toBeNull();
  });

  it('fades Add and keeps it from sending until a list is picked, then adds to that one', async () => {
    const { at, root, draw, choices, add } = await ask();
    const title = root.querySelector<HTMLTextAreaElement>('textarea.cell.title')!;
    title.value = 'Oil the hinges';
    title.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await draw();
    expect(add()?.disabled).toBe(true);
    expect(getComputedStyle(add()!).opacity).toBe('0.5');

    choices()[1].click();
    await draw();
    expect(choices().map((choice) => choice.getAttribute('aria-checked'))).toEqual([
      'false',
      'true',
    ]);
    expect(add()?.disabled).toBe(false);
    expect(getComputedStyle(add()!).opacity).not.toBe('0.5');
    add()!.click();
    await draw();
    expect(adds(at).map((call) => call.message.target)).toEqual([{ entity_id: ERRANDS }]);
  });
});
