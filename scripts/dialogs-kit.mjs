/**
 * Builds `dialogs.js` as a file that is handed what it shares with the card.
 *
 * The dialogs' modules import the card's by name, as any module does, and a test runs them so. In
 * the built file a second copy of those would draw with another Lit and hold the page's state twice,
 * and an import of the card's file would run the card twice (`rollup.config.mjs`). So the build
 * leaves these imports out of the file and turns the file into one function, `install`, which
 * takes them as an object: the kit, `cardKit` in `src/utils/dialogs-loader.ts`.
 *
 * The kit and the imports are held to each other here, by name and by module, both ways.
 */

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

import ts from 'typescript';

const ROOT = resolve(import.meta.dirname, '..');

/** The entry, and every module of the dialogs' own; no other module of `src/` may be in the file. */
export const DIALOG_MODULES = [
  'src/dialogs/index.ts',
  'src/interaction/event-map.ts',
  'src/interaction/popover-model.ts',
  'src/interaction/rrule.ts',
  'src/rendering/date-field-picker.ts',
  'src/rendering/date-picker.ts',
  'src/rendering/day-panel.ts',
  'src/rendering/event-popover.ts',
  'src/rendering/overlay.ts',
  'src/rendering/popover-shell.ts',
  'src/rendering/search-panel.ts',
];
/** Names alone, which the card and the dialogs each carry. */
const IN_BOTH = 'src/rendering/dialog-names.ts';
const KIT = 'src/utils/dialogs-loader.ts';
/** Icons: paths the build picks from the package, each file its own. */
const PACKAGES_IN_FILE = ['@mdi/js'];

const parse = (path) =>
  ts.createSourceFile(path, readFileSync(join(ROOT, path), 'utf8'), ts.ScriptTarget.Latest, true);

/** What an import names: a file of `src/`, or a package as written. */
const moduleOf = (specifier, from) =>
  specifier.startsWith('.') ? `${resolve(dirname(from), specifier)}.ts` : specifier;

/**
 * The kit as the loader writes it: each name, and the module it comes from.
 *
 * @returns Modules by name
 */
export function readKit() {
  const ast = parse(KIT);
  const fail = (what) => {
    throw new Error(`${KIT} › cardKit: ${what}`);
  };
  const imported = new Map();
  for (const node of ast.statements.filter(ts.isImportDeclaration)) {
    const module = moduleOf(node.moduleSpecifier.text, join(ROOT, KIT));
    const bindings = node.importClause?.namedBindings;
    if (!bindings) continue;
    if (ts.isNamespaceImport(bindings)) imported.set(bindings.name.text, { module, all: true });
    else for (const one of bindings.elements) imported.set(one.name.text, { module });
  }
  let literal;
  (function find(node) {
    if (ts.isVariableDeclaration(node) && node.name.getText() === 'cardKit') {
      const body = node.initializer.body;
      literal = ts.isParenthesizedExpression(body) ? body.expression : undefined;
    }
    ts.forEachChild(node, find);
  })(ast);
  if (!literal || !ts.isObjectLiteralExpression(literal)) fail('is no object');
  const kit = new Map();
  for (const member of literal.properties) {
    const name = member.name?.getText();
    const value = ts.isShorthandPropertyAssignment(member) ? member.name : member.initializer;
    const from =
      value && ts.isPropertyAccessExpression(value) && value.name.text === name
        ? imported.get(value.expression.getText())
        : value && ts.isIdentifier(value) && value.text === name
          ? imported.get(name)
          : undefined;
    if (!from) fail(`"${member.getText()}" is not an import by its own name`);
    kit.set(name, from.module);
  }
  return kit;
}

/**
 * What both files carry to tell that they belong together: a hash of the dialogs' sources, which
 * say how they are opened, and of the kit's names. Read once a build, or once a watch, so that a
 * change rebuilding one of the two leaves them a pair.
 *
 * @param version - The card's version
 * @returns The stamp
 */
export function dialogsStamp(version) {
  const hash = createHash('sha256').update(version);
  for (const path of [...DIALOG_MODULES, IN_BOTH])
    hash.update(readFileSync(join(ROOT, path), 'utf8'));
  return hash
    .update([...readKit().keys()].join())
    .digest('hex')
    .slice(0, 12);
}

/**
 * Lit's own short names, which a dialog's shortened member must not take: the dialogs extend Lit's
 * element in another file than the one Lit is in, so terser sees neither beside the other.
 *
 * @returns The names
 */
export function litNames() {
  const files = [
    '@lit/reactive-element/reactive-element.js',
    'lit-element/lit-element.js',
    'lit-html/lit-html.js',
    'lit-html/directive.js',
    'lit-html/async-directive.js',
  ].map((file) => join(ROOT, 'node_modules', file));
  const names = files.flatMap((file) => readFileSync(file, 'utf8').match(/[A-Za-z_$][\w$]*/g));
  return [...new Set(names)];
}

/**
 * The plugin that builds `dialogs.js`.
 *
 * @returns The plugin
 */
export function installWithKit() {
  let kit;
  return {
    name: 'install-with-kit',
    buildStart() {
      this.addWatchFile(join(ROOT, KIT));
      kit = readKit();
    },
    resolveId(specifier, importer) {
      if (!importer) return null;
      const module = moduleOf(specifier, importer);
      return new Set(kit.values()).has(module) ? { id: module, external: 'absolute' } : null;
    },
    buildEnd(error) {
      if (error) return;
      const own = new Set([...DIALOG_MODULES, IN_BOTH].map((path) => join(ROOT, path)));
      const strays = [...this.getModuleIds()].filter((id) => {
        if (id.startsWith('\0') || own.has(id) || this.getModuleInfo(id)?.isExternal) return false;
        return !PACKAGES_IN_FILE.some((name) => id.includes(`/node_modules/${name}/`));
      });
      if (strays.length > 0) {
        this.error(
          `dialogs.js holds modules of the card: ${strays.join(', ')}. Hand what it uses of them ` +
            `through the kit (${KIT}), or add a module of the dialogs' own to DIALOG_MODULES.`,
        );
      }
    },
    renderChunk(code) {
      const ast = ts.createSourceFile('dialogs.js', code, ts.ScriptTarget.Latest, true);
      const asked = new Map();
      const wrong = [];
      const ask = (name, module) => {
        asked.set(name, module);
        if (kit.get(name) !== module) wrong.push(`${name} from ${module}`);
      };
      const spaces = new Map();
      const head = [];
      const body = [];
      let exported;
      let stamp;
      for (const node of ast.statements) {
        if (ts.isImportDeclaration(node)) {
          const module = node.moduleSpecifier.text;
          const bindings = node.importClause?.namedBindings;
          if (!bindings) continue;
          if (ts.isNamespaceImport(bindings)) {
            spaces.set(bindings.name.text, module);
            head.push(`const ${bindings.name.text} = kit;`);
            continue;
          }
          const names = bindings.elements.map((one) => {
            const name = (one.propertyName ?? one.name).text;
            ask(name, module);
            return one.propertyName ? `${name}: ${one.name.text}` : name;
          });
          head.push(`const { ${names.join(', ')} } = kit;`);
        } else if (ts.isExportDeclaration(node)) {
          if (node.moduleSpecifier) this.error('dialogs.js hands on an import of the card as is');
          exported = node.exportClause.elements.map((one) => [
            one.name.text,
            (one.propertyName ?? one.name).text,
          ]);
        } else if (
          ts.isVariableStatement(node) &&
          node.declarationList.declarations[0].name.getText() === 'STAMP'
        ) {
          stamp = node.declarationList.declarations[0].initializer.getText();
        } else {
          body.push(node.getFullText());
        }
      }
      (function visit(node) {
        if (ts.isIdentifier(node) && spaces.has(node.text) && !ts.isNamespaceImport(node.parent)) {
          const { parent } = node;
          if (ts.isPropertyAccessExpression(parent) && parent.expression === node) {
            ask(parent.name.text, spaces.get(node.text));
          } else if (!ts.isPropertyAccessExpression(parent)) {
            wrong.push(`all of ${spaces.get(node.text)}`);
          }
        }
        ts.forEachChild(node, visit);
      })(ast);
      const unused = [...kit.keys()].filter((name) => !asked.has(name));
      if (wrong.length > 0)
        this.error(`The kit (${KIT}) lacks what a dialog uses: ${wrong.join(', ')}`);
      if (unused.length > 0)
        this.error(`The kit (${KIT}) holds what no dialog uses: ${unused.join(', ')}`);
      if (!stamp || !exported) this.error('src/dialogs/index.ts exports no STAMP');
      const given = exported.filter(([name]) => name !== 'STAMP');
      return {
        code:
          `export const STAMP = ${stamp};\nexport const install = (kit) => {\n` +
          `${head.join('\n')}\n${body.join('')}\n` +
          `return { ${given.map(([name, local]) => `${name}: ${local}`).join(', ')} };\n};\n`,
        map: null,
      };
    },
  };
}

/**
 * Fails the card's build where it holds a module of the dialogs, which an import by value brings
 * back in whole.
 *
 * @returns The plugin
 */
export function withoutDialogs() {
  const own = DIALOG_MODULES.map((path) => join(ROOT, path));
  return {
    name: 'without-dialogs',
    buildEnd(error) {
      const held = error ? [] : own.filter((path) => this.getModuleInfo(path));
      if (held.length > 0) {
        this.error(
          `The card holds modules of dialogs.js: ${held.join(', ')}. Import their types alone, and ` +
            'open them through `_withDialogs`.',
        );
      }
    },
  };
}
