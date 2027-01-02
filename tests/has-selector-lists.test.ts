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

/** A selector's compounds and combinators, in order, `:is()` and its like held whole. */
function compounds(selector: string): string[] {
  const out = [''];
  let depth = 0;
  for (const char of selector) {
    if ('(['.includes(char)) depth++;
    else if (')]'.includes(char)) depth--;
    if (depth > 0 || !/[\s>+~]/.test(char)) out[out.length - 1] += char;
    else if (out[out.length - 1]) out.push('');
  }
  return out.filter(Boolean);
}

/** A compound without what it holds in `:not()`, `:has()` and its like. */
const bare = (compound: string): string => {
  let rest = compound;
  while (/\([^()]*\)/.test(rest)) rest = rest.replace(/:[\w-]+\([^()]*\)|\([^()]*\)/g, '');
  return rest;
};

/** Whether a compound says by a name of any kind what it is for: a class, an id, an attribute or a tag. */
function isNamed(compound: string): boolean {
  const any = /:(?:is|where)\(([^()]*(?:\([^()]*\)[^()]*)*)\)/.exec(compound);
  return (
    /[.#[]|^[a-z]/i.test(bare(compound)) ||
    (any !== null && any[1].split(/,(?![^(]*\))/).every((each) => isNamed(compounds(each).pop()!)))
  );
}

/** Whether a selector asks `:has()` of something above its subject, and then takes whatever is there. */
function takesAll(selector: string): boolean {
  const all = compounds(selector);
  return all.slice(0, -1).some((each) => /:has\(/i.test(each)) && !isNamed(all[all.length - 1]);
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

  // Chromium keeps one list for the whole card of what stands behind any `:has()`, and styles each of
  // those anew below whatever an answer may have changed on. One `*` among them is everything: a day
  // that came into a List with lanes had the 2,700 elements of all its days styled, for rules of Grid's.
  it('names what stands behind one', () => {
    const files = readdirSync('src', { recursive: true, encoding: 'utf8' })
      .filter((name) => name.endsWith('.ts') && !name.startsWith(join('rendering', 'editor')))
      .map((name) => join('src', name));
    const selectors = files.flatMap((file) =>
      templates(file).flatMap((sheet) => declarations(sheet).flatMap((each) => each.selectors)),
    );
    expect([...new Set(selectors.filter(takesAll))]).toEqual([]);
    expect(selectors.filter((each) => /:has\(.*\) /.test(each)).length).toBeGreaterThan(50);
  });

  it('knows a name from none', () => {
    const verdict = (selectors: string[]) => selectors.map(takesAll);
    expect(
      verdict([
        '.a:has(> .b) .c *',
        '.a:has(> .b) > :has(+ .c)',
        '.a:not(:has(.b)) *::before',
        '.a:has(.b) > :not(.c)',
        '.a:has(.b) > :is(.c, *)',
      ]),
    ).toEqual([true, true, true, true, true]);
    expect(
      verdict([
        '.a:has(> .b) .c',
        '.a:has(> .b) > :is(.c, .d:hover):has(+ .e)',
        '.a:has(.b) td::before',
        '.a:has(.b) > [data-c]',
        '.a * > .b:has(.c)',
        '.a > :has(.b)',
      ]),
    ).toEqual([false, false, false, false, false, false]);
  });
});
