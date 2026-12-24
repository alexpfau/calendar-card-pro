/**
 * The stylesheets' block structure.
 *
 * A style rule that loses its closing brace swallows every rule after it: the next selector
 * reads as a declaration the browser discards, or as a nested rule under the wrong parent, and
 * the rules below stop applying. Nothing else here would notice. The CSS is a string inside a
 * tagged template, so `tsc`, ESLint and Prettier never parse it, and happy-dom's CSSOM recovers
 * silently. A merge dropped the brace after `.entry-notice` this way, and the editor's live
 * region went on showing its announcements at the foot of every dialog.
 *
 * Neither stylesheet uses CSS nesting, so the structure is strict: braces balance, and only an
 * at-rule (`@media`, `@supports`, `@keyframes`) holds a block. A style rule holding one is the
 * signature of a missing `}`, even where a stray `}` further down evens the count.
 */

import { readdirSync } from 'node:fs';
import { join } from 'node:path';

import type { CSSResult } from 'lit';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import editorStyles from '../src/rendering/editor/styles';
import { cardStyles } from '../src/rendering/styles';

/** The strings of every `css` template made so far, as JavaScript cooked them. */
const { templates } = vi.hoisted(() => ({ templates: [] as ReadonlyArray<unknown>[] }));

vi.mock('lit', async (original) => {
  const lit = await original<typeof import('lit')>();
  const css = (strings: TemplateStringsArray, ...values: Array<CSSResult | number>) => {
    templates.push(strings);
    return lit.css(strings, ...values);
  };
  return { ...lit, css };
});

interface Block {
  readonly prelude: string;
  readonly parents: ReadonlyArray<string>;
}

interface Scan {
  readonly blocks: Block[];
  readonly problems: string[];
}

/**
 * Walks a stylesheet's blocks, comments and strings skipped.
 *
 * @param cssText - The stylesheet's text
 * @returns Every block with the preludes enclosing it, and every structural problem found
 */
function scan(cssText: string): Scan {
  const text = cssText.replace(/\/\*[\s\S]*?\*\//g, '').replace(/"[^"]*"|'[^']*'/g, '""');
  const blocks: Block[] = [];
  const problems: string[] = [];
  const stack: string[] = [];
  let since = 0;

  for (let at = 0; at < text.length; at += 1) {
    const char = text[at];
    if (char === '{') {
      const prelude = text.slice(since, at).split(/[;}]/).pop()!.replace(/\s+/g, ' ').trim();
      const parent = stack[stack.length - 1] as string | undefined;
      // A `@keyframes` step (`from`, `50%`) opens inside an at-rule, so it passes.
      if (parent !== undefined && !parent.startsWith('@')) {
        problems.push(`"${prelude}" opens inside the style rule "${parent}"`);
      }
      blocks.push({ prelude, parents: [...stack] });
      stack.push(prelude);
      since = at + 1;
    } else if (char === '}') {
      if (stack.length === 0) problems.push(`a "}" closes nothing at offset ${at}`);
      else stack.pop();
      since = at + 1;
    }
  }
  if (stack.length > 0) problems.push(`left open: ${stack.map((p) => `"${p}"`).join(', ')}`);

  return { blocks, problems };
}

const SHEETS = [
  ['editor', editorStyles.cssText, ['.live-region', '.jump', '.entry-notice']],
  ['card', cardStyles.cssText, [':host', '.day-table', '.event']],
] as const;

describe('stylesheet structure', () => {
  for (const [name, cssText, landmarks] of SHEETS) {
    describe(`the ${name} stylesheet`, () => {
      it('balances its braces, and nests blocks only in at-rules', () => {
        const { blocks, problems } = scan(cssText);

        // The denominator: a scan that found nothing would agree with any stylesheet.
        expect(blocks.length).toBeGreaterThan(30);
        expect(problems).toEqual([]);
      });

      it.each(landmarks)('keeps %s a rule of its own, outside any style rule', (selector) => {
        const found = scan(cssText).blocks.filter((block) =>
          block.prelude.split(',').some((part) => part.trim() === selector),
        );

        expect(found.length, selector).toBeGreaterThan(0);
        expect(
          found.filter((block) => block.parents.some((parent) => !parent.startsWith('@'))),
        ).toEqual([]);
      });
    });
  }
});

/**
 * The pieces the card's one stylesheet is put together from (`cardStyles`), each on its own: joined,
 * one hides what is wrong with another. A template holding an invalid escape, a single-backslash
 * `\200B` in a comment included, cooks to `undefined`, and joining the pieces drops it, so the sheet is
 * still a string, still mostly right, and short of every rule the piece held.
 */
describe("the pieces of the card's stylesheet", () => {
  const dir = join(process.cwd(), 'src/rendering');
  const files = [
    'styles.ts',
    ...readdirSync(join(dir, 'styles'))
      .filter((file) => file.endsWith('.ts'))
      .map((file) => join('styles', file)),
  ];

  beforeEach(() => vi.resetModules());

  it.each(files)(
    'makes every template of %s whole, each piece closing its own blocks',
    async (file) => {
      const before = templates.length;
      const module: Record<string, unknown> = await import(join(dir, file));
      const made = templates.slice(before);
      // The denominator, each file read afresh; the shared file imports the others.
      expect(made.length).toBeGreaterThan(0);
      expect(made.filter((strings) => strings.some((part) => typeof part !== 'string'))).toEqual(
        [],
      );

      const pieces = Object.entries(module).filter(([name]) => name.endsWith('Styles'));
      for (const [name, piece] of pieces) {
        expect(scan((piece as CSSResult).cssText).problems, name).toEqual([]);
      }
      vi.resetModules();
    },
  );
});
