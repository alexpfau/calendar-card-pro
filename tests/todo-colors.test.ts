/**
 * The colors lists take where their entries write none (spec §17.2): each a palette entry clear of
 * the calendars' colors, and of the colors other lists already have while the palette has one
 * left, so two lists never draw in one color on a card that holds fewer lists than the palette.
 * Every name is invented.
 */

import { describe, expect, it } from 'vitest';

import type * as Types from '../src/config/types';
import { automaticColors } from '../src/rendering/editor/todo-list';
import { listColorTokens, listColors } from '../src/todos/colors';

const U = undefined;
/** The calendars of a family card of six: pink, indigo, orange, green, brown and blue-gray. */
const SIX = ['#e91e63', '#3f51b5', '#ff9800', '#4caf50', '#795548', '#607d8b'];

describe('a list’s automatic color', () => {
  it('is never one another list already has while the palette holds an unused one', () => {
    // Purple and cyan are the two clear of all six; the third takes the farthest left unused.
    expect(listColorTokens([U, U, U], SIX)).toEqual(['purple', 'cyan', 'deep-orange']);
    // A list's own color counts as had, a theme color by name or by value alike, or as the
    // palette writes it.
    expect(listColorTokens(['var(--purple-color)', U], [])).toEqual([U, 'pink']);
    expect(listColorTokens(['#926bc7', U, U], [])).toEqual([U, 'pink', 'teal']);
    expect(listColorTokens(['purple', U], [])).toEqual([U, 'pink']);
    expect(listColorTokens(['var( --purple-color )', U], [])).toEqual([U, 'pink']);
    expect(listColorTokens(['rgb(146, 107, 199)', U], [])).toEqual([U, 'pink']);
    expect(listColorTokens(['rgba(146, 107, 199, 1)', U], [])).toEqual([U, 'pink']);
    expect(listColorTokens(['#926bc7ff', U], [])).toEqual([U, 'pink']);
    expect(
      listColorTokens(
        ['color-mix(in srgb,var(--cyan-color) 77%,var(--primary-text-color))', U, U],
        SIX,
      ),
    ).toEqual([U, 'purple', 'deep-orange']);
    const cyan = 'color-mix(in srgb, var(--cyan-color) 77%, var(--primary-text-color))';
    expect(listColorTokens([U, U, cyan], SIX)).toEqual(['purple', 'deep-orange', U]);
    // Past the palette's eight, colors come round again.
    expect(listColorTokens(Array(9).fill(U), [])).toEqual([
      'purple',
      'pink',
      'teal',
      'deep-orange',
      'indigo',
      'cyan',
      'brown',
      'blue-grey',
      'purple',
    ]);
  });

  it('stays as it was on every card whose lists never shared one', () => {
    const cases: Array<[Array<string | undefined>, string[], Array<string | undefined>]> = [
      [[U], [], ['purple']],
      [
        Array(8).fill(U),
        [],
        ['purple', 'pink', 'teal', 'deep-orange', 'indigo', 'cyan', 'brown', 'blue-grey'],
      ],
      [[U, U, U], ['var(--primary-color)'], ['purple', 'pink', 'teal']],
      [
        [U, U, U, U],
        ['#e91e63', '#3f51b5'],
        ['purple', 'teal', 'deep-orange', 'cyan'],
      ],
      [[U, '#123456', U], ['var(--primary-color)'], ['purple', U, 'pink']],
      // A color of its own near a palette entry, never one: the entry stays free.
      [[U, '#f44336', U, U], [], ['purple', U, 'pink', 'teal']],
      [[U, '#9370c0', U], [], ['purple', U, 'pink']],
      // A translucent one is not the opaque entry it shares channels with.
      [[U, 'rgba(146, 107, 199, 0)'], [], ['purple', U]],
      [[U, 'rgb(146 107 199 / 50%)'], [], ['purple', U]],
      [[U, '#926bc700'], [], ['purple', U]],
      [[U, '#926bc780', U], [], ['purple', U, 'pink']],
      [
        [U, U],
        ['red', 'green', 'blue'],
        ['purple', 'teal'],
      ],
      [[U, U], SIX, ['purple', 'cyan']],
      [
        [U, U, U],
        ['#926bc7', '#e91e63', '#009688', '#ff6f22', '#3f51b5', '#00bcd4', '#795548', '#607d8b'],
        ['purple', 'pink', 'teal'],
      ],
      [
        [U, U, U, U, U],
        ['amber', 'teal'],
        ['purple', 'pink', 'deep-orange', 'indigo', 'cyan'],
      ],
    ];
    for (const [written, calendars, tokens] of cases) {
      expect(listColorTokens(written, calendars), JSON.stringify([written, calendars])).toEqual(
        tokens,
      );
    }
  });

  it('draws what it names, and the editor names the same three apart', () => {
    expect(listColors([U, U, U], SIX)).toEqual([
      'var(--purple-color)',
      'color-mix(in srgb, var(--cyan-color) 77%, var(--primary-text-color))',
      'color-mix(in srgb, var(--deep-orange-color) 86%, var(--primary-text-color))',
    ]);
    const config = {
      entities: SIX.map((accent_color, at) => ({ entity: `calendar.c${at}`, accent_color })),
      todo_lists: ['todo.anna', 'todo.household', 'todo.groceries'],
    } as unknown as Types.Config;
    expect([...automaticColors(config)]).toEqual([
      ['todo.anna', 'purple'],
      ['todo.household', 'cyan'],
      ['todo.groceries', 'deep-orange'],
    ]);
  });
});
