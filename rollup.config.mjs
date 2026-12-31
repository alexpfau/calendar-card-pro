import replace from '@rollup/plugin-replace';
import resolve from '@rollup/plugin-node-resolve';
import commonjs from '@rollup/plugin-commonjs';
import terser from '@rollup/plugin-terser';
import esbuild from 'rollup-plugin-esbuild';
import json from '@rollup/plugin-json';
import { readdirSync, readFileSync, rmSync } from 'fs';
import { join, resolve as resolvePath, sep } from 'path';
import ts from 'typescript';
import {
  BUILT_IN_CARD_LANGUAGES,
  BUILT_IN_EDITOR_LANGUAGES,
  collapseTemplateWhitespace,
  compactEditorStrings,
  EDITOR_TRANSLATION_GLOB,
  emitCardLanguages,
  emitEditorLanguages,
  dropQuietLogs,
  getterNames,
  guardDayjsUsage,
  preTextViolations,
  sourceWhiteSpacePreRules,
} from './scripts/compact-payloads.mjs';
import {
  DIALOGS,
  YEAR,
  installWithKit,
  litNames,
  stampOf,
  withoutFile,
} from './scripts/file-kits.mjs';

// Use the existing NODE_ENV variable for both purposes
const isProd = process.env.NODE_ENV === 'prod';

// A dev build exists to run side by side with the HACS-installed release in the same Home
// Assistant instance, and both land in the same flat directory. So the suffix is carried
// by everything a person or a script can see: both filenames here, and both custom
// element names (rewritten by the `replace` plugin below).
const suffix = isProd ? '' : '-dev';
const cardFile = `calendar-card-pro${suffix}.js`;
const editorFile = `editor${suffix}.js`;
// The third bundle, loaded only by a card with a to-do list (`src/todos/index.ts`).
const todosFile = `todos${suffix}.js`;
// The time-zone engine, loaded only by a card drawing in a zone other than the browser's
// (`src/zone/index.ts`, backlog item 900).
const zoneFile = `zone${suffix}.js`;
// The dialogs, which the card fetches once it has drawn (`src/dialogs/index.ts`).
const dialogsFile = `dialogs${suffix}.js`;
// Year, which a card fetches when it is first opened (`src/year/index.ts`).
const yearFile = `year${suffix}.js`;
// Each editor language ships as a file of its own beside the editor, `editor-de.js` and so on
// (`emitEditorLanguages`), and the editor builds their URLs from this prefix.
const languagePrefix = `editor${suffix}-`;
// Each card language but English ships as a file of its own beside the card,
// `calendar-card-pro-de.js` and so on, holding the card's and the to-do strings
// (`emitCardLanguages`); the card builds their URLs from this prefix.
const cardLanguagePrefix = `calendar-card-pro${suffix}-`;

/**
 * The language files this build emits, the editor's and the card's, read from the translations
 * on disk when asked.
 *
 * @returns File names
 */
function languageFiles() {
  const files = (dir, builtIn, prefix) =>
    readdirSync(dir)
      .filter((file) => file.endsWith('.json'))
      .filter((file) => !builtIn.includes(file.slice(0, -5)))
      .map((file) => `${prefix}${file.slice(0, -5).toLowerCase()}.js`);
  return [
    ...files('src/rendering/editor/translations', BUILT_IN_EDITOR_LANGUAGES, languagePrefix),
    ...files('src/translations/languages', BUILT_IN_CARD_LANGUAGES, cardLanguagePrefix),
  ];
}

// Get version from package.json reliably
const packageJson = JSON.parse(readFileSync('./package.json', 'utf-8'));
const version = packageJson.version;

/**
 * Strips `/* *\/` comments from the contents of `css` tagged templates.
 *
 * A `css` template's contents are a **string literal**, so esbuild and terser minify the
 * JavaScript around it and leave every byte inside it alone. A JSDoc block in `leaves.ts`
 * costs nothing in the bundle; the same block inside `styles.ts` ships in full, on the
 * eagerly-loaded card, to every dashboard. Measured before this plugin existed: **105
 * comment blocks, 30,227 raw bytes — 65% of the stylesheet, roughly 11 KB gzip, about 17%
 * of the gzipped card.**
 *
 * This is deliberately not an argument for writing terser comments. The reasoning in
 * `styles.ts` is load-bearing — several of the traps it records have shipped twice — and
 * the right place to resolve the tension is the build, not the source.
 *
 * **Scanned rather than regexed, because a regex gets this wrong.** `content: '/*'` is
 * legal CSS and the stylesheet really does set `content` (the weather row's middot
 * separator), so the scanner tracks quoting and only treats `/*` as a comment opener
 * outside a string. `url()` payloads are covered by the same rule. `//` is left alone: it
 * is not a CSS comment, and it appears inside protocol-relative URLs.
 *
 * Comments are replaced with a single space rather than removed, so two tokens that were
 * only separated by a comment cannot be fused into one.
 *
 * Invisible to `stylesheet.test.ts`, which reads `cardStyles.cssText` from source and so
 * still sees every comment — the tests assert the CSS, and this only changes what ships.
 */
const stripCssComments = {
  name: 'strip-css-comments',
  transform(code, id) {
    if (!/\.ts$/.test(id) || !code.includes('css`')) return null;

    let out = '';
    let i = 0;
    let changed = false;

    while (i < code.length) {
      const start = code.indexOf('css`', i);
      if (start === -1) {
        out += code.slice(i);
        break;
      }

      // Only a tagged template, not an identifier ending in "css".
      const prev = code[start - 1];
      if (prev && /[\w$.]/.test(prev)) {
        out += code.slice(i, start + 4);
        i = start + 4;
        continue;
      }

      const open = start + 4;
      let end = open;
      // Find the closing backtick, honoring escapes. Interpolations cannot contain a
      // backtick in this codebase, and the scan below leaves ${...} untouched anyway.
      while (end < code.length) {
        if (code[end] === '\\') {
          end += 2;
          continue;
        }
        if (code[end] === '`') break;
        end++;
      }

      const body = code.slice(open, end);
      const stripped = stripComments(body);
      if (stripped !== body) changed = true;

      out += code.slice(i, open) + stripped;
      i = end;
    }

    return changed ? { code: out, map: null } : null;
  },
};

/**
 * Removes CSS comments from one stylesheet body, respecting quoted strings.
 *
 * @param css - The contents of a `css` tagged template
 * @returns The same CSS with comment blocks replaced by a single space
 */
export function stripComments(css) {
  let out = '';
  let quote = null;

  for (let i = 0; i < css.length; i++) {
    const ch = css[i];

    if (quote) {
      out += ch;
      if (ch === '\\') {
        if (i + 1 < css.length) out += css[++i];
      } else if (ch === quote) {
        quote = null;
      }
      continue;
    }

    if (ch === '"' || ch === "'") {
      quote = ch;
      out += ch;
      continue;
    }

    if (ch === '/' && css[i + 1] === '*') {
      const close = css.indexOf('*/', i + 2);
      // An unterminated comment would swallow the rest of the sheet; leave it and let
      // the failure be visible rather than silently deleting every rule after it.
      if (close === -1) {
        out += css.slice(i);
        break;
      }
      out += ' ';
      i = close + 1;
      continue;
    }

    out += ch;
  }

  // Comment removal leaves runs of blank lines behind; collapse them so the shipped
  // stylesheet does not carry the negative space of what was removed.
  return out.replace(/[ \t]+\n/g, '\n').replace(/\n{2,}/g, '\n');
}

/** The editor's sources, whose `html` templates the editor build collapses. */
const EDITOR_TEMPLATES = /[\\/]src[\\/]rendering[\\/]editor[\\/].*\.ts$/;
/** The to-do file's sources, whose `html` templates the to-do build collapses. */
const TODO_TEMPLATES = /[\\/]src[\\/]todos[\\/].*\.ts$/;

/**
 * Collapses the indentation inside the `html` and `css` templates of the editor's or the to-do
 * file's sources, the way `stripCssComments` strips the stylesheets: a template's static text is a
 * string literal, so no minifier touches it, and these templates are indented to their nesting
 * depth. In markup, each run of whitespace that spans a line break becomes one space, which a
 * browser renders exactly as it renders the run; in a stylesheet it goes entirely beside a brace
 * or a semicolon (see `collapseTemplateWhitespace`).
 *
 * Not the card's: whitespace beside a text node there is part of the list view's snapshots
 * (AGENTS.md), so `collapseCssWhitespace` collapses its `css` templates and only the inside of
 * its `html` templates' tags.
 *
 * Under `white-space: pre`, `pre-wrap`, `pre-line` or `break-spaces` a browser draws such a run as
 * written, so the collapse would change what is drawn there. Each file is therefore checked first
 * (`preTextViolations`), and the build fails on a line break in a template's static text inside an
 * element a stylesheet in `src/` draws that way (`sourceWhiteSpacePreRules`), or a `<textarea>` or
 * `<pre>`. The rules are read again at every build start; a watch rebuild re-checks every file of
 * the scope when they changed.
 *
 * @param sources - The files to collapse
 * @returns The plugin
 */
function collapseHtmlWhitespace(sources) {
  let rules;
  let key;
  let changed = true;
  return {
    name: 'collapse-template-whitespace',
    buildStart() {
      rules = sourceWhiteSpacePreRules();
      const next = JSON.stringify([[...rules.classes].sort(), [...rules.elements].sort()]);
      changed = next !== key;
      key = next;
    },
    shouldTransformCachedModule({ id }) {
      return changed && sources.test(id) ? true : null;
    },
    transform(code, id) {
      if (!sources.test(id)) return null;
      const found = preTextViolations(code, id, rules);
      if (found.length) {
        throw new Error(
          found
            .map(
              ({ line, column, inside }) =>
                `${id}:${line}:${column}: a line break in a template's static text inside ` +
                `${inside}, which is drawn under a white-space that keeps it. The build collapses ` +
                'it to one space, which would change what is drawn: keep that text on one line, ' +
                'or outside the element.',
            )
            .join('\n'),
        );
      }
      const out = collapseTemplateWhitespace(code, id, { read: (file) => this.addWatchFile(file) });
      return out === null ? null : { code: out, map: null };
    },
  };
}

/**
 * Collapses the indentation inside every other `css` template in `src/`, the card's stylesheets
 * above all, which `collapseHtmlWhitespace` does not reach in this build, and inside the tags of
 * every other `html` template. Their contents are string literals too, so once `stripCssComments`
 * has taken the comments out, the indentation of what is left shipped as written: about 28 KB raw
 * on the card's stylesheets, 2 KB gzip -9, and about 9 KB raw, 1.3 KB gzip -9, between the
 * attributes of its tags.
 *
 * A stylesheet's own whitespace is not rendered: a run spanning a line break goes beside a brace
 * or a semicolon and becomes one space anywhere else, where it may be a combinator or separate two
 * values; a one-line run goes beside a brace or a semicolon too, and any run after a comma, except
 * where its whitespace can still be read (`cssEdits`); and quoted strings (`content`, `grid-template-areas`) are kept as written. So a rule
 * that renders text under `white-space: pre` is unaffected; only the text an `html` template draws
 * is. That text is left as written, because whitespace beside a text node is part of the list
 * view's snapshots (AGENTS.md); only a run inside a tag, between its attributes and outside
 * quotes, becomes one space, and such a run never reaches the DOM.
 *
 * Invisible to `stylesheet.test.ts` and the DOM suites, which read source; the collapse itself is
 * tested in `compact-payloads.test.ts`, and on the built card in `card-template-whitespace.test.ts`.
 *
 * @param htmlSources - The files this build's `collapseHtmlWhitespace` collapses whole, if any
 * @returns The plugin
 */
function collapseCssWhitespace(htmlSources) {
  return {
    name: 'collapse-css-whitespace',
    transform(code, id) {
      if (!/[\\/]src[\\/].*\.ts$/.test(id) || htmlSources?.test(id)) return null;
      const out = collapseTemplateWhitespace(code, id, {
        html: 'tags',
        read: (file) => this.addWatchFile(file),
      });
      return out === null ? null : { code: out, map: null };
    },
  };
}

/**
 * Fails when a source file holds one of `names` as a whole string literal, the form in which a
 * member is read by name (`changed.has('_x')`, `'_x' in el`, `el['_x']`). Comments do not count.
 *
 * @param path - Source file
 * @param names - Member names the editor build renames
 */
function refuseQuoted(path, names) {
  const ast = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest);
  (function visit(node) {
    if (ts.isStringLiteralLike(node) && names.has(node.text)) {
      throw new Error(`${path} quotes ${node.text}, which the editor build renames`);
    }
    ts.forEachChild(node, visit);
  })(ast);
}

/**
 * The editor element's `private` members declared with `@state()`. Lit reads each by the name
 * its decorator passes as a string, which `keyEditorStates` marks for terser so the string is
 * renamed with the member.
 *
 * @param root - The sources to read
 * @returns The names
 */
export function editorStateMembers(root = 'src') {
  const element = readFileSync(join(root, 'rendering/editor/element.ts'), 'utf8');
  return [...new Set([...element.matchAll(/@state\(\) private (_\w+)/g)].map((m) => m[1]))];
}

/**
 * The editor element's own members that terser may rename: every `private` or `protected`
 * member of `element.ts` declared without a decorator, and every `private` one declared with
 * `@state()` (`editorStateMembers`). Terser leaves property names alone by default, so each of
 * these reached the bundle in full, hundreds of times. Renaming is consistent across the bundle,
 * and nothing outside it reads them: Home Assistant uses the element's public members only. Any
 * other decorated member is left out, because its decorator names it in a string Lit reads.
 *
 * A name written in quotes anywhere in `src/` would be read by its string and break once
 * renamed, so the build refuses to start rather than ship that.
 *
 * @returns A pattern matching exactly those names
 */
function editorPrivateMembers() {
  const element = readFileSync('src/rendering/editor/element.ts', 'utf8');
  const states = new Set(editorStateMembers());
  const decorated = new Set(
    [...element.matchAll(/@\w+\([^)]*\)\s*(?:(?:private|protected|public|accessor) )*(_\w+)/g)].map(
      (match) => match[1],
    ),
  );
  const names = [
    ...new Set(
      [
        ...element.matchAll(
          /^ {2}(?:private|protected) (?:readonly )?(?:async )?(?:get |set )?(_\w+)/gm,
        ),
      ]
        .map((match) => match[1])
        .concat([...states]),
    ),
  ].filter((name) => !decorated.has(name) || states.has(name));
  const renamed = new Set(names);
  (function walk(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.name.endsWith('.ts')) refuseQuoted(path, renamed);
    }
  })('src');
  return new RegExp(`^(?:${names.join('|')})$`);
}

/**
 * Marks the name each `@state()` decorator of the editor element passes to Lit as a property
 * key, `/*@__KEY__*\/"_x"`, so terser renames the string with the member and Lit defines the
 * reactive property under the name the element reads. Runs before terser. Each name must appear
 * quoted exactly once in the chunk, as the decorator's argument, or the build fails rather than
 * rename a member Lit or anything else still reads by its old name.
 *
 * @returns The plugin
 */
function keyEditorStates() {
  return {
    name: 'key-editor-states',
    renderChunk(code) {
      let out = code;
      for (const name of editorStateMembers()) {
        const quoted = out.split(`"${name}"`).length - 1;
        const site = new RegExp(`(\\.prototype,\\s*)"${name}"`, 'g');
        const sites = [...out.matchAll(site)].length;
        if (quoted !== 1 || sites !== 1) {
          this.error(
            `${name} is quoted ${quoted} times in the editor chunk, ${sites} of them as a decorator's argument; exactly one, the decorator's, can be renamed`,
          );
        }
        out = out.replace(site, `$1/*@__KEY__*/"${name}"`);
      }
      return { code: out, map: null };
    },
  };
}

/** Where the editor's sources live, which the card's renaming leaves to the editor's own. */
const EDITOR_SOURCES = `${sep}rendering${sep}editor${sep}`;

/**
 * Where Year's sources live. What the card and Year call on each other is in two files, each
 * renamed by itself, so those names stay as written.
 */
const YEAR_SOURCES = `${sep}year${sep}`;

/**
 * Every `.ts` file under a directory.
 *
 * @param dir - Directory to walk
 * @returns File paths
 */
function typeScriptFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return typeScriptFiles(path);
    return entry.name.endsWith('.ts') ? [path] : [];
  });
}

/**
 * @param node - A declaration
 * @returns Whether it is declared `private` or `protected`
 */
function isHidden(node) {
  return (ts.getModifiers(node) ?? []).some(
    (m) => m.kind === ts.SyntaxKind.PrivateKeyword || m.kind === ts.SyntaxKind.ProtectedKeyword,
  );
}

/** The interface a class names as its `_host`, or undefined: what makes it a controller. */
function hostTypeOf(node) {
  const [first] = node.members.find(ts.isConstructorDeclaration)?.parameters ?? [];
  if (!first || !isHidden(first) || first.name.getText() !== '_host') return undefined;
  return first.type && ts.isTypeReferenceNode(first.type) ? first.type.getText() : undefined;
}

/**
 * The names by which the card and its controllers reach each other, where terser may rename them.
 *
 * A controller is a class whose constructor takes `private readonly _host: XHost`, an interface of
 * its own file: a view's part of the card element (`rendering/month-controller.ts`). The names are
 * its public members and those of its host interface. One is renamed only where every use of it in
 * `src/` is one of these, all inside the card's bundle: its declaration in a controller or a host
 * interface, a key of the object a method declared to return only host interfaces makes, or a read
 * of it off `this` in a controller, off `this._host`, or off a field holding a `new` controller.
 * Any other property, key, member or string of the same name keeps it, so a name shared with an
 * element's own (`config`, `hass`, `renderRoot`) ships as written.
 *
 * @param files - The parsed sources, `{ path, ast }`
 * @returns The names
 */
function controllerMembers(files) {
  const controllers = new Set();
  const hosts = new Set();
  const own = files.filter(
    ({ path }) => !path.includes(EDITOR_SOURCES) && !path.includes(YEAR_SOURCES),
  );
  for (const { ast } of own) {
    const interfaces = new Set(
      ast.statements.filter(ts.isInterfaceDeclaration).map((n) => n.name.text),
    );
    for (const node of ast.statements.filter(ts.isClassDeclaration)) {
      const host = hostTypeOf(node);
      if (!host || !interfaces.has(host)) continue;
      controllers.add(node);
      hosts.add(host);
    }
  }
  const classNames = new Set([...controllers].map((node) => node.name.text));
  const enclosing = (node, test) => {
    while (node && !test(node)) node = node.parent;
    return node;
  };
  const inController = (node) => controllers.has(enclosing(node, ts.isClassLike));
  const fields = new Set(['_host']);
  for (const { ast } of own) {
    (function visit(node) {
      const made = ts.isPropertyDeclaration(node) && node.initializer;
      if (made && ts.isNewExpression(made) && classNames.has(made.expression.getText())) {
        fields.add(node.name.getText());
      }
      ts.forEachChild(node, visit);
    })(ast);
  }
  const isThis = (node) => node.kind === ts.SyntaxKind.ThisKeyword;
  const makesHost = (literal) => {
    const method = enclosing(literal, ts.isMethodDeclaration);
    const type = method?.type;
    const parts = !type ? [] : ts.isIntersectionTypeNode(type) ? [...type.types] : [type];
    return (
      ts.isReturnStatement(literal.parent) &&
      literal.parent.parent === method?.body &&
      parts.length > 0 &&
      parts.every((part) => hosts.has(part.getText()))
    );
  };
  const names = new Set();
  const kept = new Set();
  for (const { ast } of files) {
    (function visit(node) {
      if (ts.isPropertyAccessExpression(node)) {
        const from = node.expression;
        const follows =
          (isThis(from) && inController(node)) ||
          (ts.isPropertyAccessExpression(from) &&
            isThis(from.expression) &&
            fields.has(from.name.text) &&
            (from.name.text !== '_host' || inController(node)));
        if (!follows) kept.add(node.name.text);
      } else if (ts.isStringLiteralLike(node)) {
        if (!ts.isLiteralTypeNode(node.parent)) kept.add(node.text);
      } else if (ts.isBindingElement(node) && ts.isObjectBindingPattern(node.parent)) {
        kept.add((node.propertyName ?? node.name).getText());
      } else if (
        node.name &&
        (ts.isClassElement(node) ||
          ts.isTypeElement(node) ||
          ts.isObjectLiteralElement(node) ||
          ts.isEnumMember(node) ||
          (ts.isParameter(node) && ts.getModifiers(node)?.length))
      ) {
        const name = node.name.getText();
        const declares =
          (ts.isClassElement(node) && controllers.has(node.parent)) ||
          (ts.isInterfaceDeclaration(node.parent) && hosts.has(node.parent.name.text)) ||
          (ts.isPropertyAssignment(node) && makesHost(node.parent));
        if (declares) names.add(name);
        else kept.add(name);
      }
      ts.forEachChild(node, visit);
    })(ast);
  }
  return [...names].filter((name) => !name.startsWith('_') && !kept.has(name));
}

/**
 * The card's own members terser may rename, by rule rather than by list: undecorated `private`
 * and `protected` members outside the editor whose names start with `_`. The separate to-do
 * build also considers plain names declared under `src/todos/`.
 *
 * Renaming is consistent across the bundle, so a member is safe wherever the card only ever
 * reaches it as `this._x`. A name is therefore kept, in every class, wherever `src/` uses it in a
 * way a rename cannot follow: declared public or with a decorator (Lit reads a decorated member
 * by its name), declared in an interface or a type (such a shape crosses into Home Assistant, a
 * cache or the editor), written as an object literal's key or a destructuring key, or read off
 * anything but `this` or `super`. Plain names in the to-do build are also kept if they occur
 * as string values, where names like `ambiguous` can have a separate meaning. Only classes
 * without a base class contribute plain names, leaving inherited lifecycle methods alone.
 *
 * What the card and its controllers call on each other is renamed as well, without an underscore
 * (`controllerMembers`), so moving a member into a controller costs the bundle no name.
 *
 * Home Assistant and card-mod reach the card through its public members, its DOM and its custom
 * properties, never through a private member.
 *
 * A renamed name the source could still reach by its string breaks once renamed, so the build
 * refuses to start rather than ship that: a string literal naming one (`changed.has('_x')`,
 * `'_x' in el`, `el['_x']`), outside a type, where it is erased (`CalendarCardPro['_pointerMoved']`); or a
 * Lit property binding to one in a template (`.${'_x'}=`).
 *
 * @param root - The sources to read
 * @param todos - Whether to include plain names from to-do classes
 * @returns The names renamed, sorted, and the names declared that way but kept
 */
export function cardPrivateMembers(root = 'src', todos = false) {
  const files = typeScriptFiles(root).map((path) => ({
    path,
    ast: ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true),
  }));
  const declared = new Set();
  // Terser reserves these browser properties even when the regex asks to rename them.
  const kept = new Set(todos ? ['finish', 'send', 'wake'] : []);
  const keep = (name) => (todos || name.startsWith('_')) && kept.add(name);

  for (const { path, ast } of files) {
    const canDeclare = !path.includes(EDITOR_SOURCES);
    const todoSource = todos && path.startsWith(`${join(root, 'todos')}${sep}`);
    const candidate = (name, owner) =>
      canDeclare &&
      (name.startsWith('_') ||
        (todoSource &&
          !owner.heritageClauses?.some((h) => h.token === ts.SyntaxKind.ExtendsKeyword)));
    (function visit(node) {
      const named = node.name && ts.isIdentifier(node.name) ? node.name.text : undefined;
      if (
        named &&
        ts.isClassLike(node.parent) &&
        (ts.isPropertyDeclaration(node) ||
          ts.isMethodDeclaration(node) ||
          ts.isGetAccessorDeclaration(node) ||
          ts.isSetAccessorDeclaration(node))
      ) {
        if (!isHidden(node) || (ts.getDecorators(node)?.length ?? 0) > 0) keep(named);
        else if (candidate(named, node.parent)) declared.add(named);
        else if (todos) keep(named);
      } else if (named && ts.isParameter(node) && ts.isConstructorDeclaration(node.parent)) {
        if (ts.getModifiers(node)?.length) {
          if (!isHidden(node)) keep(named);
          else if (candidate(named, node.parent.parent)) declared.add(named);
          else if (todos) keep(named);
        }
      } else if (
        named &&
        (ts.isPropertySignature(node) ||
          ts.isMethodSignature(node) ||
          ts.isPropertyAssignment(node) ||
          ts.isShorthandPropertyAssignment(node) ||
          ((ts.isMethodDeclaration(node) ||
            ts.isGetAccessorDeclaration(node) ||
            ts.isSetAccessorDeclaration(node)) &&
            ts.isObjectLiteralExpression(node.parent)))
      ) {
        keep(named);
      } else if (
        todos &&
        ts.isStringLiteralLike(node) &&
        !node.text.startsWith('_') &&
        !ts.isLiteralTypeNode(node.parent)
      ) {
        keep(node.text);
      } else if (ts.isBindingElement(node) && ts.isObjectBindingPattern(node.parent)) {
        const key = node.propertyName ?? node.name;
        if (ts.isIdentifier(key)) keep(key.text);
      } else if (
        ts.isPropertyAccessExpression(node) &&
        node.expression.kind !== ts.SyntaxKind.ThisKeyword &&
        node.expression.kind !== ts.SyntaxKind.SuperKeyword
      ) {
        keep(node.name.text);
      }
      ts.forEachChild(node, visit);
    })(ast);
  }

  const names = [...declared].filter((name) => !kept.has(name));
  if (!todos) names.push(...controllerMembers(files));
  names.sort();
  const renamed = new Set(names);
  for (const { path, ast } of files) {
    (function visit(node) {
      if (
        ts.isStringLiteralLike(node) &&
        renamed.has(node.text) &&
        !ts.isLiteralTypeNode(node.parent)
      ) {
        throw new Error(`${path} quotes ${node.text}, which the card build renames`);
      }
      if (ts.isTemplateLiteralToken(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
        for (const [, name] of node.text.matchAll(/\s\.([\w$]+)\s*=/g)) {
          if (renamed.has(name)) {
            throw new Error(`${path} binds .${name} in a template, which the card build renames`);
          }
        }
      }
      ts.forEachChild(node, visit);
    })(ast);
  }
  return { names, kept: [...kept].filter((name) => declared.has(name)).sort() };
}

/**
 * The card's renamed members as a pattern terser matches a property name against.
 *
 * @returns A pattern matching exactly `cardPrivateMembers().names`
 */
function cardMemberPattern(todos) {
  const { names } = cardPrivateMembers('src', todos);
  return new RegExp(
    `^(?:${names.map((name) => name.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')).join('|')})$`,
  );
}

/**
 * Rechecks the renamed members on every build, `--watch` rebuilds included. Terser is built once
 * with the list read when the build started, so a member decorated, added or quoted since then
 * would be renamed by a stale list; the build stops and asks for a restart instead.
 *
 * @param renamed - The pattern terser was built with
 * @param current - Reads the pattern again
 * @param whose - Whose members, for the message
 * @returns The plugin
 */
function keepRenamedMembers(renamed, current, whose) {
  return {
    name: 'keep-renamed-members',
    buildStart() {
      if (current().source !== renamed.source) {
        this.error(
          `The private members of ${whose} changed since this build started; restart it so terser renames the current set`,
        );
      }
    },
  };
}

/**
 * Refuses, at the start of every dev build, a source the production build could not rename
 * safely (`cardPrivateMembers`). A dev build renames nothing, so a member read by its string works
 * there and breaks only in production. Check both name sets: the to-do build can keep a name
 * that the eager card renames.
 */
const refuseCardMemberReads = {
  name: 'refuse-card-member-reads',
  buildStart() {
    cardPrivateMembers();
    cardPrivateMembers('src', true);
  },
};

/** Every getter's name in `src/`, for {@link withoutQuietLogs}. */
let getters = new Set();

/** A released build without the messages only a development build prints (`dropQuietLogs`). */
const withoutQuietLogs = {
  name: 'without-quiet-logs',
  buildStart() {
    getters = getterNames(resolvePath('src'));
  },
  transform(code, id) {
    if (!id.endsWith('.ts') || id.includes('node_modules')) return null;
    const out = dropQuietLogs(code, id, getters);
    return out === null ? null : { code: out, map: null };
  },
};

/**
 * The plugin chain, built fresh for each output.
 *
 * A factory rather than a shared array: a Rollup plugin instance carries per-build state,
 * and handing one instance to two configs in the same process is a documented way to get
 * results that depend on which build ran first.
 *
 * @param options - Disable compaction only for the emitted equivalence test's control; `editor`
 *   adds the editor's own `html` template whitespace collapse, terser options and member renaming,
 *   and `todos` the to-do file's `html` template whitespace collapse. The card renames its own
 *   members in a production build only (`cardPrivateMembers`): a dev build keeps them readable,
 *   for debugging in Home Assistant and for the tools that read them there
 * @returns The plugins, in order
 */
export function createBuildPlugins({
  compactPayloads = true,
  editor = false,
  todos = false,
  handed = false,
} = {}) {
  const currentMembers = editor ? editorPrivateMembers : () => cardMemberPattern(todos);
  const renamed = editor || isProd ? currentMembers() : undefined;
  const htmlSources = editor ? EDITOR_TEMPLATES : todos ? TODO_TEMPLATES : undefined;
  return [
    ...(renamed
      ? [
          keepRenamedMembers(
            renamed,
            currentMembers,
            editor ? 'element.ts' : todos ? 'the to-do classes' : "the card's classes",
          ),
        ]
      : [refuseCardMemberReads]),
    ...(isProd ? [withoutQuietLogs] : []),
    ...(compactPayloads ? [guardDayjsUsage(), compactEditorStrings()] : []),
    stripCssComments,
    collapseCssWhitespace(htmlSources),
    ...(htmlSources ? [collapseHtmlWhitespace(htmlSources)] : []),
    replace({
      preventAssignment: true,
      delimiters: ['', ''],
      // Replace version placeholders in main header and constants.ts
      '@version vPLACEHOLDER': `@version ${version}`,
      "CURRENT: 'vPLACEHOLDER'": `CURRENT: '${version}'`,
      // Change log level in constants.ts to 0 in production
      'CURRENT_LOG_LEVEL: 1': `CURRENT_LOG_LEVEL: ${isProd ? 0 : 1}`,
      'CURRENT_LOG_LEVEL: 2': `CURRENT_LOG_LEVEL: ${isProd ? 0 : 2}`,
      'CURRENT_LOG_LEVEL: 3': `CURRENT_LOG_LEVEL: ${isProd ? 0 : 3}`,
      'export const DEV_READING_TRACE = true;': `export const DEV_READING_TRACE = ${!isProd};`,
      // Remove -dev suffix from component name in production
      'calendar-card-pro-dev': isProd ? 'calendar-card-pro' : 'calendar-card-pro-dev',
      // And from the editor filename the card builds a URL from — same mechanism, same
      // reason. `src/utils/editor-url.ts` names the dev file; production must name the
      // production one. A mismatch here is a dead editor and nothing else: it typechecks,
      // it builds, and it 404s only when someone opens the editor.
      // `scripts/check-bundle.mjs` asserts the emitted card names the right one.
      './editor-dev.js': `./${editorFile}`,
      // The editor's language files, by the same mechanism: `translations/files.ts` names the
      // dev prefix, and a mismatch is an editor that silently stays in English.
      './editor-dev-': `./${languagePrefix}`,
      // And `todos.js`, which `src/utils/todos-loader.ts` names the same way, with the same risk:
      // a card with lists whose to-do file 404s, and nothing else.
      './todos-dev.js': `./${todosFile}`,
      // And `zone.js`, which `src/utils/zone-loader.ts` names the same way: a card drawing in the
      // server's zone that cannot find it stays in the browser's.
      './zone-dev.js': `./${zoneFile}`,
      // And `dialogs.js`, which `src/utils/dialogs-loader.ts` names the same way.
      './dialogs-dev.js': `./${dialogsFile}`,
      // And `year.js`, which `src/utils/year-loader.ts` names.
      './year-dev.js': `./${yearFile}`,
      // What tells the card that a file was built with it.
      DIALOGS_STAMP: stampOf(DIALOGS, version),
      YEAR_STAMP: stampOf(YEAR, version),
    }),
    json({ exclude: compactPayloads ? EDITOR_TRANSLATION_GLOB : undefined }),
    esbuild({
      tsconfig: 'tsconfig.json',
      // es2021 because the bundle already requires it: this plugin transforms our own
      // TypeScript only, and Lit 3 ships untransformed `??=`, so no browser older than
      // ES2021 could run the card whatever this says. Lowering our code further only paid
      // for helpers and longhand that bought no compatibility. Not higher, because then
      // our own code could raise that floor. `tsconfig.json` keeps `ES2017`: esbuild reads
      // class-field semantics from it, and Lit's decorated properties need the
      // assignment semantics that target implies.
      target: 'es2021',
      // import.meta is ES2020, so es2021 keeps it as written. The flag stays anyway: below
      // es2020 esbuild *lowers* it to the literal `{}`, making `import.meta.url`
      // undefined and the editor URL unresolvable — silently, with no build or type error
      // and a card that works until someone opens the editor. It is what keeps a future
      // drop in target from reintroducing that. `check:bundle` asserts it survived.
      supported: { 'import-meta': true },
      // Kept in step with output.sourcemap below; input maps would only be built and
      // then discarded.
      sourceMap: false,
      define: {
        // Define NODE_ENV as production to ensure Lit uses production builds
        'process.env.NODE_ENV': JSON.stringify('production'),
      },
    }),
    resolve({
      // Prefer browser versions and use production exports
      browser: true,
      exportConditions: ['production', 'default'],
      // Ensure we get production builds of dependencies
      mainFields: ['browser', 'module', 'main'],
    }),
    commonjs(),
    ...(editor ? [keyEditorStates()] : []),
    terser({
      // Ensure production optimizations
      compress: {
        // Remove development-only code
        drop_console: false,
        drop_debugger: true,
        pure_funcs: ['console.debug'],
        // A second pass finds what the first exposed, such as inlining that only becomes
        // possible once another call site is gone. Two, not more: a third shrank the raw
        // file further but made the gzipped one larger, and gzipped is what transfers.
        passes: 2,
        // The editor only, measured against its own bundle: inlining single-use and
        // non-trivial functions into their callers made the gzipped file larger, because the
        // copies stop matching each other. None of the three changes what the code does; the
        // first two only do less, and function declarations are hoisted by the language anyway.
        // The card keeps the options above exactly.
        ...(editor ? { reduce_funcs: false, inline: 1, hoist_funs: true } : {}),
      },
      ...(renamed
        ? {
            mangle: {
              properties: { regex: renamed, ...(handed && { reserved: litNames() }) },
            },
          }
        : {}),
      format: {
        // Remove comments in production
        comments: false,
      },
    }),
  ];
}

/**
 * Removes anything in `dist/` that this build will not itself write.
 *
 * Every output has a stable name and is overwritten on every build (the card, the editor and
 * the editor's language files), so this is not about stale copies of *these* files. It is about the other build's: `dist/` is one flat
 * directory, `release.yml` attaches `dist/*.js`, and the dev deploy copies whatever it
 * finds — so a `calendar-card-pro-dev.js` left behind by an earlier `npm run dev` would be
 * published as a release asset by the next `npm run build`. It also sweeps up the
 * content-hashed chunks left by builds from before this shape, which nothing else removes.
 *
 * Targeted rather than `rm -rf dist`, because this runs under `--watch` too: the watcher
 * rebuilds only the config whose inputs moved, so wiping the directory would delete the
 * editor every time a card-only source file changed.
 *
 * Attached to the card build alone, so it runs once per `rollup -c` rather than once per
 * output — and so it cannot run *between* the two and delete what the first just wrote.
 */
const cleanDist = {
  name: 'clean-dist',
  buildStart() {
    const keep = new Set(distFiles());

    let existing;
    try {
      existing = readdirSync('dist', { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of existing) {
      if (entry.isFile() && keep.has(entry.name)) continue;
      rmSync(join('dist', entry.name), { recursive: true, force: true });
    }
  },
};

/**
 * Every file this build writes into `dist/`, which `cleanDist` keeps: the card, the editor, each
 * editor and card language, `todos.js`, `zone.js`, `dialogs.js` and `year.js`. A file left out would be deleted by every card-only rebuild of
 * a watch, since the watcher rebuilds only the configuration whose inputs moved.
 *
 * @returns File names
 */
export function distFiles() {
  return [cardFile, editorFile, ...languageFiles(), todosFile, zoneFile, dialogsFile, yearFile];
}

/**
 * Refuses a `todos.js` that imports anything of the card at run time. It is handed the card's Lit
 * and helpers as a kit (`src/todos/kit.ts`), so a second Lit, a formatter or the calendar's
 * modules in its graph would be a second copy of code the card already runs, or one drawing with
 * another Lit; only its own modules and its string files may be in it. Type imports leave no trace
 * in the graph, so they are free.
 */
const todosGraph = {
  name: 'todos-graph',
  buildEnd() {
    const allowed = [resolvePath('src/todos') + sep, resolvePath('src/translations/todos') + sep];
    const strays = [...this.getModuleIds()].filter(
      (id) => !id.startsWith('\0') && !allowed.some((root) => id.startsWith(root)),
    );
    if (strays.length > 0) {
      this.error(
        `todos.js imports outside src/todos/ at run time: ${strays.join(', ')}. ` +
          'Hand it through the kit (src/todos/kit.ts) instead.',
      );
    }
  },
};

/**
 * Refuses a `zone.js` that imports anything outside `src/zone/` at run time: it is the engine
 * alone, and the card hands it nothing. Its types are shared with the card by `import type`,
 * which leaves no trace in the graph.
 */
const zoneGraph = {
  name: 'zone-graph',
  buildEnd() {
    const allowed = resolvePath('src/zone') + sep;
    const strays = [...this.getModuleIds()].filter(
      (id) => !id.startsWith('\0') && !id.startsWith(allowed),
    );
    if (strays.length > 0) {
      this.error(`zone.js imports outside src/zone/ at run time: ${strays.join(', ')}.`);
    }
  },
};

/**
 * Shared output settings.
 *
 * Sourcemaps are deliberately disabled. Nothing publishes a .map: the release workflow
 * attaches `dist/*.js`, which does not match `*.js.map`, and HACS only downloads what the
 * release carries. Emitting one anyway leaves a sourceMappingURL comment that every user's
 * browser resolves to a 404 (#315, #358). Turning them on means shipping the maps too, and
 * is its own decision rather than a drive-by.
 *
 * @param entryFileNames - The single file this build emits
 * @returns The output config
 */
function output(entryFileNames) {
  return { dir: 'dist', format: 'es', entryFileNames, sourcemap: false };
}

/** Where the card's own modules live, as Rollup names them: absolute paths. */
const SOURCE_ROOT = resolvePath('src') + sep;

/**
 * Fails the build on an import cycle among the card's own modules, and passes every other
 * warning on.
 *
 * A cycle evaluates only while neither module reads the other at the top level, and nothing says
 * so but a comment in each. Rollup prints it as one warning among the build's output, so the one
 * between `field-index.ts` and `gates.ts` shipped in every build until it was broken up into
 * `universe.ts`. A cycle inside a dependency is not ours to fix and stays a warning.
 *
 * @param {import('rollup').RollupLog} warning - What Rollup reports
 * @param {(warning: import('rollup').RollupLog) => void} warn - Rollup's own handling
 */
function failOnCycle(warning, warn) {
  if (
    warning.code === 'CIRCULAR_DEPENDENCY' &&
    warning.ids?.every((id) => id.startsWith(SOURCE_ROOT))
  ) {
    const cycle = warning.ids.map((id) => id.slice(SOURCE_ROOT.length)).join(' -> ');
    throw new Error(`Import cycle among the card's own modules: ${cycle}`);
  }
  warn(warning);
}

// Two builds rather than one build with code-splitting, and the difference is not
// cosmetic.
//
// Rollup, given one entry and a dynamic `import()`, emits the shared modules as a chunk
// that the editor imports *back from the card*. That is fatal here: HACS registers the
// Lovelace resource as `…/calendar-card-pro.js?hacstag=N`, and a relative specifier
// resolves against the importing module's URL **with the query dropped** — so the browser
// fetches the card a second time under a URL it has not seen, evaluates it again, and
// throws `NotSupportedError: the name "calendar-card-pro" has already been used with this
// registry`. A dead editor, and a card that may not render either.
//
// The previous shape avoided that with `preserveEntrySignatures: 'strict'`, which splits
// the entry into a 41-byte facade plus a hashed chunk so the real code is only ever
// addressed by one URL. It worked, but it was treating a self-inflicted problem: give the
// editor its own entry and no emitted file imports another at all, so the trap has nothing
// to act on. The card's dynamic import names a URL it computes at runtime
// (`src/utils/editor-url.ts`), which is invisible to both builds' module graphs.
//
// The cost is that the modules they share are duplicated into the editor — measured at
// +16.8 KB gzip, paid only by the people who open it. The gain lands on the path everyone
// pays for: a split entry has to *export* its shared modules, and exported symbols resist
// mangling and inlining, so collapsing the card back into one self-contained file made the
// eager path 1.1 KB gzip *smaller* than the three-file shape was.
// `scripts/check-bundle.mjs` asserts the property all of this rests on — that neither
// emitted file imports the other, or anything else.
export default [
  {
    input: 'src/calendar-card-pro.ts',
    output: output(cardFile),
    onwarn: failOnCycle,
    plugins: [
      cleanDist,
      withoutFile(DIALOGS),
      withoutFile(YEAR),
      ...createBuildPlugins(),
      emitCardLanguages({ version, prefix: cardLanguagePrefix }),
    ],
  },
  {
    input: 'src/rendering/editor/index.ts',
    output: output(editorFile),
    onwarn: failOnCycle,
    plugins: [
      ...createBuildPlugins({ editor: true }),
      emitEditorLanguages({ version, prefix: languagePrefix }),
    ],
  },
  // A third build, for the same reason as the second: the card names it by a URL it computes at
  // runtime (`src/utils/todos-loader.ts`), so no emitted file imports another.
  {
    input: 'src/todos/index.ts',
    output: output(todosFile),
    onwarn: failOnCycle,
    plugins: [...createBuildPlugins({ todos: true }), todosGraph],
  },
  // A fourth, for the same reason: the card names it by a URL it computes at runtime
  // (`src/utils/zone-loader.ts`), and fetches it only for a zone other than the browser's.
  {
    input: 'src/zone/index.ts',
    output: output(zoneFile),
    onwarn: failOnCycle,
    plugins: [...createBuildPlugins(), zoneGraph],
  },
  // A fifth, handed what it shares with the card as `todos.js` is, and named by a URL as well
  // (`src/utils/dialogs-loader.ts`).
  {
    input: 'src/dialogs/index.ts',
    output: output(dialogsFile),
    onwarn: failOnCycle,
    plugins: [installWithKit(DIALOGS), ...createBuildPlugins({ handed: true })],
  },
  // And a sixth, the same way (`src/utils/year-loader.ts`).
  {
    input: 'src/year/index.ts',
    output: output(yearFile),
    onwarn: failOnCycle,
    plugins: [installWithKit(YEAR), ...createBuildPlugins({ handed: true })],
  },
];
