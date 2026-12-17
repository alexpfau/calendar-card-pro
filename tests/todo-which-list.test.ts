/**
 * "Which list?" (RD8 §3, backlog item 821): the add form a profile's + opens when the profile has
 * several lists. It offers those lists alone, each led by its profile's avatar and its own mark,
 * chooses none, and keeps Add from sending until one is picked.
 *
 * Nothing in the card opens it on its own yet, so each sidebar + here opens it through a seam
 * that hands `addSession` the seed a grouped profile's + will.
 */

import { describe, expect, it, vi } from 'vitest';

import {
  $,
  ANNA,
  type Card,
  CHORES,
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
import type { AddSeed } from '../src/todos/popover';

/** The lists the next add form offers as "Which list?", or none for the form as it was. */
let asking: readonly string[] | undefined;

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

vi.mock('../src/todos/popover', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/todos/popover')>();
  return {
    ...original,
    addSession: (...[session, seed, added]: Parameters<typeof original.addSession>) =>
      original.addSession(
        session,
        asking ? ({ ...seed, listId: undefined, choices: asking } satisfies AddSeed) : seed,
        added,
      ),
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

/** Opens Chores' + in the sidebar, asking "Which list?" of `lists`, and shows the form. */
async function ask(lists: readonly string[]) {
  const at = home();
  const card = await mount(PROFILES, at);
  asking = lists;
  const requests: Array<{ dialogTag: string; dialogParams: unknown }> = [];
  card.addEventListener('show-dialog', (ev) =>
    requests.push((ev as Event & { detail: (typeof requests)[number] }).detail),
  );
  $(card, `[data-block-key="list:${CHORES}"] .todo-add-to`)!.click();
  await settle([card]);
  asking = undefined;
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
    const { root, choices } = await ask([CHORES, ERRANDS]);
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

  it('keeps Add from sending until a list is picked, then adds to that one', async () => {
    const { at, root, draw, choices, add } = await ask([CHORES, ERRANDS]);
    const title = root.querySelector<HTMLTextAreaElement>('textarea.cell.title')!;
    title.value = 'Oil the hinges';
    title.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await draw();
    expect(add()?.disabled).toBe(true);

    choices()[1].click();
    await draw();
    expect(choices().map((choice) => choice.getAttribute('aria-checked'))).toEqual([
      'false',
      'true',
    ]);
    expect(add()?.disabled).toBe(false);
    add()!.click();
    await draw();
    expect(adds(at).map((call) => call.message.target)).toEqual([{ entity_id: ERRANDS }]);
  });
});
