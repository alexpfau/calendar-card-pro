/**
 * `:has()` never shares a selector list with a selector that does without it.
 *
 * The card supports Chrome from 92 on, and Chrome before 105 has no `:has()`. A browser drops a
 * rule whole for one selector it cannot parse, so a plain selector listed beside one with `:has()`
 * lost its rule there too: the card's focus ring, and once every pinned row's ground. Each stands in
 * a rule of its own, the plain one first.
 *
 * What `:is()` and `:where()` hold is forgiven: a browser drops the part it cannot parse and keeps
 * the rule. `:not()` forgives nothing.
 */

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import { declarations } from './helpers/css-declarations';

/** Whether a browser without `:has()` fails to parse a selector: one outside `:is()` and `:where()`. */
function needsHas(selector: string): boolean {
  let rest = selector;
  for (;;) {
    const start = rest.search(/:(?:is|where)\(/i);
    if (start < 0) return /:has\(/i.test(rest);
    let end = rest.indexOf('(', start);
    for (let depth = 0; end < rest.length; end++) {
      if (rest[end] === '(') depth++;
      else if (rest[end] === ')' && --depth === 0) break;
    }
    rest = rest.slice(0, start) + rest.slice(end + 1);
  }
}

/** The lists in a stylesheet with a selector of each kind, and how many hold `:has()` at all. */
function lists(css: string): { mixed: string[]; withHas: number } {
  const rules = new Map(
    declarations(css).map(({ selectors }) => [selectors.join(', '), selectors]),
  );
  const withHas = [...rules].filter(([, selectors]) => selectors.some(needsHas));
  return {
    mixed: withHas.filter(([, selectors]) => !selectors.every(needsHas)).map(([list]) => list),
    withHas: withHas.length,
  };
}

/** Every `css` template in a source file, an interpolated value or rule standing as a declaration. */
function templates(path: string): string[] {
  const file = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest);
  const out: string[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isTaggedTemplateExpression(node) && node.tag.getText(file) === 'css') {
      const { template } = node;
      out.push(
        ts.isNoSubstitutionTemplateLiteral(template)
          ? template.text
          : [template.head, ...template.templateSpans.map((span) => span.literal)]
              .map(({ text }) => text)
              .join('x: x;'),
      );
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return out;
}

describe(':has() in selector lists', () => {
  it('stands apart from every selector a browser without it can parse', () => {
    const files = readdirSync('src', { recursive: true, encoding: 'utf8' })
      .filter((name) => name.endsWith('.ts'))
      .map((name) => join('src', name));
    const mixed: Record<string, string[]> = {};
    const withHas: Record<string, number> = {};
    for (const file of files) {
      const found = templates(file).map(lists);
      const both = found.flatMap((sheet) => sheet.mixed);
      if (both.length) mixed[file] = both;
      const count = found.reduce((sum, sheet) => sum + sheet.withHas, 0);
      if (count) withHas[file] = count;
    }
    expect(mixed).toEqual({});
    // It reads the sheets it is about: the card's, a view's own and the to-do lists'.
    for (const file of [
      'src/rendering/styles.ts',
      'src/rendering/styles/month.ts',
      'src/todos/styles.ts',
    ])
      expect(withHas[file], file).toBeGreaterThan(5);
  });

  it('counts what :is() and :where() forgive, and only that', () => {
    const verdict = (list: string) =>
      lists(`@media print { ${list} { color: red; } }`).mixed.length;
    expect(verdict('.a, .b:has(> .c)')).toBe(1);
    expect(verdict('.a, .b:not(:has(.c, .d))')).toBe(1);
    expect(verdict('.a, .b:is(.c, .d):has(.e)')).toBe(1);
    expect(verdict('.a, .b:is(.c, .d:has(.e:not(.f)))')).toBe(0);
    expect(verdict('.a, :where(.b:has(.c)) > .d')).toBe(0);
    expect(verdict('.a:has(.b), .c:has(.d)')).toBe(0);
    expect(verdict('.a, .b')).toBe(0);
  });
});
