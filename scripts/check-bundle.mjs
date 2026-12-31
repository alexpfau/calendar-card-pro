#!/usr/bin/env node
/**
 * Bundle integrity checks, run after every build.
 *
 * The card ships as self-contained files: the card, the editor, and one file per editor
 * language. This script checks the real emitted output for code-splitting, stale editor and
 * language URLs, lost `import.meta.url`, missing query propagation, language files built for
 * another editor, translations or Day.js locales left inside the editor, sourcemap leaks,
 * unpublished files, syntax and regular expressions Safari 15 cannot parse, and the card's
 * renamed private members left as a property or read by name.
 *
 * Usage: `npm run check:bundle` — after `npm run build` or `npx rollup -c`.
 */

import { spawnSync } from 'child_process';
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'fs';
import { basename, join } from 'path';
import { fileURLToPath } from 'url';
import { gzipSync } from 'zlib';

import { parse as parseAcorn } from 'acorn';
import { parseAst } from 'rollup/parseAst';

import {
  BUILT_IN_CARD_LANGUAGES,
  BUILT_IN_EDITOR_LANGUAGES,
  cardTableValues,
  editorKeyFingerprint,
  parseEditorTranslation,
  parseEnglishStrings,
  relativeGrammarSource,
} from './compact-payloads.mjs';
import { cardPrivateMembers, editorStateMembers } from '../rollup.config.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DIST = join(ROOT, 'dist');

/**
 * The card and editor each build variant emits, and the prefix of its language files.
 */
const VARIANTS = {
  'calendar-card-pro.js': {
    editor: 'editor.js',
    languages: 'editor-',
    cardLanguages: 'calendar-card-pro-',
    todos: 'todos.js',
    zone: 'zone.js',
    dialogs: 'dialogs.js',
    year: 'year.js',
    label: 'production',
  },
  'calendar-card-pro-dev.js': {
    editor: 'editor-dev.js',
    languages: 'editor-dev-',
    cardLanguages: 'calendar-card-pro-dev-',
    todos: 'todos-dev.js',
    zone: 'zone-dev.js',
    dialogs: 'dialogs-dev.js',
    year: 'year-dev.js',
    label: 'dev',
  },
};

/** `src/todos/kit.ts`, whose KIT_VERSION the card and `todos.js` must both carry. */
const KIT_TS = join(ROOT, 'src', 'todos', 'kit.ts');

const STRINGS_TS = join(ROOT, 'src', 'rendering', 'editor', 'strings.ts');
const TRANSLATIONS = join(ROOT, 'src', 'rendering', 'editor', 'translations');
const VERSION = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version;

/**
 * The editor translations shipped as files of their own: every JSON on disk but the built-in.
 *
 * @returns Lowercase language codes, sorted
 */
function languageCodes() {
  return readdirSync(TRANSLATIONS)
    .filter((file) => file.endsWith('.json'))
    .map((file) => file.slice(0, -5))
    .filter((code) => !BUILT_IN_EDITOR_LANGUAGES.includes(code))
    .map((code) => code.toLowerCase())
    .sort();
}

const CARD_LANGUAGES_DIR = join(ROOT, 'src', 'translations', 'languages');
const TODO_LANGUAGES_DIR = join(ROOT, 'src', 'translations', 'todos');

/**
 * The card languages shipped as files of their own: every card language on disk but the
 * built-in, as their files spell them.
 *
 * @returns Language codes, sorted
 */
function cardLanguageCodes() {
  return readdirSync(CARD_LANGUAGES_DIR)
    .filter((file) => file.endsWith('.json'))
    .map((file) => file.slice(0, -5))
    .filter((code) => !BUILT_IN_CARD_LANGUAGES.includes(code))
    .sort();
}

/**
 * The smallest a real build can plausibly be.
 */
const STUB_MAX_BYTES = 10_240;

const errors = [];

/**
 * Record a failure against a file.
 *
 * @param file - File the problem is in
 * @param message - What is wrong, phrased as the consequence
 */
function error(file, message) {
  errors.push(`${file}: ${message}`);
}

/**
 * Walk every node of an AST, depth first.
 *
 * @param node - AST node, or an array of them
 * @param visit - Called with every object node encountered
 */
function walk(node, visit) {
  if (node === null || typeof node !== 'object') return;

  if (Array.isArray(node)) {
    for (const child of node) walk(child, visit);
    return;
  }

  visit(node);

  for (const key of Object.keys(node)) {
    if (key === 'type' || key === 'start' || key === 'end') continue;
    walk(node[key], visit);
  }
}

/**
 * Parse a built file, reporting a parse failure as a check failure.
 *
 * @param code - Module source
 * @param file - File name, for the message
 * @returns The AST, or null if it could not be parsed
 */
function parse(code, file) {
  try {
    return parseAst(code);
  } catch (err) {
    error(file, `could not be parsed as an ES module: ${err.message}`);
    return null;
  }
}

/**
 * Every module specifier a file imports or re-exports, static and dynamic.
 *
 * Dynamic imports with non-literal arguments are covered by the editor URL shape check.
 *
 * @param ast - Parsed module
 * @returns Specifiers, in source order
 */
function importedSpecifiers(ast) {
  const found = [];

  walk(ast.body, (node) => {
    switch (node.type) {
      case 'ImportDeclaration':
      case 'ExportNamedDeclaration':
      case 'ExportAllDeclaration':
        if (node.source && typeof node.source.value === 'string') found.push(node.source.value);
        break;
      case 'ImportExpression':
        if (node.source?.type === 'Literal' && typeof node.source.value === 'string') {
          found.push(node.source.value);
        }
        break;
      default:
        break;
    }
  });

  return found;
}

/**
 * Whether a node is `import.meta`.
 *
 * @param node - AST node
 * @returns True for the `import.meta` meta-property
 */
function isImportMeta(node) {
  return (
    node?.type === 'MetaProperty' && node.meta?.name === 'import' && node.property?.name === 'meta'
  );
}

/**
 * Whether a node reads `<object>.<name>`.
 *
 * @param node - AST node
 * @param name - Property name to match
 * @returns True for a non-computed member access of that name
 */
function isMemberNamed(node, name) {
  return node?.type === 'MemberExpression' && !node.computed && node.property?.name === name;
}

/**
 * Whether a node is `new URL(...)`.
 *
 * @param node - AST node
 * @returns True for a construction of the global URL
 */
function isNewUrl(node) {
  return (
    node?.type === 'NewExpression' &&
    node.callee?.type === 'Identifier' &&
    node.callee.name === 'URL'
  );
}

/**
 * Facts about how the card locates its editor, read out of the built card.
 *
 * Shape-based checks survive minification and identifier mangling.
 *
 * @param ast - Parsed card module
 * @returns What the card does: the editor filenames it constructs URLs from, the fixed parts
 *   of the URL templates it builds (`*` for each interpolation), whether `import.meta.url`
 *   survived, and whether a query is read from one URL and written to another
 */
function editorImportShape(ast) {
  const urlLiterals = [];
  const urlTemplates = [];
  let hasImportMetaUrl = false;
  let readsSearchFromUrl = false;
  let writesSearch = false;

  walk(ast.body, (node) => {
    if (isMemberNamed(node, 'url') && isImportMeta(node.object)) {
      hasImportMetaUrl = true;
    }

    if (isNewUrl(node) && node.arguments[0]?.type === 'Literal') {
      urlLiterals.push(node.arguments[0].value);
    }

    // `./editor-${code}.js` — a language file's URL, as its fixed parts. Read wherever it is
    // written rather than only inside `new URL()`, since it is handed to `siblingFileUrl`, which
    // the minifier may or may not inline.
    if (node.type === 'TemplateLiteral') {
      const fixed = node.quasis.map((quasi) => quasi.value.cooked).join('*');
      if (/^\.\/[^*]*\*\.js$/.test(fixed)) urlTemplates.push(fixed);
    }

    // `new URL(cardUrl).search` — the value being propagated.
    if (isMemberNamed(node, 'search') && isNewUrl(node.object)) {
      readsSearchFromUrl = true;
    }

    // `editorUrl.search = …` — where it is propagated to.
    if (node.type === 'AssignmentExpression' && isMemberNamed(node.left, 'search')) {
      writesSearch = true;
    }
  });

  return {
    urlLiterals,
    urlTemplates,
    hasImportMetaUrl,
    propagatesQuery: readsSearchFromUrl && writesSearch,
  };
}

/**
 * Whether a regular expression pattern holds a lookbehind group, `(?<=` or `(?<!`.
 *
 * Read token by token rather than searched for as text, so an escaped `\(\?<=` or a `(?<=`
 * inside a character class is not taken for a group. A named group, `(?<name>`, is not a
 * lookbehind and Safari has parsed it since 11.1.
 *
 * @param pattern - Pattern source, without the slashes or flags
 * @returns True when the pattern opens a lookbehind
 */
function hasLookbehind(pattern) {
  let inClass = false;

  for (let i = 0; i < pattern.length; i++) {
    const char = pattern[i];

    if (char === '\\') {
      i++;
      continue;
    }

    if (inClass) {
      if (char === ']') inClass = false;
      continue;
    }

    if (char === '[') {
      inClass = true;
      continue;
    }

    if (char === '(' && pattern.startsWith('?<', i + 1)) {
      const next = pattern[i + 3];
      if (next === '=' || next === '!') return true;
    }
  }

  return false;
}

/**
 * The globals a bundle can reach a constructor through other than by its bare name.
 *
 * Only these, because any other receiver may be an object of a dependency's own with a method
 * that merely shares the name. An alias of one of these (`const g = globalThis`) is missed.
 */
const GLOBAL_RECEIVERS = new Set(['globalThis', 'window', 'self']);

/**
 * The name a member expression reads, dotted or as a fixed computed string.
 *
 * @param node - A MemberExpression
 * @returns The property name, or undefined when it is computed at runtime
 */
function propertyName(node) {
  if (!node.computed) return node.property?.name;
  const { property } = node;
  return property?.type === 'Literal' && typeof property.value === 'string'
    ? property.value
    : undefined;
}

/**
 * Whether a node names a global: bare, or read off `globalThis`, `window` or `self`.
 *
 * @param node - AST node
 * @param name - The global's name
 * @returns True for `name`, `globalThis.name` and `globalThis['name']`, and the same on
 *   `window` and `self`
 */
function isGlobal(node, name) {
  if (node?.type === 'Identifier') return node.name === name;
  return (
    node?.type === 'MemberExpression' &&
    node.object?.type === 'Identifier' &&
    GLOBAL_RECEIVERS.has(node.object.name) &&
    propertyName(node) === name
  );
}

/**
 * Whether a template is tagged with the global `String.raw`.
 *
 * @param node - AST node
 * @returns True for String.raw`…`, globalThis.String.raw`…` and their computed forms
 */
function isStringRaw(node) {
  return (
    node?.type === 'TaggedTemplateExpression' &&
    node.tag?.type === 'MemberExpression' &&
    propertyName(node.tag) === 'raw' &&
    isGlobal(node.tag.object, 'String')
  );
}

/**
 * The fixed text of a pattern argument, split wherever a part is known only at runtime.
 *
 * Follows what a minifier leaves behind: a string, a template literal (`String.raw` among
 * them) with its substitutions read the same way, and `+` joins of those. Anything else is a
 * gap, so a fragment is read only as far as the source fixes it.
 *
 * @param node - The argument passed as the pattern
 * @returns The fixed fragments, and whether together they are the whole pattern
 */
function patternFragments(node) {
  const segments = [];

  const template = ({ quasis, expressions }, text) => {
    quasis.forEach((element, index) => {
      if (index > 0) collect(expressions[index - 1]);
      segments.push(text(element.value));
    });
  };

  const collect = (part) => {
    if (part?.type === 'Literal' && typeof part.value === 'string') {
      segments.push(part.value);
    } else if (part?.type === 'TemplateLiteral') {
      template(part, (value) => value.cooked ?? null);
    } else if (isStringRaw(part)) {
      template(part.quasi, (value) => value.raw);
    } else if (part?.type === 'BinaryExpression' && part.operator === '+') {
      collect(part.left);
      collect(part.right);
    } else {
      segments.push(null);
    }
  };

  collect(node);

  const fragments = [''];
  for (const segment of segments) {
    if (segment === null) fragments.push('');
    else fragments[fragments.length - 1] += segment;
  }

  return { fragments: fragments.filter(Boolean), complete: !segments.includes(null) };
}

/**
 * Every regular expression in a file: its literals, and every call or construction of the
 * global `RegExp` with as much of its pattern as the source fixes.
 *
 * The two fail differently on a browser that cannot parse the pattern. A literal is compiled
 * when the file is parsed, so the whole file fails to load; a call throws only when it runs.
 * What a call assembles at runtime cannot be read here, which is why each call reports
 * whether its fragments are the whole pattern.
 *
 * @param ast - Parsed module
 * @returns Each expression's kind, fixed fragments and completeness, in source order
 */
function regularExpressions(ast) {
  const found = [];

  walk(ast.body, (node) => {
    if (node.type === 'Literal' && node.regex) {
      found.push({ kind: 'literal', fragments: [node.regex.pattern], complete: true });
      return;
    }

    if (
      (node.type === 'NewExpression' || node.type === 'CallExpression') &&
      isGlobal(node.callee, 'RegExp')
    ) {
      const [pattern] = node.arguments;
      // A literal passed in is read as a literal in its own right.
      if (pattern?.type === 'Literal' && pattern.regex) return;
      // No argument at all is the empty pattern, read in full.
      found.push(
        node.arguments.length === 0
          ? { kind: 'call', fragments: [], complete: true }
          : { kind: 'call', ...patternFragments(pattern) },
      );
    }
  });

  return found;
}

/**
 * The fragments of an expression that open a lookbehind.
 *
 * @param expression - One entry from `regularExpressions`
 * @returns The fragments holding one, usually none
 */
function lookbehindFragments(expression) {
  return expression.fragments.filter(hasLookbehind);
}

/**
 * One of every case the lookbehind scan has to tell apart: the source, what the scan must
 * read there (kind, whether in full, and the fixed fragments), and whether that holds a
 * lookbehind.
 *
 * Run before the scan, because a scan that stopped seeing regular expressions — a parser
 * that changed how it reports a literal, say — would otherwise report every bundle clean. The
 * reading is compared as well as the verdict, so a case that is caught for the wrong reason,
 * or counted in the wrong column, fails too.
 */
const LOOKBEHIND_SELF_TEST = [
  ['/(?<=x)y/', ['literal full: (?<=x)y'], true],
  ['new RegExp("(?<!p)q", "u")', ['call full: (?<!p)q'], true],
  ['RegExp(`(?<=z)`)', ['call full: (?<=z)'], true],
  ['RegExp(`\\x28?<=e)`)', ['call full: (?<=e)'], true],
  ['globalThis.RegExp("(?<=m)")', ['call full: (?<=m)'], true],
  ['window["RegExp"]("(?<=w)")', ['call full: (?<=w)'], true],
  ['new RegExp(String.raw`(?<=r)\\d`)', ['call full: (?<=r)\\d'], true],
  ['RegExp(globalThis.String.raw`(?<=s)\\d`)', ['call full: (?<=s)\\d'], true],
  ['RegExp("(?<" + "=c)")', ['call full: (?<=c)'], true],
  ['new RegExp(`(?<=t)${v}`)', ['call part: (?<=t)'], true],
  ['RegExp(`a${"(?<=n)" + v}b`)', ['call part: a(?<=n) | b'], true],
  ['new RegExp(/(?<=l)/)', ['literal full: (?<=l)'], true],
  ['/\\[(?<=k)/', ['literal full: \\[(?<=k)'], true],
  ['/(?<name>n)/', ['literal full: (?<name>n)'], false],
  ['/[(?<=]\\(\\?<!/', ['literal full: [(?<=]\\(\\?<!'], false],
  ['"(?<=a string, never compiled)"', [], false],
  ['obj.RegExp("(?<=o)")', [], false],
  ['new RegExp(v + "a")', ['call part: a'], false],
  ['RegExp(...v)', ['call part: '], false],
  ['RegExp()', ['call full: '], false],
];

/**
 * How the self-test writes down what the scan read.
 *
 * @param expression - One entry from `regularExpressions`
 * @returns For example `call part: a(?<=n) | b`
 */
function describeExpression({ kind, fragments, complete }) {
  return `${kind} ${complete ? 'full' : 'part'}: ${fragments.join(' | ')}`;
}

/**
 * Check the lookbehind scan against `LOOKBEHIND_SELF_TEST`.
 *
 * @returns True when every case read and judged as it should; a failure is collected in
 *   `errors`
 */
function lookbehindScanWorks() {
  const failures = [];

  for (const [source, read, holds] of LOOKBEHIND_SELF_TEST) {
    let ast;
    try {
      ast = parseAst(`v(${source});`);
    } catch {
      failures.push(`${source} does not parse`);
      continue;
    }

    const expressions = regularExpressions(ast);
    const got = expressions.map(describeExpression);
    const found = expressions.some((expression) => lookbehindFragments(expression).length > 0);

    if (got.join('\n') !== read.join('\n') || found !== holds) {
      failures.push(
        `${source} read as [${got.join(', ')}] ${found ? 'with' : 'without'} a lookbehind, ` +
          `where it must read [${read.join(', ')}] ${holds ? 'with' : 'without'} one`,
      );
    }
  }

  if (failures.length === 0) return true;

  error(
    'scripts/check-bundle.mjs',
    'the lookbehind scan failed its self-test, so its silence about the bundle would prove ' +
      `nothing: ${failures.join('; ')}`,
  );
  return false;
}

/**
 * Report every lookbehind in a built file.
 *
 * Safari before 16.4 cannot parse one, and iPhones and iPads that stop at iOS 15 still run
 * such a Safari (#735). `tests/regex-lookbehind.test.ts` keeps `src/` free of them; this
 * catches one a dependency or the build brings in, which that test cannot see.
 *
 * Strict on purpose: a support test that tries a lookbehind inside try/catch is harmless and
 * still fails here. The check cannot tell such a test from a pattern the code relies on, so
 * one has to be read and excepted here deliberately.
 *
 * @param file - Path for the message, `dist/…`
 * @param expressions - The file's regular expressions, from `regularExpressions`
 * @returns Nothing; failures are collected in `errors`
 */
function checkLookbehinds(file, expressions) {
  for (const expression of expressions) {
    for (const fragment of lookbehindFragments(expression)) {
      const shown = fragment.length > 80 ? `${fragment.slice(0, 77)}...` : fragment;

      error(
        file,
        expression.kind === 'literal'
          ? `contains the regular expression /${shown}/, which has a lookbehind. Safari before ` +
              '16.4 cannot parse one, so on an iPhone or iPad that stops at iOS 15 this whole ' +
              'file fails to load. tests/regex-lookbehind.test.ts keeps src/ free of them, so ' +
              'look first at a dependency the build bundles'
          : `builds a RegExp from '${shown}', which has a lookbehind. Safari before 16.4 ` +
              'throws a SyntaxError wherever that runs, on an iPhone or iPad that stops at ' +
              'iOS 15. tests/regex-lookbehind.test.ts keeps src/ free of them, so look first ' +
              'at a dependency the build bundles. Even a support test inside try/catch fails ' +
              'this check, which cannot tell one apart: read it, and except it here on purpose',
      );
    }
  }
}

/**
 * The newest ECMAScript edition whose grammar Safari 15 parses, bar two exceptions: a class
 * static block, which Safari first parsed in 16.4 and `syntaxBeyondSafari15` looks for
 * separately, and a regular expression lookbehind, which has its scan above.
 *
 * A bound by edition rather than a list of constructs, so syntax nobody has written yet is
 * covered too: whatever a later edition adds fails to parse here.
 */
const SYNTAX_FLOOR = 2022;

/**
 * Whatever in a file Safari 15 cannot parse, as acorn reads it: syntax newer than
 * `SYNTAX_FLOOR`, regular expression literals included (a `v` flag, inline modifiers,
 * duplicate group names), and any class static block.
 *
 * The build lowers `src/` to ES2021, static blocks among the rest, but bundles its
 * dependencies as they are written, and esbuild passes a regular expression literal through
 * as written too. Either can bring such syntax in without anything else noticing.
 *
 * @param code - Module source
 * @returns What was found, each phrased for a message; empty when Safari 15 parses the file
 */
function syntaxBeyondSafari15(code) {
  let ast;
  try {
    ast = parseAcorn(code, { ecmaVersion: SYNTAX_FLOOR, sourceType: 'module' });
  } catch (err) {
    const at = typeof err.pos === 'number' ? err.pos : 0;
    const near = code.slice(Math.max(0, at - 30), at + 50).replace(/\s+/g, ' ');
    return [`syntax newer than ES${SYNTAX_FLOOR} (${err.message}, near '${near}')`];
  }

  const found = [];
  walk(ast.body, (node) => {
    if (node.type === 'StaticBlock') {
      const near = code.slice(node.start, node.start + 50).replace(/\s+/g, ' ');
      found.push(`a class static block ('${near}'), which Safari first parsed in 16.4`);
    }
  });
  return found;
}

/**
 * Every call or construction of the global `RegExp`, with as much of its pattern and of its
 * flags as the source fixes. A literal passed as the pattern counts too, since flags passed
 * beside it replace its own; its pattern is part of the file, which acorn has read already.
 *
 * @param ast - Parsed module
 * @returns Each call's pattern (null for a literal) and flags, as `patternFragments` reads them
 */
function regExpCalls(ast) {
  const found = [];

  walk(ast.body, (node) => {
    if (
      (node.type !== 'NewExpression' && node.type !== 'CallExpression') ||
      !isGlobal(node.callee, 'RegExp')
    ) {
      return;
    }
    const [pattern, flags] = node.arguments;
    found.push({
      pattern:
        pattern?.type === 'Literal' && pattern.regex
          ? null
          : pattern === undefined
            ? { fragments: [], complete: true }
            : patternFragments(pattern),
      flags: flags === undefined ? { fragments: [], complete: true } : patternFragments(flags),
    });
  });

  return found;
}

/**
 * A pattern and flags written as the literal that compiles to the same expression: a `/` not
 * already escaped is escaped, and so is a line break, neither of which a literal can hold.
 *
 * @param pattern - The pattern, as the call passes it
 * @param flags - Its flags
 * @returns The literal's source
 */
function asLiteral(pattern, flags) {
  let body = '';
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i];
    if (ch === '\\') {
      body += ch + (pattern[i + 1] ?? '');
      i++;
    } else if (ch === '/') {
      body += '\\/';
    } else if (ch === '\n') {
      body += '\\n';
    } else if (ch === '\r') {
      body += '\\r';
    } else if (ch === '\u2028' || ch === '\u2029') {
      body += ch === '\u2028' ? '\\u2028' : '\\u2029';
    } else {
      body += ch;
    }
  }
  return `/${body || '(?:)'}/${flags}`;
}

/**
 * The `RegExp` calls Safari 15 cannot run: any whose flags hold a fixed `v`, which Safari first
 * accepted in 17.0, and any whose pattern and flags the source fixes entirely and acorn will
 * not compile at `SYNTAX_FLOOR`, which is how inline modifiers or a repeated group name built
 * this way are caught. A lookbehind compiles at that edition, and has its own scan.
 *
 * Calls are the form that slips past `syntaxBeyondSafari15`, and the toolchain writes one
 * itself: esbuild turns a `/…/v` literal in `src/` into `new RegExp("…", "v")`, since the
 * build targets ES2021, which has no such flag. A pattern assembled at runtime is read only
 * where the source fixes all of it, and flags only in their fixed parts.
 *
 * @param calls - The file's calls, from `regExpCalls`
 * @returns What was found, each phrased for a message
 */
function regExpCallsBeyondSafari15(calls) {
  const found = [];

  for (const { pattern, flags } of calls) {
    const text = pattern ? pattern.fragments.join(' … ') : '';
    const shown = text.length > 80 ? `${text.slice(0, 77)}...` : text;
    const from = pattern ? `from '${shown}'` : 'from a regular expression literal';

    if (flags.fragments.some((fragment) => fragment.includes('v'))) {
      found.push(
        `builds a RegExp ${from} with the v flag. Safari before 17.0 throws a ` +
          'SyntaxError wherever that runs, on an iPhone or iPad that stops at iOS 15 or 16. ' +
          'esbuild writes a /…/v literal in src/ this way, since the build targets ES2021: ' +
          'write the pattern without the flag',
      );
      continue;
    }

    if (!pattern?.complete || !flags.complete) continue;
    try {
      parseAcorn(`(${asLiteral(pattern.fragments.join(''), flags.fragments.join(''))});`, {
        ecmaVersion: SYNTAX_FLOOR,
      });
    } catch (err) {
      found.push(
        `builds a RegExp ${from} that is newer than ES${SYNTAX_FLOOR} ` +
          `(${err.message}). Safari 15 throws a SyntaxError wherever that runs, on an iPhone ` +
          'or iPad that stops at iOS 15',
      );
    }
  }

  return found;
}

/**
 * One of every case the syntax checks have to tell apart: the source, and whether Safari 15
 * parses and runs it. Run first, for the reason `LOOKBEHIND_SELF_TEST` is: a check that
 * stopped seeing anything would otherwise report every bundle clean. The passing half
 * matters as much, since it pins ES2022 syntax Safari 15 has, which a lower floor would
 * reject for nothing, and patterns a careless rewrite into a literal would break.
 */
const SYNTAX_SELF_TEST = [
  ['class A { static { A.x = 1; } }', false],
  ['const r = /a/v;', false],
  ['const r = /(?i:a)b/;', false],
  ['const r = /(?<y>a)|(?<y>b)/;', false],
  ['import j from "./j.json" with { type: "json" };', false],
  ['new RegExp("[\\\\p{L}--a]", "v");', false],
  ['RegExp(`b`, `gv`);', false],
  ['new RegExp(/a/, "v");', false],
  ['new RegExp("a", "v" + flags);', false],
  ['RegExp("a", `g${flags}v`);', false],
  ['new RegExp("(?i:a)b");', false],
  ['globalThis.RegExp("(?<y>a)|(?<y>b)", "g");', false],
  ['class A { x = 1; #p = 2; static s = 3; static #q() {} has(o) { return #p in o; } }', true],
  ['a ??= b?.c ?? 1n;', true],
  ['await import("./x.js");', true],
  ['const r = /(?<n>a)\\k<n>/dgsuy;', true],
  ['new RegExp("c", "u"); RegExp("d", flags); new RegExp(/e/, "g");', true],
  ['new RegExp("a/b[/]\\n", "u"); RegExp(""); RegExp(`x${v}y`);', true],
  ['new RegExp("(?<=a)b");', true],
];

/**
 * Check `syntaxBeyondSafari15` and `regExpCallsBeyondSafari15` against `SYNTAX_SELF_TEST`.
 *
 * @returns True when every case was judged as it should be; a failure is collected in
 *   `errors`
 */
function syntaxCheckWorks() {
  const failures = [];

  for (const [source, parses] of SYNTAX_SELF_TEST) {
    const problems = syntaxBeyondSafari15(source);
    try {
      problems.push(...regExpCallsBeyondSafari15(regExpCalls(parseAst(source))));
    } catch {
      // Newer than rollup's parser reads; acorn's verdict above stands on its own.
    }
    const judged = problems.length === 0;
    if (judged !== parses) {
      failures.push(
        `${source} was judged ${judged ? 'parseable' : 'unparseable'} by Safari 15, where it ` +
          `is ${parses ? 'parseable' : 'not'}${problems.length ? ` (${problems.join('; ')})` : ''}`,
      );
    }
  }

  if (failures.length === 0) return true;

  error(
    'scripts/check-bundle.mjs',
    'the syntax check failed its self-test, so its silence about the bundle would prove ' +
      `nothing: ${failures.join('; ')}`,
  );
  return false;
}

/**
 * Resolve a relative specifier the way a browser would.
 *
 * Only the file name matters because `dist/` must be flat.
 *
 * @param specifier - Import specifier
 * @returns The file it names
 */
function resolveRelative(specifier) {
  return basename(specifier.split('?')[0].split('#')[0]);
}

/**
 * Identify which build wrote this `dist/`, and assert it wrote exactly its own two files.
 *
 * @param jsFiles - Every `.js` file in `dist/`
 * @returns The variant's card and editor filenames, or null if it could not be identified
 */
function findVariant(jsFiles) {
  const cards = jsFiles.filter((f) => f in VARIANTS);

  if (cards.length === 0) {
    error(
      'dist/',
      'holds no card file — expected calendar-card-pro.js or calendar-card-pro-dev.js. ' +
        'hacs.json pins that name, so nothing would load',
    );
    return null;
  }

  if (cards.length > 1) {
    error(
      'dist/',
      `holds both a dev and a production card (${cards.join(', ')}). release.yml attaches ` +
        'dist/*.js, so the dev build would be published as a release asset — clean dist/ ' +
        'before building',
    );
    return null;
  }

  const card = cards[0];
  const {
    editor,
    languages: prefix,
    cardLanguages: cardPrefix,
    todos,
    zone,
    dialogs,
    year,
    label,
  } = VARIANTS[card];
  const languages = languageCodes().map((code) => `${prefix}${code}.js`);
  const cardLanguages = cardLanguageCodes().map((code) => `${cardPrefix}${code.toLowerCase()}.js`);
  const expected = [card, ...cardLanguages, editor, ...languages, todos, zone, dialogs, year];
  const unexpected = jsFiles.filter((f) => !expected.includes(f));

  // Exactly the card, the matching editor and one file per shipped editor language.
  for (const file of unexpected) {
    error(
      `dist/${file}`,
      `is not part of a ${label} build, which emits exactly ${card}, ${editor}, ${todos}, ${zone}, ` +
        `${dialogs}, ${year}, ` +
        `${cardLanguages.length} card language files named ${cardPrefix}<code>.js and ` +
        `${languages.length} editor language files named ${prefix}<code>.js. Either a build ` +
        'code-split (which is what reintroduces the ?hacstag= double-evaluation trap) or this ' +
        'ran over a dirty dist/. release.yml attaches dist/*.js, so it would be published',
    );
  }

  for (const file of languages.filter((f) => !jsFiles.includes(f))) {
    error(
      'dist/',
      `holds no ${file}, though its translation is on disk. The editor asks for it by URL, so ` +
        'nothing fails until someone opens the editor in that language — and then it is English',
    );
  }

  for (const file of cardLanguages.filter((f) => !jsFiles.includes(f))) {
    error(
      'dist/',
      `holds no ${file}, though its translation is on disk. The card asks for it by URL before ` +
        'it first draws, so a card in that language waits out its hold and then draws in English',
    );
  }

  if (!jsFiles.includes(editor)) {
    error(
      'dist/',
      `holds ${card} but not ${editor}. The card imports the editor by URL at runtime, so ` +
        'nothing fails until someone opens the editor — and then it 404s',
    );
    return null;
  }

  if (!jsFiles.includes(todos)) {
    error(
      'dist/',
      `holds ${card} but not ${todos}. A card with a to-do list imports it by URL at runtime, ` +
        'so nothing fails until such a card loads — and then its lists never appear',
    );
  }

  if (!jsFiles.includes(zone)) {
    error(
      'dist/',
      `holds ${card} but not ${zone}. A card drawing in Home Assistant's server time zone from a ` +
        "browser in another imports it by URL at runtime, so nothing fails until such a card loads — and then it stays in the browser's zone",
    );
  }

  if (!jsFiles.includes(dialogs)) {
    error(
      'dist/',
      `holds ${card} but not ${dialogs}. The card fetches it once it has drawn, so nothing fails ` +
        'until somebody presses an event — and then no details open',
    );
  }

  if (!jsFiles.includes(year)) {
    error(
      'dist/',
      `holds ${card} but not ${year}. A card fetches it when somebody opens Year, so nothing ` +
        'fails until then — and then no year is drawn',
    );
  }

  return {
    card,
    editor,
    prefix,
    languages,
    cardPrefix,
    cardLanguages,
    todos,
    zone,
    dialogs,
    year,
    label,
  };
}

/**
 * The exact shape the build writes a language file in (`editorLanguageFileSource`).
 */
const LANGUAGE_FILE = /^export default\{v:("[^"\\]*"),k:("[0-9a-f]{8}"),s:(\[[\s\S]*\])\};\n$/;

/**
 * Check one language file against the editor it ships with and the translation it came from.
 *
 * The editor reads a language file by position and refuses one whose version or key fingerprint
 * is not its own, falling back to English. So a file built against another key list, another
 * version or other strings is an editor that is silently English, or worse, every string on the
 * wrong setting. Each file must hold exactly what its JSON holds, in the English key order.
 *
 * @param file - File name in `dist/`
 * @param code - Lowercase language code
 * @param english - The English keys, sorted
 * @returns The translated values the file holds, for the leak check
 */
function checkLanguageFile(file, code, english) {
  const label = `dist/${file}`;
  const found = readFileSync(join(DIST, file), 'utf8').match(LANGUAGE_FILE);
  if (!found) {
    error(label, 'is not in the form the build writes, export default{v:…,k:…,s:[…]};');
    return [];
  }

  const [version, fingerprint, values] = found.slice(1).map((part) => JSON.parse(part));
  if (version !== VERSION) {
    error(
      label,
      `is stamped ${version}, but package.json is ${VERSION}. The editor refuses a language ` +
        'file from another version and shows English',
    );
  }
  if (fingerprint !== editorKeyFingerprint(english)) {
    error(
      label,
      'was built for a different set of editor strings than strings.ts holds now. The editor ' +
        'refuses it and shows English',
    );
  }

  const json = readdirSync(TRANSLATIONS).find((name) => name.toLowerCase() === `${code}.json`);
  const expected = parseEditorTranslation(
    readFileSync(join(TRANSLATIONS, json), 'utf8'),
    english,
    json,
  );
  if (JSON.stringify(values) !== JSON.stringify(expected)) {
    error(
      label,
      `does not hold exactly the strings of translations/${json} in the English key order. ` +
        'The editor reads it by position, so every string would land on the wrong setting',
    );
  }
  return values.filter((value) => typeof value === 'string');
}

/**
 * The exact shape the build writes a card language file in (`cardLanguageFileSource`).
 */
const CARD_LANGUAGE_FILE =
  /^export default\{v:("[^"\\]*"),k:("[0-9a-f]{8}"),s:(\[[\s\S]*\]),t:("[0-9a-f]{8}"),d:(\[[\s\S]*\]),r:(\(function[\s\S]*\))\};\n$/;

/**
 * Check one card language file against the card and `todos.js` it ships with and the
 * translations it came from.
 *
 * The card reads its table by position and refuses a file whose version or key fingerprint is
 * not its own, and `todos.js` does the same for the to-do table; either falls back to English. So
 * each table must hold exactly what its JSON holds, in English's key order, with `null` wherever
 * the language gives English's own value.
 *
 * @param file - File name in `dist/`
 * @param code - Language code as its JSON files spell it
 * @returns Every translated string the file holds, for the leak check
 */
function checkCardLanguageFile(file, code) {
  const label = `dist/${file}`;
  const found = readFileSync(join(DIST, file), 'utf8').match(CARD_LANGUAGE_FILE);
  if (!found) {
    error(
      label,
      'is not in the form the build writes, export default{v:…,k:…,s:[…],t:…,d:[…],r:(…)};',
    );
    return [];
  }

  const [version, cardPrint, cardValues, todoPrint, todoValues] = found
    .slice(1, 6)
    .map((part) => JSON.parse(part));
  if (found[6] !== relativeGrammarSource(code)) {
    error(label, `does not word relative times as Day.js does in ${code}`);
  }
  if (version !== VERSION) {
    error(
      label,
      `is stamped ${version}, but package.json is ${VERSION}. The card refuses a language file ` +
        'from another version and draws in English',
    );
  }

  const strings = [];
  for (const [what, dir, print, values] of [
    ['card', CARD_LANGUAGES_DIR, cardPrint, cardValues],
    ['to-do', TODO_LANGUAGES_DIR, todoPrint, todoValues],
  ]) {
    const english = JSON.parse(readFileSync(join(dir, 'en.json'), 'utf8'));
    const translated = JSON.parse(readFileSync(join(dir, `${code}.json`), 'utf8'));
    if (print !== editorKeyFingerprint(Object.keys(english))) {
      error(
        label,
        `was built for a different set of ${what} strings than en.json holds now, so it is ` +
          'refused and the language shows in English',
      );
    }
    const expected = cardTableValues(english, translated, `${code}.json`);
    if (JSON.stringify(values) !== JSON.stringify(expected)) {
      error(
        label,
        `does not hold exactly the ${what} strings of its ${code}.json in English's key order. ` +
          'It is read by position, so every string would land in the wrong place',
      );
    }
    strings.push(...values.flatMap((value) => (value === null ? [] : allStrings(value))));
  }
  return strings;
}

/**
 * Every string in a table value: the string itself, a list's, or a plural set's.
 *
 * @param value - A value
 * @returns Its strings
 */
function allStrings(value) {
  if (typeof value === 'string') return [value];
  return Object.values(value).filter((each) => typeof each === 'string');
}

/**
 * Translated strings found inside a bundle that ships only English: the card and `todos.js`.
 *
 * Every other card language costs nothing until a card is drawn in it, which holds only while
 * neither bundle holds one: importing `translations/registry.ts` where `localize.ts` is meant, or
 * `translations/todos/registry.ts` where `todos/strings.ts` is, puts every table back on every
 * dashboard and still passes every other check.
 *
 * @param code - The emitted bundle
 * @param translated - Every card language file's strings
 * @param english - Every English string, the card's and the to-dos'
 * @returns How many strings were looked for, and those found
 */
function cardTranslationsIn(code, translated, english) {
  const looked = [
    ...new Set(
      translated.filter(
        (value) => value.length >= 24 && !/["'`\\]/.test(value) && !english.has(value),
      ),
    ),
  ];
  return { looked: looked.length, found: looked.filter((value) => code.includes(value)) };
}

/**
 * Translated strings found inside the editor, which ships English and British English alone.
 *
 * Every other language costs nothing until someone opens the editor in it, which holds only
 * while the editor bundles none of them: importing `translations/index.ts` where `held.ts` is
 * meant would put all of them back into every editor open, and still pass every other check.
 * Reads the translated strings long enough to be unambiguous and unlike any English one.
 *
 * @param code - The emitted editor
 * @param translated - Every language file's strings
 * @param englishValues - Every English string
 * @returns How many strings were looked for, and those found
 */
function translationsInEditor(code, translated, englishValues) {
  const looked = translated.filter(
    (value) => value.length >= 24 && !/["'`\\]/.test(value) && !englishValues.has(value),
  );
  return { looked: looked.length, found: looked.filter((value) => code.includes(value)) };
}

/**
 * The Day.js locale objects a bundle holds, by name: every object literal with a string `name`
 * and an object `relativeTime`, which is what the build trims each locale to
 * (`trimDayjsLocaleFields`). Read from the syntax tree, so neither the minifier's spelling nor a
 * string two locales share ("om %s" is Danish and Bokmål alike) can stand in for one.
 *
 * @param ast - Parsed module
 * @returns The names found, sorted and unique
 */
function dayjsLocalesIn(ast) {
  const found = new Set();
  const key = (property) =>
    property.key?.type === 'Identifier' && !property.computed
      ? property.key.name
      : property.key?.type === 'Literal'
        ? String(property.key.value)
        : undefined;
  walk(ast.body, (node) => {
    if (node.type !== 'ObjectExpression') return;
    const fields = new Map(
      node.properties.filter((p) => p.type === 'Property').map((p) => [key(p), p.value]),
    );
    const name = fields.get('name');
    if (
      name?.type === 'Literal' &&
      typeof name.value === 'string' &&
      fields.get('relativeTime')?.type === 'ObjectExpression'
    ) {
      found.add(name.value);
    }
  });
  return [...found].sort();
}

/**
 * The transfer sizes `docs/guide/installation.md` quotes: the card, the largest card language
 * file, the editor, the largest editor language file, since a user downloads at most one of each
 * kind, the to-do file, the dialogs and Year's file, which has a sentence of its own.
 *
 * The page tells someone deciding whether to gzip by hand exactly what they save, so the
 * numbers have to be the numbers this build actually emits. They are prose, and prose does
 * not fail: both raw figures sat a kilobyte low because the bundle had grown since they
 * were written, and nothing anywhere noticed. Deriving them here means the build that
 * changes a size is the build that reports the stale sentence.
 *
 * Each entry names the sentence to read the pair out of and how to weigh the files. A
 * pattern that stops matching is itself a failure: reword the page and this check would
 * otherwise go quiet while still reporting success.
 *
 * The page says "about", and each figure may sit within `share` of the build, 5%. An exact
 * figure changed with nearly every pull request that touched `src/`, and since parallel
 * branches each wrote their own, merging them conflicted on this one line over and over
 * (backlog item 450). A reader deciding whether to gzip by hand is served as well by 860 KB
 * as by 862 KB, and a figure further off than 5% still fails, naming the one to write, which
 * resets the headroom.
 *
 * Under that band sits a floor per claim, for the files too small for 5% to reach a
 * kilobyte. A build's byte count is the same everywhere, so the uncompressed floor is 0.
 * Deflate output is not: the same bytes at the same level measured 57,860 under Node 25
 * (zlib-ng) and 58,448 under Node 22 (zlib 1.3.1), and the page's own `gzip -9` gave 57,881
 * under Apple gzip — a ~1% spread that happens to straddle a kilobyte, so the honest figure
 * is 57 or 58 depending on who is asking. The published pair is the one a Linux host gives,
 * since that is what Home Assistant runs on; the gzipped floor of 1 KB absorbs the rest.
 */
const DOC_SIZES = {
  path: join(ROOT, 'docs', 'guide', 'installation.md'),
  files: [
    'calendar-card-pro.js',
    'the largest card language file',
    'editor.js',
    'the largest editor language file',
    'todos.js',
    'dialogs.js',
  ],
  claims: [
    {
      what: 'uncompressed',
      pattern:
        /the card transfers at its full\s+size of about\s+(\d+)\s*KB, its\s+language\s+file\s+at\s+up\s+to\s+(\d+)\s*KB,\s+the\s+editor\s+at\s+(\d+)\s*KB,\s+an\s+editor\s+language\s+file\s+at\s+up\s+to\s+(\d+)\s*KB,\s+the\s+to-do\s+file\s+at\s+(\d+)\s*KB\s+and\s+the\s+dialogs\s+at\s+(\d+)\s*KB/,
      floor: 0,
      measure: (file) => statSync(join(DIST, file)).size,
    },
    {
      what: 'gzipped',
      pattern:
        /brings the card to\s+about\s+(\d+)\s*KB, its\s+language\s+file\s+to\s+at\s+most\s+(\d+)\s*KB,\s+the\s+editor\s+to\s+(\d+)\s*KB,\s+an\s+editor\s+language\s+file\s+to\s+at\s+most\s+(\d+)\s*KB,\s+the\s+to-do\s+file\s+to\s+(\d+)\s*KB\s+and\s+the\s+dialogs\s+to\s+(\d+)\s*KB/,
      floor: 1,
      measure: (file) => gzipSync(readFileSync(join(DIST, file)), { level: 9 }).length,
    },
  ],
  year: [
    {
      what: 'uncompressed',
      pattern: /`year\.js`, which only a card that shows Year loads, is (\d+) KB/,
      floor: 0,
      measure: (file) => statSync(join(DIST, file)).size,
    },
    {
      what: 'gzipped',
      pattern: /Compressed, `year\.js` is (\d+) KB/,
      floor: 1,
      measure: (file) => gzipSync(readFileSync(join(DIST, file)), { level: 9 }).length,
    },
  ],
  share: 0.05,
};

/**
 * How far, in whole kilobytes, the installation page may stray from a file's size.
 *
 * @param actual - The file's size in whole kilobytes, truncated
 * @param floor - The claim's own allowance, which applies where 5% of the file is less
 * @returns The largest difference between the page's figure and `actual` that passes
 */
export function sizeAllowance(actual, floor) {
  return Math.max(floor, Math.floor(actual * DOC_SIZES.share));
}

/**
 * Check the installation page's transfer sizes against the emitted files.
 *
 * Quoted in whole kilobytes, truncated — 191,767 bytes reads as 191 KB — so a change has to
 * cross a kilobyte before it is worth reporting.
 *
 * @returns Nothing; failures are collected in `errors`
 */
function checkDocumentedSizes() {
  const label = 'docs/guide/installation.md';

  // The page quotes the released files; a dev-only build has nothing to compare against.
  const languages = languageCodes().map((code) => `editor-${code}.js`);
  const cardLanguages = cardLanguageCodes().map(
    (code) => `calendar-card-pro-${code.toLowerCase()}.js`,
  );
  const sets = [
    ['calendar-card-pro.js'],
    cardLanguages,
    ['editor.js'],
    languages,
    ['todos.js'],
    ['dialogs.js'],
    ['year.js'],
  ];
  if (!sets.flat().every((file) => existsSync(join(DIST, file)))) return;

  let page;
  try {
    page = readFileSync(DOC_SIZES.path, 'utf8');
  } catch {
    error(label, 'is missing, so the transfer sizes it publishes cannot be checked');
    return;
  }

  const { files, claims, year } = DOC_SIZES;
  const every = [
    ...claims.map((claim) => ({ ...claim, files, of: sets })),
    ...year.map((claim) => ({ ...claim, files: ['year.js'], of: [['year.js']] })),
  ];
  for (const { what, pattern, floor, measure, files, of } of every) {
    if (!Number.isFinite(floor)) throw new Error(`DOC_SIZES' ${what} claim has no numeric floor`);
    const found = page.match(pattern);
    if (!found) {
      error(
        label,
        `no longer states the ${what} sizes of ${files.join(', ')} in a form this check can read. The ` +
          'sentence moved or was reworded — update the matching pattern in ' +
          'scripts/check-bundle.mjs, because a check that cannot find its subject reports ' +
          'success forever',
      );
      continue;
    }

    for (const [index, file] of files.entries()) {
      const claimed = Number(found[index + 1]);
      const actual = Math.floor(Math.max(...of[index].map(measure)) / 1000);
      const allowance = sizeAllowance(actual, floor);
      if (Math.abs(claimed - actual) > allowance) {
        error(
          label,
          `says ${file} is about ${claimed} KB ${what}; this build emits ${actual} KB, ` +
            `beyond the ${allowance} KB the page's "about" allows. Change the figure to ${actual}`,
        );
      }
    }
  }
}

/**
 * The headline size reductions the release surfaces quote against v3.6.0.
 *
 * Splitting the editor out is the release's marketing claim, so four surfaces put a
 * percentage in front of the reader — the README bullet HACS renders, the same bullet in the
 * archive, and the release notes twice. Unlike the installation page's kilobytes, nothing
 * derived them: they were measured by hand once and typed in. That is exactly how they went
 * stale. The gzip figure was 41.78% when it was written and read `42`; the card has grown
 * several hundred compressed bytes since, dropping it just below 41 while all four surfaces
 * still said 42 — overstating the benefit, which is the direction that misleads.
 *
 * Since v5.1.0 there are three: the README's bullet went when the landing page's retention rule
 * dropped v4.0 from its What's New, so its site is gone. The archive and the release notes keep
 * v4.0 for good, and their sites stay.
 *
 * The baseline is v3.6.0's published asset. It is tagged and released, so its bytes can never
 * change and are frozen here rather than downloaded: 351,905 raw, 98,613 compressed.
 *
 * That compressed baseline is deliberately Node's own zlib at level 9 — the identical call
 * this check makes on the new build — because a percentage only means anything when both of
 * its numbers come from one compressor. Deflate output is not reproducible across zlib
 * builds: that same v3.6.0 file is 98,613 bytes under Node 22's zlib and 98,184 under Apple's
 * gzip. Divide one implementation's baseline into another's build and the answer moves a full
 * point, which is enough to change the published figure. Measured consistently, every
 * implementation agrees on 41%, so the point of tolerance below is headroom for a zlib this
 * check has not met yet — not slack for pairing two of them.
 *
 * Percentages round rather than truncate, matching how the published figures were written.
 * Raw byte counts are identical everywhere, so that arm is exact — note it sits at 45.51%,
 * a hair above the 45.5 that rounds to 46, so a few dozen bytes of growth will flip it to 45
 * and this check will say so. That is the check working.
 *
 * 🚨 **`published` is what stops a moving oracle rewriting history.** These five sentences
 * describe the bundle that shipped as one particular version, and that bundle can never
 * change: `release.yml` fed this very file through `extract-release-notes.mjs` into a
 * GitHub release body which is now frozen and public. Measuring them against the working
 * tree made every later bundle growth demand an edit to a shipped release's notes — the
 * docs site would say 39% while the published release permanently said 41%, and v4.0.0's
 * notes would stop being true about v4.0.0. AGENTS.md says both halves outright:
 * RELEASE_NOTES.md is "a record of what was announced at the time; not rewritten", and the
 * two What's New surfaces are release-PR work that a feature PR must not touch.
 *
 * So while `published` is set the figures are asserted against it and the build is never
 * measured. The check keeps its teeth — an accidental edit to any of the five still fails —
 * but against a constant rather than against whatever the tree happens to weigh today.
 *
 * The measuring path is not gone, because it is genuinely valuable exactly once: while a
 * release is being prepared and the figure is being written. Set `published: null` then,
 * and every site is verified against the build being released. Freeze it again, with the
 * measured numbers, as part of cutting that release.
 *
 * Living figures are a different thing and deliberately still measured: the kilobyte sizes
 * on the installation page describe what a user downloads *today*, so they track the
 * bundle. Historical claims freeze; current figures track. That is the whole distinction.
 */
export const SIZE_CLAIMS = {
  baseline: { version: 'v3.6.0', raw: 351905, gzip: 98613 },
  file: 'calendar-card-pro.js',

  /**
   * The version these five sentences describe, and the figures it shipped with.
   *
   * `null` means that release is still being prepared — measure the build instead.
   */
  published: { version: 'v4.0.0', compressed: 41, 'on disk': 45 },

  claims: [
    {
      what: 'compressed',
      tolerance: 1,
      measure: (file) => gzipSync(readFileSync(join(DIST, file)), { level: 9 }).length,
      against: (b) => b.gzip,
      sites: [
        ['docs/guide/whats-new.md', /\*\*(\d+)% Smaller to Download\*\*/],
        ['docs/RELEASE_NOTES.md', /a card file (\d+)% smaller to download/],
        ['docs/RELEASE_NOTES.md', /The Card File Is (\d+)% Smaller to Download/],
        ['docs/RELEASE_NOTES.md', /every dashboard downloads is \*\*(\d+)% smaller\*\* compressed/],
      ],
    },
    {
      what: 'on disk',
      tolerance: 0,
      measure: (file) => statSync(join(DIST, file)).size,
      against: (b) => b.raw,
      sites: [['docs/RELEASE_NOTES.md', /the reduction is larger still, at \*\*(\d+)%\*\*/]],
    },
  ],
};

/**
 * Check the published reduction percentages.
 *
 * Against the frozen figures once the release they describe has shipped, and against the
 * build itself while that release is still being prepared. See the note on
 * {@link SIZE_CLAIMS} for why the two cases cannot be the same case.
 *
 * @param table - The claims to check; a test hands in its own
 * @returns The failures this call added to `errors`
 */
export function checkSizeClaims(table = SIZE_CLAIMS) {
  const start = errors.length;
  // The claims compare the released card; a dev-only build has nothing to compare against.
  if (!existsSync(join(DIST, table.file))) return [];

  const frozen = table.published;
  let sitesRead = 0;

  for (const { what, tolerance, measure, against, sites } of table.claims) {
    // A missing or renamed allowance compares as `> undefined`, which is never true, so every
    // figure would pass whatever it says.
    if (!Number.isFinite(tolerance)) {
      throw new Error(`SIZE_CLAIMS' ${what} claim has no numeric tolerance`);
    }
    const before = against(table.baseline);
    const measured = Math.round(((before - measure(table.file)) / before) * 100);

    // A shipped figure is checked against what shipped, never against today's bundle.
    const expected = frozen ? frozen[what] : measured;
    const allowed = frozen ? 0 : tolerance;

    if (frozen && expected === undefined) {
      error(
        'scripts/check-bundle.mjs',
        `SIZE_CLAIMS.published has no "${what}" figure, so that arm silently checks nothing`,
      );
      continue;
    }

    for (const [relative, pattern] of sites) {
      let page;
      try {
        page = readFileSync(join(ROOT, relative), 'utf8');
      } catch {
        error(relative, `is missing, so the ${what} reduction it publishes cannot be checked`);
        continue;
      }

      const found = page.match(pattern);
      if (!found) {
        error(
          relative,
          `no longer states the ${what} reduction in a form this check can read. The sentence ` +
            'moved or was reworded — update the matching pattern in scripts/check-bundle.mjs, ' +
            'because a check that cannot find its subject reports success forever',
        );
        continue;
      }

      sitesRead++;
      const claimed = Number(found[1]);
      if (Math.abs(claimed - expected) > allowed) {
        error(
          relative,
          frozen
            ? `says the card is ${claimed}% smaller ${what} than ${table.baseline.version}, ` +
                `but ${frozen.version} shipped with ${expected}% and its release notes are ` +
                `published — that sentence is a record of what was announced, not a live ` +
                `measurement. Restore ${expected}. If the bundle has grown, that is expected ` +
                `and belongs in the next release's notes, not in this one`
            : `claims the card is ${claimed}% smaller ${what} than ${table.baseline.version}; ` +
                `this build measures ${measured}%` +
                (allowed > 0 ? `, beyond the ${allowed} point allowed for compressor spread` : '') +
                `. Change the figure to ${measured}`,
        );
      }
    }
  }

  // A narrowed corpus that quietly went empty passes CI exactly like a healthy one.
  if (sitesRead === 0) {
    error(
      'scripts/check-bundle.mjs',
      'matched no size-claim sentence at all, so this check proved nothing. Either every ' +
        'pattern went stale at once, or the site list was emptied',
    );
  }
  return errors.slice(start);
}

/**
 * Check how the editor locates its language files, the way the card's editor URL is checked.
 *
 * @param file - The editor's file name
 * @param ast - Its parsed module
 * @param variant - The build variant
 */
function checkEditorLanguageUrls(file, ast, variant) {
  const { urlTemplates, hasImportMetaUrl, propagatesQuery } = editorImportShape(ast);
  const expected = `./${variant.prefix}*.js`;

  if (!hasImportMetaUrl) {
    error(
      `dist/${file}`,
      'does not contain import.meta.url. The editor locates its language files relative to ' +
        'its own module URL, so without it no language but English can load — see the ' +
        'import-meta note in rollup.config.mjs',
    );
  }

  if (!urlTemplates.includes(expected)) {
    const named = urlTemplates.filter((v) => v.includes('editor'));
    error(
      `dist/${file}`,
      `never constructs a URL like '${expected.replace(/\*/g, '<code>')}'` +
        `${named.length ? ` (found ${named.map((v) => `'${v.replace(/\*/g, '<code>')}'`).join(', ')})` : ''}. ` +
        `This is a ${variant.label} build, so it must name the ${variant.label} language files — ` +
        "the replace() entry for './editor-dev-' in rollup.config.mjs is what rewrites it. A " +
        'mismatch is an editor that stays in English, with nothing failing anywhere',
    );
  }

  if (!propagatesQuery) {
    error(
      `dist/${file}`,
      'does not copy its own query string onto the language file URL, so a language file would ' +
        'be fetched at a URL that never changes and served from a month-long cache after an ' +
        'update — see languageFileUrl() in src/rendering/editor/translations/files.ts',
    );
  }
}

/**
 * Check how the card locates its language files, as the editor's are checked: beside the card,
 * by this build's prefix, with the card's query copied on.
 *
 * @param file - The card's file name
 * @param ast - Its parsed module
 * @param variant - The build variant
 */
function checkCardLanguageUrls(file, ast, variant) {
  const { urlTemplates } = editorImportShape(ast);
  const expected = `./${variant.cardPrefix}*.js`;
  if (!urlTemplates.includes(expected)) {
    const named = urlTemplates.filter((v) => v.includes('calendar-card-pro'));
    error(
      `dist/${file}`,
      `never constructs a URL like '${expected.replace(/\*/g, '<code>')}'` +
        `${named.length ? ` (found ${named.map((v) => `'${v.replace(/\*/g, '<code>')}'`).join(', ')})` : ''}. ` +
        `This is a ${variant.label} build, so it must name the ${variant.label} card language ` +
        "files — the replace() entry for 'calendar-card-pro-dev' in rollup.config.mjs is what " +
        'rewrites it. A mismatch is a card that waits out its hold and then draws in English',
    );
    return;
  }

  // The query is copied where the URL is built: in the function holding the template, or in the
  // function the template is handed to (`siblingFileUrl`), whether the minifier inlined it or not.
  // Scoped so, as `checkTodosImport` is, because the editor's and the to-do URL copy a query too.
  const functions = new Map();
  walk(ast.body, (node) => {
    if (node.type === 'FunctionDeclaration' && node.id) functions.set(node.id.name, node);
    if (
      node.type === 'VariableDeclarator' &&
      node.id?.type === 'Identifier' &&
      /Function/.test(node.init?.type ?? '')
    ) {
      functions.set(node.id.name, node.init);
    }
  });
  const copiesQuery = (fn) => {
    let reads = false;
    let copies = false;
    walk(fn, (node) => {
      if (isMemberNamed(node, 'search') && isNewUrl(node.object)) reads = true;
      if (node.type === 'AssignmentExpression' && isMemberNamed(node.left, 'search')) copies = true;
    });
    return reads && copies;
  };
  const isTemplate = (node) =>
    node?.type === 'TemplateLiteral' &&
    node.quasis.map((quasi) => quasi.value.cooked).join('*') === expected;
  const builders = [];
  const visit = (node, enclosing) => {
    if (!node || typeof node.type !== 'string') return;
    const inner = /Function/.test(node.type) ? node : enclosing;
    if (node.type === 'CallExpression' && node.arguments.some(isTemplate)) {
      const callee =
        node.callee.type === 'Identifier' ? functions.get(node.callee.name) : node.callee;
      builders.push([inner, /Function/.test(callee?.type ?? '') ? callee : null]);
    } else if (isTemplate(node) && !builders.some(([fn]) => fn === inner)) {
      builders.push([inner, null]);
    }
    for (const key of Object.keys(node)) {
      const value = node[key];
      if (Array.isArray(value)) value.forEach((child) => visit(child, inner));
      else if (value && typeof value.type === 'string') visit(value, inner);
    }
  };
  visit(ast, null);
  const unbusted = builders.filter(
    ([fn, callee]) => !(fn && copiesQuery(fn)) && !(callee && copiesQuery(callee)),
  );
  if (builders.length === 0 || unbusted.length > 0) {
    error(
      `dist/${file}`,
      `does not copy its own query onto the URL of its language files (${expected.replace(/\*/g, '<code>')}). ` +
        'HACS serves /hacsfiles/** for a month and appends ?hacstag= to the registered resource ' +
        'only, so a language file would never be fetched afresh after an update and would be ' +
        'refused as stale — see cardLanguageFileUrl() in src/translations/card-language-files.ts',
    );
  }
}

/**
 * The card's import of `todos.js`: a URL built beside the card's own, naming this build's to-do
 * file, with the card's query copied onto it in the same function. Scoped to that function rather
 * than to the whole file, because the editor's URL, built the same way, would otherwise answer
 * for a to-do URL that lost its query. And a dynamic import that takes no literal, which the card
 * must hold besides the editor's.
 *
 * @param file - The card file
 * @param ast - Its AST
 * @param variant - The build variant
 */
function checkTodosImport(file, ast, variant) {
  const scopes = [];
  let imports = 0;
  const visit = (node, scope) => {
    if (!node || typeof node.type !== 'string') return;
    let inner = scope;
    if (/Function/.test(node.type)) {
      inner = { names: false, copies: false, reads: false };
      scopes.push(inner);
    }
    if (node.type === 'ImportExpression' && node.source?.type !== 'Literal') imports += 1;
    if (inner) {
      if (isNewUrl(node) && node.arguments[0]?.value === `./${variant.todos}`) inner.names = true;
      if (isMemberNamed(node, 'search') && isNewUrl(node.object)) inner.reads = true;
      if (node.type === 'AssignmentExpression' && isMemberNamed(node.left, 'search')) {
        inner.copies = true;
      }
    }
    for (const key of Object.keys(node)) {
      const value = node[key];
      if (Array.isArray(value)) value.forEach((child) => visit(child, inner));
      else if (value && typeof value.type === 'string') visit(value, inner);
    }
  };
  visit(ast, null);
  const builders = scopes.filter((scope) => scope.names);
  if (builders.length !== 1) {
    error(
      `dist/${file}`,
      `builds a URL for './${variant.todos}' in ${builders.length} places, not one. The ` +
        "replace() entry for './todos-dev.js' in rollup.config.mjs names this build's file; a " +
        'mismatch is a card with lists whose to-do file 404s, and nothing else',
    );
  } else if (!builders[0].reads || !builders[0].copies) {
    error(
      `dist/${file}`,
      `does not copy its own query onto the URL of ${variant.todos}. HACS serves /hacsfiles/** ` +
        'for a month and appends ?hacstag= to the registered resource only, so the to-do file ' +
        'would never be fetched afresh — see todosModuleUrl() in src/utils/todos-loader.ts',
    );
  }
  if (imports < 3) {
    error(
      `dist/${file}`,
      `holds ${imports} dynamic import of a computed URL, where it imports the editor, ` +
        `${variant.todos} and ${variant.dialogs} by one each`,
    );
  }
}

/**
 * The card's naming of `zone.js`: this build's file and not the other build's. The URL is built by
 * `siblingFileUrl`, which copies the card's query and which the language files share, so the
 * literal is what is left to check.
 *
 * @param file - The card file
 * @param ast - Its AST
 * @param variant - The build variant
 */
function checkZoneName(file, ast, variant) {
  const other = Object.values(VARIANTS).find((each) => each.zone !== variant.zone).zone;
  const literals = [];
  walk(ast.body, (node) => {
    if (node.type === 'Literal' && typeof node.value === 'string') literals.push(node.value);
  });
  if (!literals.includes(`./${variant.zone}`) || literals.includes(`./${other}`)) {
    error(
      `dist/${file}`,
      `does not name './${variant.zone}' alone. The replace() entry for './zone-dev.js' in ` +
        "rollup.config.mjs names this build's file; a mismatch is a card that cannot draw in " +
        "Home Assistant's server time zone, and nothing else",
    );
  }
}

/**
 * The card's naming of `dialogs.js`: this build's file and not the other build's, as `checkZoneName`
 * reads `zone.js`'s, and the stamp by which the card knows the file built with it.
 *
 * @param file - The card file
 * @param ast - Its AST
 * @param variant - The build variant
 * @param dialogsAst - The AST of `dialogs.js`
 */
function checkDialogsName(file, ast, variant, dialogsAst) {
  const other = Object.values(VARIANTS).find((each) => each.dialogs !== variant.dialogs).dialogs;
  const literals = [];
  walk(ast.body, (node) => {
    if (node.type === 'Literal' && typeof node.value === 'string') literals.push(node.value);
  });
  if (!literals.includes(`./${variant.dialogs}`) || literals.includes(`./${other}`)) {
    error(
      `dist/${file}`,
      `does not name './${variant.dialogs}' alone. The replace() entry for './dialogs-dev.js' in ` +
        "rollup.config.mjs names this build's file; a mismatch is a card whose events open no " +
        'details, and nothing else',
    );
  }
  const stamp = dialogsAst && exportedConstants(dialogsAst).get('STAMP');
  if (!/^[0-9a-f]{12}$/.test(stamp ?? '') || !literals.includes(stamp)) {
    error(
      `dist/${file}`,
      `does not carry the stamp of ${variant.dialogs} (${JSON.stringify(stamp)}), and would refuse ` +
        'it. The replace() entry for DIALOGS_STAMP in rollup.config.mjs writes it into both',
    );
  }
}

/**
 * What a file that is handed what it shares with the card, `dialogs.js` or `year.js`, must and must
 * not hold: no import of any kind and no Lit, both of which the card hands it, and no Day.js locale;
 * and the stamp the card knows it by, beside the function that takes the kit.
 *
 * @param file - The file
 * @param code - Its text
 * @param ast - Its AST
 */
function checkHandedFile(file, code, ast) {
  let imports = 0;
  walk(ast.body, (node) => {
    if (node.type === 'ImportExpression' || node.type === 'ImportDeclaration') imports += 1;
  });
  if (imports > 0 || code.includes('litHtmlVersions')) {
    error(
      `dist/${file}`,
      'imports a module or carries a Lit of its own. It takes what it shares with the card from ' +
        'the kit (scripts/file-kits.mjs); a second Lit draws with another build',
    );
  }
  if (dayjsLocalesIn(ast).length > 0) error(`dist/${file}`, 'holds Day.js locale data');
  const exported = exportedConstants(ast);
  if (!/^[0-9a-f]{12}$/.test(exported.get('STAMP') ?? '') || !exported.has('install')) {
    error(
      `dist/${file}`,
      `exports ${[...exported.keys()].join(', ') || 'nothing'} and the stamp ` +
        `${JSON.stringify(exported.get('STAMP'))}, where the card looks for install() and a stamp ` +
        'of twelve digits. rollup.config.mjs writes the stamp in',
    );
  }
}

/**
 * Runs the built card and its dialogs once (`run-built-card.mjs`), which shows what no reading of
 * either file does.
 *
 * @param variant - The build variant
 * @param card - The card file
 */
function runBuiltCard(variant, card) {
  const runner = fileURLToPath(new URL('./run-built-card.mjs', import.meta.url));
  const { stdout, stderr, status } = spawnSync(process.execPath, [runner, DIST, card], {
    encoding: 'utf8',
    timeout: 60_000,
  });
  const problems = stdout.split('\n').filter(Boolean);
  if (status !== 0 && problems.length === 0)
    problems.push(`could not be run: ${stderr.slice(0, 600)}`);
  for (const problem of problems) error(`dist/${card} with ${variant.dialogs}`, problem);
}

/**
 * What `zone.js` must and must not hold: no import of any kind, no Lit, no custom element, no
 * Day.js locale, and the card's version, which the card checks before it uses the file.
 *
 * @param file - The time-zone file
 * @param code - Its text
 * @param ast - Its AST
 */
function checkZoneFile(file, code, ast) {
  let imports = 0;
  walk(ast.body, (node) => {
    if (node.type === 'ImportExpression' || node.type === 'ImportDeclaration') imports += 1;
  });
  if (imports > 0) {
    error(`dist/${file}`, 'imports a module. The time-zone engine imports nothing');
  }
  if (code.includes('litHtmlVersions') || code.includes('customElements')) {
    error(`dist/${file}`, 'carries Lit or defines an element. It is the time-zone engine alone');
  }
  if (dayjsLocalesIn(ast).length > 0) {
    error(`dist/${file}`, 'holds Day.js locale data');
  }
  const exported = exportedConstants(ast);
  if (exported.get('VERSION') !== VERSION) {
    error(
      `dist/${file}`,
      `exports VERSION ${JSON.stringify(exported.get('VERSION'))}, not ${VERSION}. The card ` +
        "refuses a time-zone file of another version; the replace() of CURRENT: 'vPLACEHOLDER' " +
        'did not reach src/zone/index.ts',
    );
  }
  // The engine itself, which the card calls once the file is in.
  const functions = new Set();
  walk(ast.body, (node) => {
    if (node.type === 'FunctionDeclaration' && node.id) functions.add(node.id.name);
  });
  let factory = false;
  walk(ast.body, (node) => {
    if (node.type !== 'ExportNamedDeclaration') return;
    for (const specifier of node.specifiers ?? []) {
      const name = specifier.exported.name ?? specifier.exported.value;
      if (name === 'createZoneEngine' && functions.has(specifier.local.name)) factory = true;
    }
    if (node.declaration?.type === 'FunctionDeclaration') {
      factory ||= node.declaration.id?.name === 'createZoneEngine';
    }
  });
  if (!factory) {
    error(
      `dist/${file}`,
      'does not export the function createZoneEngine, which the card calls once the file is in',
    );
  }
}

/**
 * What `todos.js` must and must not hold: no import of any kind, since it is handed everything
 * it needs as the card's kit; no Lit of its own, which would draw with another build's Lit; no
 * custom element; no Day.js locale; and the card's version and kit version, which the card
 * checks before it installs the file.
 *
 * @param file - The to-do file
 * @param code - Its text
 * @param ast - Its AST
 */
function checkTodosFile(file, code, ast) {
  let imports = 0;
  walk(ast.body, (node) => {
    if (node.type === 'ImportExpression') imports += 1;
  });
  if (imports > 0) {
    error(`dist/${file}`, 'imports a module at run time. It must take everything from the kit');
  }
  if (code.includes('litHtmlVersions')) {
    error(
      `dist/${file}`,
      'carries a Lit runtime of its own. Lit comes from the card through the kit ' +
        '(src/todos/kit.ts); a second copy draws with another build and doubles the download',
    );
  }
  if (code.includes('customElements')) {
    error(`dist/${file}`, 'touches customElements. The to-do file defines no element of its own');
  }
  const locales = dayjsLocalesIn(ast);
  if (locales.length > 0) {
    error(`dist/${file}`, `holds Day.js locale data (${locales.slice(0, 3).join(', ')})`);
  }
  const exported = exportedConstants(ast);
  const kit = Number(readFileSync(KIT_TS, 'utf8').match(/KIT_VERSION = (\d+);/)?.[1]);
  if (exported.get('VERSION') !== VERSION) {
    error(
      `dist/${file}`,
      `exports VERSION ${JSON.stringify(exported.get('VERSION'))}, not ${VERSION}. The card ` +
        "refuses a to-do file of another version; the replace() of CURRENT: 'vPLACEHOLDER' did " +
        'not reach src/todos/index.ts',
    );
  }
  if (!Number.isInteger(kit) || exported.get('KIT_VERSION') !== kit) {
    error(
      `dist/${file}`,
      `exports KIT_VERSION ${exported.get('KIT_VERSION')}, where src/todos/kit.ts says ${kit}`,
    );
  }
}

/**
 * The constant values a module exports, by exported name, where each is a literal: directly
 * (`export const X = 1`) or through a local constant (`const a = 1; export { a as X }`).
 *
 * @param ast - The module's AST
 * @returns The values
 */
function exportedConstants(ast) {
  const locals = new Map();
  walk(ast.body, (node) => {
    if (node.type === 'VariableDeclarator' && node.id.type === 'Identifier') {
      if (node.init?.type === 'Literal') locals.set(node.id.name, node.init.value);
      // A stamp read off an object: `const s = { CURRENT: "6.2.0" }; const v = s.CURRENT`.
      if (node.init?.type === 'ObjectExpression') {
        for (const property of node.init.properties) {
          if (property.value?.type === 'Literal') {
            locals.set(
              `${node.id.name}.${property.key?.name ?? property.key?.value}`,
              property.value.value,
            );
          }
        }
      }
      if (node.init?.type === 'MemberExpression' && node.init.object.type === 'Identifier') {
        const key = `${node.init.object.name}.${node.init.property.name ?? node.init.property.value}`;
        if (locals.has(key)) locals.set(node.id.name, locals.get(key));
      }
    }
  });
  const exported = new Map();
  walk(ast.body, (node) => {
    if (node.type !== 'ExportNamedDeclaration') return;
    for (const specifier of node.specifiers ?? []) {
      exported.set(specifier.exported.name, locals.get(specifier.local.name));
    }
    for (const declaration of node.declaration?.declarations ?? []) {
      exported.set(declaration.id.name, locals.get(declaration.id.name));
    }
  });
  return exported;
}

/**
 * Check the editor element's `@state()` members in an emitted editor, dev or production. The
 * build renames each with the string its decorator hands Lit (`keyEditorStates` in
 * `rollup.config.mjs`); a name left behind in either place means Lit and the element disagree on
 * it, and the editor stops redrawing when that state changes, with nothing thrown. So each name a
 * decorator hands Lit (`decorate([…], X.prototype, "k")`) must also be read as a property, or the
 * two were renamed apart.
 *
 * @param file - The editor bundle
 * @param ast - Its AST
 * @returns The sentence for the success line
 */
function checkEditorStates(file, ast) {
  const names = new Set(editorStateMembers(join(ROOT, 'src')));
  const left = new Set();
  const keys = new Set();
  const read = new Set();
  walk(ast.body, (node) => {
    if (node.type === 'Literal' && names.has(node.value)) left.add(node.value);
    if (node.type === 'MemberExpression' && !node.computed) {
      if (names.has(node.property.name)) left.add(node.property.name);
      read.add(node.property.name);
    }
    const [, owner, key] = node.type === 'CallExpression' ? node.arguments : [];
    if (
      owner?.type === 'MemberExpression' &&
      owner.property.name === 'prototype' &&
      key?.type === 'Literal' &&
      typeof key.value === 'string'
    ) {
      keys.add(key.value);
    }
  });
  if (names.size === 0 || keys.size < names.size) {
    error(
      `dist/${file}`,
      `could not be checked: element.ts declares ${names.size} @state() members and the bundle ` +
        `holds ${keys.size} decorated keys`,
    );
  }
  const unread = [...keys].filter((key) => !read.has(key));
  if (unread.length) {
    error(
      `dist/${file}`,
      `decorates ${unread.slice(0, 5).join(', ')} for Lit, which nothing reads as a property: ` +
        'the decorator and the member were renamed apart, and the editor will not redraw for ' +
        'it; see keyEditorStates() in rollup.config.mjs',
    );
  }
  if (left.size) {
    error(
      `dist/${file}`,
      `still names ${[...left].slice(0, 5).join(', ')}, which the build renames with the string ` +
        "its @state() decorator hands Lit. Lit and the element then disagree on the member's " +
        'name and the editor stops redrawing for it; see keyEditorStates() in rollup.config.mjs',
    );
  }
  return ` ${file}: none of its ${names.size} @state() names survives.`;
}

/**
 * Check renamed private members in the emitted production card or to-do bundle.
 *
 * The build renames them by a rule over the source (`cardPrivateMembers` in `rollup.config.mjs`),
 * and refuses a source that names one in a string. This reads the bundle instead, which holds
 * the libraries too: a renamed name left as a property name means terser was handed a pattern
 * the bundle disagrees with, and one in a string or a template's property binding is a read by
 * name that the rename broke. The names the rule keeps must still appear, or the scan proved
 * nothing.
 *
 * @param file - The production bundle
 * @param ast - Its AST
 * @param todos - Whether this is the to-do bundle
 * @returns The sentence for the success line
 */
function checkRenamedMembers(file, ast, todos = false) {
  const { names, kept } = cardPrivateMembers(join(ROOT, 'src'), todos);
  const renamed = new Set(names);
  const keptNames = new Set(kept);
  const survived = new Set();
  const quoted = new Set();
  let keptSeen = 0;
  const todoNames = todos ? names.filter((name) => !name.startsWith('_')) : [];

  walk(ast.body, (node) => {
    const key =
      node.type === 'MemberExpression' && !node.computed
        ? node.property
        : (node.type === 'MethodDefinition' || node.type === 'PropertyDefinition') && !node.computed
          ? node.key
          : null;
    if (key?.type === 'Identifier') {
      // Terser's own names for the renamed members are one or two characters and may coincide
      // with a short original (`_t`), so only a longer name tells a survivor apart.
      if (renamed.has(key.name) && key.name.length > 3) survived.add(key.name);
      if (keptNames.has(key.name)) keptSeen++;
    }
    if (node.type === 'Literal' && typeof node.value === 'string' && renamed.has(node.value)) {
      quoted.add(node.value);
    }
    if (node.type === 'TemplateElement') {
      for (const [, name] of (node.value.cooked ?? '').matchAll(/\s\.([\w$]+)\s*=/g)) {
        if (renamed.has(name)) quoted.add(name);
      }
    }
  });

  if (names.length === 0 || keptSeen === 0 || (todos && todoNames.length === 0)) {
    error(
      `dist/${file}`,
      `could not be checked for its renamed members: the rule renames ${names.length} and the ` +
        `bundle holds ${keptSeen} uses of the ${kept.length} it keeps` +
        `${todos ? ` and has ${todoNames.length} plain to-do candidates` : ''}, so the scan proved ` +
        'nothing. See cardPrivateMembers() in rollup.config.mjs',
    );
  }
  if (survived.size) {
    error(
      `dist/${file}`,
      `still names ${[...survived].slice(0, 5).join(', ')} as a property, which the build ` +
        'renames. Terser was handed a pattern this bundle disagrees with; see cardMemberPattern() ' +
        'in rollup.config.mjs',
    );
  }
  if (quoted.size) {
    error(
      `dist/${file}`,
      `names ${[...quoted].slice(0, 5).join(', ')} in a string or a template binding, but the ` +
        'build renames that member, so whatever reads it by name finds nothing. Read the ' +
        'member directly, or keep it by the rule in cardPrivateMembers() in rollup.config.mjs',
    );
  }
  return ` ${file}: none of the ${names.length} eligible private names survives as a property name or is named in a string.`;
}

function main() {
  let entries;
  try {
    entries = readdirSync(DIST, { withFileTypes: true });
  } catch {
    console.error('dist/ does not exist. Run `npm run build` (or `npx rollup -c`) first.');
    process.exit(1);
  }

  // HACS fetches no subdirectories.
  for (const entry of entries) {
    if (entry.isDirectory()) {
      error(
        `dist/${entry.name}/`,
        'is a directory — HACS fetches no subdirectories, so nothing in it would ever be downloaded',
      );
    }
  }

  const files = entries.filter((e) => e.isFile()).map((e) => e.name);
  const jsFiles = files.filter((f) => f.endsWith('.js'));

  if (jsFiles.length === 0) {
    console.error('dist/ holds no JavaScript. Run `npm run build` (or `npx rollup -c`) first.');
    process.exit(1);
  }

  // 6. Sourcemaps. Nothing publishes a .map — the release workflow attaches `dist/*.js`,
  // which does not match `*.js.map` — so a reference to one resolves to a 404 in every
  // user's browser.
  for (const file of files) {
    if (file.endsWith('.map')) {
      error(
        `dist/${file}`,
        'is a sourcemap. Sourcemaps are not distributed; check output.sourcemap in rollup.config.mjs',
      );
    }
  }

  const variant = findVariant(jsFiles);
  const english = parseEnglishStrings(readFileSync(STRINGS_TS, 'utf8'), STRINGS_TS);
  const translated = [];
  const cardTranslated = [];
  const scanWorks = lookbehindScanWorks();
  const syntaxWorks = syntaxCheckWorks();
  let literalsScanned = 0;
  const asts = new Map();
  let readInFull = 0;
  let readInPart = 0;
  const renamedLines = [];

  for (const file of jsFiles) {
    const code = readFileSync(join(DIST, file), 'utf-8');

    if (
      file === 'calendar-card-pro.js' &&
      /Object\.defineProperty\(\s*Element\.prototype\s*,\s*['"]scrollTop['"]/.test(code)
    ) {
      error(
        `dist/${file}`,
        'ships the dev reading trace interceptor on Element.prototype.scrollTop',
      );
    }

    if (code.includes('sourceMappingURL')) {
      error(
        `dist/${file}`,
        "contains a sourceMappingURL comment. The .map is not distributed, so this 404s in every user's browser",
      );
    }

    // A language file is data, checked for its exact content; a partial translation is small.
    const editorLanguage = variant?.languages.includes(file);
    if (editorLanguage) {
      const lang = file.slice(variant.prefix.length, -'.js'.length);
      translated.push(...checkLanguageFile(file, lang, english.keys));
    }
    const cardLanguage = variant?.cardLanguages.includes(file);
    if (cardLanguage) {
      const lang = file.slice(variant.cardPrefix.length, -'.js'.length);
      const spelled = cardLanguageCodes().find((code) => code.toLowerCase() === lang);
      cardTranslated.push(...checkCardLanguageFile(file, spelled));
    }
    const language = editorLanguage || cardLanguage;

    const bytes = Buffer.byteLength(code);
    // The time-zone engine is small by design, and Year's file until it draws; `checkZoneFile` and
    // `checkHandedFile` hold them to what they must be.
    const small = [variant?.zone, variant?.year].includes(file);
    if (!language && !small && bytes < STUB_MAX_BYTES) {
      error(
        `dist/${file}`,
        `is only ${bytes} B — too small to be a real build, so it is a stub or a facade. The ` +
          'card, the editor and the to-do file are meant to be self-contained bundles; a facade ' +
          'entry is the shape this build deliberately left behind',
      );
    }

    const ast = parse(code, `dist/${file}`);
    if (!ast) continue;
    asts.set(file, ast);

    // Each emitted file is a self-contained bundle.
    for (const specifier of importedSpecifiers(ast)) {
      const target = resolveRelative(specifier);

      if (variant && target === variant.card && file !== variant.card) {
        error(
          `dist/${file}`,
          `imports './${variant.card}', the registered resource. HACS appends ?hacstag= to that ` +
            'URL and relative specifiers drop the query, so the browser would fetch the card a ' +
            'second time as a separate module and evaluate it twice — "NotSupportedError: the ' +
            'name has already been used with this registry". The two separate Rollup builds are ' +
            'what prevent this; one build with code-splitting brings it straight back',
        );
        continue;
      }

      error(
        `dist/${file}`,
        `imports '${specifier}'. Each emitted file is a self-contained bundle and should import ` +
          'nothing — a static import means the build code-split, which is the shape that ' +
          'reintroduces the ?hacstag= double-evaluation trap',
      );
    }

    // Syntax Safari 15 cannot parse.
    if (syntaxWorks) {
      for (const problem of syntaxBeyondSafari15(code)) {
        error(
          `dist/${file}`,
          `uses ${problem}. Safari 15 cannot parse it, so on an iPhone or iPad that stops at ` +
            'iOS 15 this whole file fails to load. The build lowers src/ to ES2021, so look ' +
            'first at a dependency the build bundles, then at a regular expression literal in ' +
            'src/, which esbuild passes through as written',
        );
      }
    }

    // Regular expressions Safari 15 cannot parse.
    if (scanWorks) {
      const expressions = regularExpressions(ast);
      literalsScanned += expressions.filter(({ kind }) => kind === 'literal').length;
      readInFull += expressions.filter(({ complete }) => complete).length;
      readInPart += expressions.filter(({ complete }) => !complete).length;
      checkLookbehinds(`dist/${file}`, expressions);
    }
    if (syntaxWorks) {
      for (const problem of regExpCallsBeyondSafari15(regExpCalls(ast))) {
        error(`dist/${file}`, problem);
      }
    }

    if (variant && file === variant.editor) {
      checkEditorLanguageUrls(file, ast, variant);
      renamedLines.push(checkEditorStates(file, ast));
      continue;
    }

    if (variant && file === variant.zone) {
      checkZoneFile(file, code, ast);
      continue;
    }

    if (variant && (file === variant.dialogs || file === variant.year)) {
      checkHandedFile(file, code, ast);
      if (variant.label === 'production') renamedLines.push(checkRenamedMembers(file, ast));
      continue;
    }

    if (variant && file === variant.todos) {
      checkTodosFile(file, code, ast);
      if (variant.label === 'production') renamedLines.push(checkRenamedMembers(file, ast, true));
      continue;
    }

    if (!variant || file !== variant.card) continue;

    checkTodosImport(file, ast, variant);
    checkZoneName(file, ast, variant);
    checkCardLanguageUrls(file, ast, variant);
    if (variant.label === 'production') renamedLines.push(checkRenamedMembers(file, ast));

    const { urlLiterals, hasImportMetaUrl, propagatesQuery } = editorImportShape(ast);

    // The editor URL depends on `import.meta.url` surviving the build.
    if (!hasImportMetaUrl) {
      error(
        `dist/${file}`,
        'does not contain import.meta.url. The card locates the editor relative to its own ' +
          'module URL, and esbuild lowers import.meta to the literal {} unless ' +
          "supported: { 'import-meta': true } is set or the target is es2020 or later — so " +
          'import.meta.url is undefined and the editor can never be fetched. Nothing else in the ' +
          'project can see this: it typechecks, builds, lints and tests clean',
      );
    }

    // Dev and production builds must name their matching editor file.
    if (!urlLiterals.includes(`./${variant.editor}`)) {
      const named = urlLiterals.filter((v) => typeof v === 'string' && v.includes('editor'));
      error(
        `dist/${file}`,
        `never constructs a URL for './${variant.editor}'${named.length ? ` (found ${named.map((v) => `'${v}'`).join(', ')})` : ''}. ` +
          `This is a ${variant.label} build, so it must name the ${variant.label} editor — the ` +
          "replace() entry for './editor-dev.js' in rollup.config.mjs is what rewrites it. A " +
          'mismatch is a dead editor and nothing else: everything builds, and it 404s only when ' +
          'someone opens it',
      );
    }

    // The editor URL must inherit the card's cache-busting query string.
    if (!propagatesQuery) {
      error(
        `dist/${file}`,
        'does not copy its own query string onto the editor URL. HACS serves /hacsfiles/** with ' +
          'max-age=2678400 and appends ?hacstag= to the registered resource only, so without ' +
          'propagation the editor is fetched at a URL that never changes — see editorModuleUrl() ' +
          'in src/utils/editor-url.ts',
      );
    }
  }

  if (variant && asts.has(variant.card)) {
    checkDialogsName(variant.card, asts.get(variant.card), variant, asts.get(variant.dialogs));
    runBuiltCard(variant, variant.card);
  }

  // Translations bundled back into the editor, which every editor open would pay for.
  let leakLine = '';
  if (variant && jsFiles.includes(variant.editor)) {
    const englishValues = new Set(english.entries.values());
    const editorCode = readFileSync(join(DIST, variant.editor), 'utf8');
    const { looked, found } = translationsInEditor(editorCode, translated, englishValues);
    if (variant.languages.length > 0 && looked === 0) {
      error(
        `dist/${variant.editor}`,
        'could not be checked for bundled translations: no translated string qualified, so ' +
          'the check proved nothing. See translationsInEditor() in scripts/check-bundle.mjs',
      );
    }
    for (const value of found.slice(0, 3)) {
      error(
        `dist/${variant.editor}`,
        `holds the translated string ${JSON.stringify(value)}. Every editor language but ` +
          'English and British English ships as a file of its own, so a translation inside ' +
          'the editor is downloaded by everyone who opens it. Look for an import of ' +
          'translations/index.ts where translations/held.ts is meant',
      );
    }
    leakLine = ` None of ${looked} translated strings is inside ${variant.editor}.`;
  }

  // Card and to-do translations bundled back into the card or `todos.js`, which every dashboard
  // with them would pay for.
  let cardLeakLine = '';
  if (variant && variant.cardLanguages.length > 0) {
    const englishStrings = new Set(
      [CARD_LANGUAGES_DIR, TODO_LANGUAGES_DIR].flatMap((dir) =>
        Object.values(JSON.parse(readFileSync(join(dir, 'en.json'), 'utf8'))).flatMap(allStrings),
      ),
    );
    let looked = 0;
    for (const file of [variant.card, variant.todos].filter((f) => jsFiles.includes(f))) {
      const result = cardTranslationsIn(
        readFileSync(join(DIST, file), 'utf8'),
        cardTranslated,
        englishStrings,
      );
      looked = result.looked;
      for (const value of result.found.slice(0, 3)) {
        error(
          `dist/${file}`,
          `holds the translated string ${JSON.stringify(value)}. Every card language but English ` +
            'ships as a file of its own, so a translation here is downloaded by every dashboard. ' +
            'Look for an import of translations/registry.ts or translations/todos/registry.ts',
        );
      }
    }
    if (looked === 0) {
      error(
        `dist/${variant.card}`,
        'could not be checked for bundled card translations: no translated string qualified, ' +
          'so the check proved nothing. See cardTranslationsIn() in scripts/check-bundle.mjs',
      );
    }
    cardLeakLine = ` None of ${looked} translated card and to-do strings is inside ${variant.card} or ${variant.todos}.`;
  }

  // Each card language file brings the Day.js locale of its language, and nothing else holds one.
  // The files are the control: a shape the build no longer emits fails there, rather than passing
  // the bundles for the wrong reason.
  let dayjsLine = '';
  if (variant) {
    const carriers = variant.cardLanguages.filter((file) => asts.has(file));
    for (const file of carriers) {
      const found = dayjsLocalesIn(asts.get(file));
      if (found.length !== 1) {
        error(
          `dist/${file}`,
          `holds ${found.length} Day.js locales rather than its language's. See dayjsLocalesIn() ` +
            'in scripts/check-bundle.mjs',
        );
      }
    }
    const others = [...asts.keys()].filter((file) => !carriers.includes(file));
    for (const file of others) {
      const found = dayjsLocalesIn(asts.get(file));
      if (found.length) {
        error(
          `dist/${file}`,
          `holds Day.js locale data (${found.slice(0, 5).join(', ')}${found.length > 5 ? ', …' : ''}), ` +
            "which belongs in the card's language files alone",
        );
      }
    }
    // Day.js itself, which the editor has no use for, told by what a grammar is read from.
    const readsGrammar = (file) => readFileSync(join(DIST, file), 'utf8').includes('.relativeTime');
    if (asts.has(variant.card) && !readsGrammar(variant.card)) {
      error(`dist/${variant.card}`, 'shows no Day.js, so the editor could not be checked for it');
    }
    if (asts.has(variant.editor) && readsGrammar(variant.editor)) {
      error(
        `dist/${variant.editor}`,
        'bundles Day.js. An editor module imports something that reaches src/utils/format.ts or ' +
          'src/translations/dayjs.ts. Import what the editor needs from a module that does not lead ' +
          'there, as entities.ts › resolvedLabel does',
      );
    }
    // The report on a configuration, told by one of its sentences, which only the editor's file holds.
    const reports = (file) =>
      readFileSync(join(DIST, file), 'utf8').includes('cannot be overridden');
    if (asts.has(variant.editor) && !reports(variant.editor)) {
      error(`dist/${variant.editor}`, 'does not hold the report on a configuration (reportConfig)');
    }
    if (asts.has(variant.card) && reports(variant.card)) {
      error(
        `dist/${variant.card}`,
        "holds the report on a configuration, which belongs in the editor's file: something the " +
          'card loads imports src/config/v8/report.ts',
      );
    }
    dayjsLine =
      ` Each of the ${carriers.length} card language files words its own relative times; none of ` +
      `the other ${others.length} files holds a Day.js locale.`;
  }

  // A scan that found nothing to scan passes exactly like one that found nothing wrong.
  if (scanWorks && literalsScanned === 0) {
    error(
      'dist/',
      'yielded no regular expression literal at all, so the lookbehind scan proved nothing. ' +
        'A real build holds dozens; check regularExpressions() in scripts/check-bundle.mjs',
    );
  }

  checkDocumentedSizes();
  checkSizeClaims();

  if (errors.length > 0) {
    for (const message of errors) {
      console.error(`::error::${message}`);
    }
    console.error(`\n${errors.length} bundle problem${errors.length === 1 ? '' : 's'}.`);
    process.exit(1);
  }

  const sizes = jsFiles
    .sort()
    .map((f) => `${f} (${statSync(join(DIST, f)).size} B)`)
    .join(', ');

  // Said with the count it rests on: a pattern built at runtime is read only in its fixed parts.
  console.log(
    `Bundle is intact: ${sizes}. Every file parses as ES${SYNTAX_FLOOR} with no class static ` +
      `block, as Safari 15 does. No lookbehind in ${readInFull} regular expressions read in ` +
      `full, or in the fixed parts of ${readInPart} built at runtime.${leakLine}${cardLeakLine}${dayjsLine}${renamedLines.join('')}`,
  );
}

// Run as a script, but not when a test imports the size allowance above. Real paths on both
// sides, because a gate that misjudged this through a symlink would exit 0 having checked nothing.
const invokedDirectly =
  process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));

if (invokedDirectly) main();
