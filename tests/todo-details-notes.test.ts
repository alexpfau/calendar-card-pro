/**
 * A to-do's notes in its details (backlog item 1009): read as text whose web addresses are links,
 * edited in their field once pressed beside one or from the keyboard, as an event's are. Only Home
 * Assistant is a fake.
 */

import { css } from 'lit';
import { describe, expect, it, vi } from 'vitest';

import { declarations } from './helpers/css-declarations';
import { pushed } from './helpers/todo-fakes';
import {
  CHORES,
  CHORE_ITEMS,
  details,
  home,
  notesIn,
  text,
  useMoveCard,
} from './helpers/todo-move-card';
import { todoStyles } from '../src/todos/styles';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

useMoveCard();

const MAP = 'https://www.openstreetmap.org/#map=15/52.5/13.4';
const NOTES = `Bring the ladder\n${MAP}\nAsk Ben`;
const FENCE = pushed('f1', 'Fix the fence', { description: NOTES });
const BLANK = pushed('f2', 'Paint the shed');
const MARKUP = pushed('f3', 'Sweep the porch', { description: '<br>' });
const SPACED = `  Before you start\n\n\n  - see ${MAP} first \n`;
const LIST = pushed('f4', 'Clear the gutter', { description: SPACED });
const ITEMS = [...CHORE_ITEMS, FENCE, BLANK, MARKUP, LIST];

const updates = (at: ReturnType<typeof home>) =>
  at.fake.calls
    .filter((call) => call.message.service === 'update_item')
    .map((call) => call.message.service_data);

/** The details of a to-do, with ways to press, focus and leave its notes. */
async function open(uid = 'f1') {
  const opened = await details(uid, { chores: ITEMS });
  const { root, draw } = opened;
  const field = () => root.querySelector<HTMLTextAreaElement>('textarea.notes');
  const click = async (target: Element, detail = 1) => {
    target.dispatchEvent(
      new MouseEvent('click', { bubbles: true, composed: true, cancelable: true, detail }),
    );
    await draw();
  };
  /** Presses the text beside its link, which puts the notes in their field. */
  const edit = async () => {
    await click(root.querySelector('.cell.notes .lines')!);
    return field()!;
  };
  const pointer = (type: string, target: Element) =>
    target.dispatchEvent(new PointerEvent(type, { bubbles: true, composed: true }));
  return { ...opened, field, click, edit, pointer };
}

describe('a to-do’s notes in its details', () => {
  it('links a web address where the notes can be edited, in a new tab', async () => {
    const { root, field } = await open();
    expect(field()).toBeNull();
    const link = root.querySelector<HTMLAnchorElement>('.cell.notes a')!;
    expect(link.getAttribute('href')).toBe(MAP);
    expect(link.target).toBe('_blank');
    expect(link.rel).toBe('noopener noreferrer');
    expect(notesIn(root)).toBe(NOTES);
  });

  it('keeps every space and line break the field shows, so neither is taller', async () => {
    const { root } = await open('f4');
    const lines = root.querySelector('.cell.notes .lines')!;
    expect(lines.textContent).toBe(SPACED);
    expect(lines.querySelector('a')?.getAttribute('href')).toBe(MAP);
    // The line the last break opens, which text alone does not draw.
    expect(lines.lastElementChild?.localName).toBe('br');
  });

  it('keeps a title’s room at the tile’s edge where it reads the other way than the panel', () => {
    const rooms = declarations(todoStyles(css).cssText)
      .filter((each) => each.selectors.some((at) => at.includes('.todo-check + .cell.title')))
      .map((each) => [each.selectors.join(', '), each.property, each.value]);
    expect(rooms).toEqual([
      ['.todo-joined-head > .todo-check + .cell.title', 'padding-inline-start', '0'],
      [
        '.todo-joined-head:dir(ltr) > .todo-check + .cell.title:dir(rtl), ' +
          '.todo-joined-head:dir(rtl) > .todo-check + .cell.title:dir(ltr)',
        'padding-inline',
        '14px 0',
      ],
    ]);
  });

  it('leaves a press on the link to the link', async () => {
    const { root, field, click } = await open();
    const link = root.querySelector('.cell.notes a')!;
    // Nothing here opens a tab, so the press is only heard.
    link.addEventListener('click', (ev) => ev.preventDefault());
    await click(link);
    expect(field()).toBeNull();
  });

  it('edits them from a press beside the link, with focus in the field', async () => {
    const { root, edit } = await open();
    const field = await edit();
    expect(field.value).toBe(NOTES);
    expect(root.activeElement).toBe(field);
    expect(root.querySelector('.cell.notes a')).toBeNull();
  });

  it('edits them from the button the keyboard reaches, with the caret at their end', async () => {
    const { root, field, click } = await open();
    const button = root.querySelector<HTMLButtonElement>('.cell.notes button.reveal')!;
    expect(button.getAttribute('aria-label')).toBe('Edit: Notes');
    button.focus();
    expect(root.activeElement).toBe(button);
    // A key's click has no point.
    await click(button, 0);
    expect(root.activeElement).toBe(field());
    expect(field()!.selectionStart).toBe(NOTES.length);
  });

  it.each([
    ['none', 'f2', ''],
    ['notes that would draw as nothing', 'f3', '<br>'],
  ])('starts in the field with %s, and keeps it while words are typed', async (_, uid, value) => {
    const { root, field, draw, type } = await open(uid);
    const box = field()!;
    expect(box.value).toBe(value);
    expect(box.placeholder).toBe('Notes');
    box.focus();
    await type('textarea.notes', 'Two coats');
    expect(field()).toBe(box);
    expect(root.activeElement).toBe(box);
    box.blur();
    await draw();
    expect(field()).toBeNull();
    expect(notesIn(root)).toBe('Two coats');
  });

  it('keeps a draft, its field and its focus through a list update, and saves it', async () => {
    const { at, root, edit, field, type, draw, press } = await open();
    const box = await edit();
    await type('textarea.notes', `Bring the saw\n${MAP}`);
    at.fake.push(CHORES, [...ITEMS, pushed('f9', 'Rake the leaves')]);
    await draw();
    expect(field()).toBe(box);
    expect(root.activeElement).toBe(box);
    expect(box.value).toBe(`Bring the saw\n${MAP}`);
    // Left, the draft reads as the notes will, its address a link again.
    box.blur();
    await draw();
    expect(root.querySelector('.cell.notes a')?.getAttribute('href')).toBe(MAP);
    expect(notesIn(root)).toBe(`Bring the saw\n${MAP}`);
    // Pressed again, it goes on from the draft, still checked against the notes as stored.
    await edit();
    await type('textarea.notes', `Bring the saw, Ben\n${MAP}`);
    await press('Save');
    expect(updates(at)).toEqual([{ item: 'f1', description: `Bring the saw, Ben\n${MAP}` }]);
  });

  it('checks a draft against the notes as typing began, though they were left and pressed again', async () => {
    const { at, root, edit, field, type, draw, press } = await open();
    await edit();
    await type('textarea.notes', 'Bring the saw');
    at.fake.push(CHORES, [...CHORE_ITEMS, { ...FENCE, description: 'Bring gloves' }]);
    await draw();
    field()!.blur();
    await draw();
    await edit();
    await type('textarea.notes', 'Bring the saw and gloves');
    await press('Save');
    expect(updates(at)).toEqual([]);
    expect(text(root.querySelector('.error'))).toContain('Not saved');
  });

  it('keeps the field until a press that leaves it has ended, so Save stays under it', async () => {
    const { at, edit, field, type, draw, button, click, pointer } = await open();
    const box = await edit();
    await type('textarea.notes', 'Bring the saw');
    const save = button('Save')!;
    pointer('pointerdown', save);
    box.blur();
    await draw();
    expect(field()).toBe(box);
    pointer('pointerup', save);
    await draw();
    expect(field()).toBe(box);
    await click(save);
    expect(field()).toBeNull();
    expect(updates(at)).toEqual([{ item: 'f1', description: 'Bring the saw' }]);
  });

  it('reads them again once a press on an empty part of the popover has ended', async () => {
    const { root, edit, field, draw, click, pointer } = await open();
    const box = await edit();
    const panel = root.querySelector('.panel')!;
    pointer('pointerdown', panel);
    box.blur();
    await draw();
    expect(field()).toBe(box);
    await click(panel);
    expect(field()).toBeNull();
    expect(notesIn(root)).toBe(NOTES);
  });

  it.each([
    ['the keyboard', false],
    ['a press', true],
  ])('reads on where the field was, once %s has left it', async (_, pressed) => {
    const { root, edit, draw, click, pointer } = await open();
    const box = await edit();
    const panel = root.querySelector('.panel')!;
    box.scrollTop = 90;
    if (pressed) pointer('pointerdown', panel);
    box.blur();
    await draw();
    if (pressed) await click(panel);
    expect(root.querySelector('.todo-notes-read')!.scrollTop).toBe(90);
  });

  it('keeps the field while only the window has lost the focus', async () => {
    const { root, edit, field, draw } = await open();
    const box = await edit();
    box.dispatchEvent(new FocusEvent('blur'));
    await draw();
    expect(root.activeElement).toBe(box);
    expect(field()).toBe(box);
  });
});
