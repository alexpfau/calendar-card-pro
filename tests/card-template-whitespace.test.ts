/**
 * The card build collapses the whitespace inside the tags of every `html` template outside the
 * editor and the to-do file (`collapseCssWhitespace` in `rollup.config.mjs`, with
 * `collapseTemplateWhitespace(…, { html: 'tags' })`). The DOM suites read source and cannot see
 * a build transform, so this walks every template in `src/`, collapses it as the build does, and
 * parses both versions: each must give the same DOM, its text nodes included, or the collapse
 * reached something the browser draws.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import { collapseTemplateWhitespace } from '../scripts/compact-payloads.mjs';

function sources(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = join(directory, entry.name);
    if (entry.isDirectory()) return sources(file);
    return entry.name.endsWith('.ts') ? [file] : [];
  });
}

/** The static text of every `html` template in `code`, cooked as Lit receives it, in source order. */
function templates(code: string, id: string): string[][] {
  const ast = ts.createSourceFile(id, code, ts.ScriptTarget.Latest, true);
  const out: string[][] = [];
  const visit = (node: ts.Node) => {
    if (
      ts.isTaggedTemplateExpression(node) &&
      ts.isIdentifier(node.tag) &&
      node.tag.text === 'html'
    ) {
      const template = node.template;
      out.push(
        ts.isNoSubstitutionTemplateLiteral(template)
          ? [template.text]
          : [template.head.text, ...template.templateSpans.map((span) => span.literal.text)],
      );
    }
    ts.forEachChild(node, visit);
  };
  visit(ast);
  return out;
}

/**
 * The DOM a template's static text parses to, each binding standing in as a word that is valid
 * wherever a binding may stand: an attribute value, an attribute name, or text.
 */
function parsed(strings: string[]): string {
  const element = document.createElement('template');
  element.innerHTML = strings.map((s, i) => (i ? `bnd${i}` : '') + s).join('');
  const lines: string[] = [];
  const visit = (node: Node, depth: number) => {
    for (const child of node.childNodes) {
      if (child.nodeType === Node.TEXT_NODE || child.nodeType === Node.COMMENT_NODE) {
        lines.push(`${depth}:${child.nodeType}:${JSON.stringify(child.textContent)}`);
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        const el = child as Element;
        const attributes = [...el.attributes].map((a) => `${a.name}=${JSON.stringify(a.value)}`);
        lines.push(`${depth}:<${el.localName} ${attributes.join(' ')}>`);
        visit(el instanceof HTMLTemplateElement ? el.content : el, depth + 1);
      }
    }
  };
  visit(element.content, 0);
  return lines.join('\n');
}

describe('the card build collapses only the inside of its html tags', () => {
  const files = sources(join(process.cwd(), 'src'));

  it('leaves every template in src/ parsing to the same DOM', () => {
    let checked = 0;
    let changed = 0;
    const differing: string[] = [];
    for (const file of files) {
      const code = readFileSync(file, 'utf8');
      const collapsed = collapseTemplateWhitespace(code, file, { html: 'tags' });
      if (collapsed === null) continue;
      const before = templates(code, file);
      const after = templates(collapsed, file);
      expect(after.length, file).toBe(before.length);
      before.forEach((strings, i) => {
        checked++;
        if (strings.join('\0') === after[i].join('\0')) return;
        changed++;
        if (parsed(strings) !== parsed(after[i])) differing.push(`${file} template ${i}`);
      });
    }
    expect(differing).toEqual([]);
    // A null must prove it could have been otherwise: the card alone holds hundreds of
    // templates, most of them indented inside a tag.
    expect(checked).toBeGreaterThan(300);
    expect(changed).toBeGreaterThan(100);
    // It parses every template in src/ twice: about 3 s here, past the default on a CI runner.
  }, 60_000);

  it('would see a collapse that reached text', () => {
    const strings = ['<p class="a"\n  id=x>\n  one\n  two</p>'];
    const text = collapseTemplateWhitespace(`html\`${strings[0]}\``, 'probe.ts');
    const tags = collapseTemplateWhitespace(`html\`${strings[0]}\``, 'probe.ts', {
      html: 'tags',
    });
    expect(tags).toBe('html`<p class="a" id=x>\n  one\n  two</p>`');
    expect(parsed(templates(tags!, 'probe.ts')[0])).toBe(parsed(strings));
    expect(parsed(templates(text!, 'probe.ts')[0])).not.toBe(parsed(strings));
  });

  it('leaves a template alone where an escape or a raw-text element could mislead the scan', () => {
    // Cooked, `\u0022` opens the title's quotes, so its line break is the title's own text.
    for (const source of [
      'html`<p title=\\u0022one\n  two\\u0022\n  id=x>z</p>`',
      'html`<textarea\n  id=x>a<b\n  c</textarea>`',
    ]) {
      expect(collapseTemplateWhitespace(source, 'probe.ts', { html: 'tags' }), source).toBeNull();
    }
  });
});
