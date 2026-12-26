import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

import ts from 'typescript';

import { SUBSTITUTIONS, deriveEnGb } from './en-gb.mjs';

export const EDITOR_TRANSLATION_GLOB = '**/src/rendering/editor/translations/*.json';
const DECODER_ID = '\0compact-editor-strings:decoder';
const RELATIVE_KEYS = [
  'future',
  'past',
  's',
  'm',
  'mm',
  'h',
  'hh',
  'd',
  'dd',
  'M',
  'MM',
  'y',
  'yy',
];

function fail(id, message, key) {
  throw new Error(`${id}${key === undefined ? '' : ` [${JSON.stringify(key)}]`}: ${message}`);
}

function walk(node, visit) {
  visit(node);
  ts.forEachChild(node, (child) => walk(child, visit));
}

function parse(code, id, kind = ts.ScriptKind.TS) {
  const ast = ts.createSourceFile(id, code, ts.ScriptTarget.Latest, true, kind);
  if (ast.parseDiagnostics.length) {
    const diagnostic = ast.parseDiagnostics[0];
    const { line, character } = ast.getLineAndCharacterOfPosition(diagnostic.start ?? 0);
    fail(
      id,
      `Invalid syntax at ${line + 1}:${character + 1}: ${ts.flattenDiagnosticMessageText(diagnostic.messageText, ' ')}`,
    );
  }
  return ast;
}

function propertyKey(node, id) {
  if (node && (ts.isIdentifier(node) || ts.isStringLiteral(node) || ts.isNumericLiteral(node))) {
    return node.text;
  }
  fail(id, 'Expected a static property key; computed keys and composition are unsupported');
}

function properties(object, id) {
  if (!object || !ts.isObjectLiteralExpression(object)) {
    fail(id, 'Expected an object literal; spreads and composition are unsupported');
  }
  const result = new Map();
  for (const property of object.properties) {
    if (!ts.isPropertyAssignment(property)) {
      fail(
        id,
        'Expected property assignments; spreads, methods, getters, and shorthand are unsupported',
      );
    }
    const key = propertyKey(property.name, id);
    if (result.has(key)) fail(id, 'Duplicate normalized key', key);
    if (key === '__proto__') fail(id, 'Object-literal __proto__ semantics are unsupported', key);
    result.set(key, property.initializer);
  }
  return result;
}

function literalString(node, id, key) {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isParenthesizedExpression(node)) return literalString(node.expression, id, key);
  if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    return literalString(node.left, id, key) + literalString(node.right, id, key);
  }
  fail(id, 'Expected a string literal or static string concatenation', key);
}

/** Parse the authoring table without executing TypeScript or accepting dynamic values. */
export function parseEnglishStrings(code, id = 'strings.ts') {
  const ast = parse(code, id);
  const declarations = [];
  walk(ast, (node) => {
    if (
      (ts.isVariableDeclaration(node) ||
        ts.isBindingElement(node) ||
        ts.isParameter(node) ||
        ts.isImportClause(node) ||
        ts.isImportSpecifier(node) ||
        ts.isNamespaceImport(node) ||
        ts.isFunctionDeclaration(node) ||
        ts.isClassDeclaration(node)) &&
      node.name &&
      ts.isIdentifier(node.name) &&
      node.name.text === 'EDITOR_STRINGS'
    ) {
      declarations.push(node);
    }
  });
  if (declarations.length !== 1 || !ts.isVariableDeclaration(declarations[0])) {
    fail(id, `Expected exactly one EDITOR_STRINGS table declaration; found ${declarations.length}`);
  }
  const declaration = declarations[0];
  const statement = declaration.parent.parent;
  if (
    !ts.isVariableStatement(statement) ||
    statement.parent !== ast ||
    !(declaration.parent.flags & ts.NodeFlags.Const) ||
    !statement.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword)
  ) {
    fail(id, 'EDITOR_STRINGS must be a top-level exported const');
  }
  const entries = new Map(
    [...properties(declaration.initializer, id)].map(([key, value]) => [
      key,
      literalString(value, id, key),
    ]),
  );
  return { keys: [...entries.keys()].sort(), entries, ast, object: declaration.initializer };
}

/** Validate raw JSON before JSON.parse can collapse duplicate or escaped duplicate keys. */
export function parseEditorTranslation(code, keys, id = 'translation.json') {
  const ast = parse(code, id, ts.ScriptKind.JSON);
  if (
    ast.statements.length !== 1 ||
    !ts.isExpressionStatement(ast.statements[0]) ||
    !ts.isObjectLiteralExpression(ast.statements[0].expression)
  ) {
    fail(id, 'Editor translation must have an object root');
  }
  const known = new Set(keys);
  const seen = new Set();
  for (const property of ast.statements[0].expression.properties) {
    if (!ts.isPropertyAssignment(property) || !ts.isStringLiteral(property.name)) {
      fail(id, 'Expected JSON string keys and string values');
    }
    const key = property.name.text;
    if (seen.has(key)) fail(id, 'Duplicate normalized JSON key', key);
    seen.add(key);
    if (!known.has(key)) fail(id, 'Unknown editor translation key', key);
    if (!ts.isStringLiteral(property.initializer)) fail(id, 'Expected a string value', key);
  }
  let data;
  try {
    data = JSON.parse(code);
  } catch (error) {
    fail(id, `Invalid JSON: ${error.message}`);
  }
  return keys.map((key) => (Object.hasOwn(data, key) ? data[key] : null));
}

/**
 * Front-code the sorted key vector by dot segment: each key becomes the number of leading
 * segments it shares with the key before it (omitted when 0) followed by its remaining
 * segments. Fails closed unless the emitted decoder returns the vector exactly.
 */
export function frontCodeKeys(keys) {
  let previous = [];
  const coded = keys.map((key) => {
    const segments = key.split('.');
    let shared = 0;
    while (
      shared < previous.length &&
      shared < segments.length - 1 &&
      previous[shared] === segments[shared]
    ) {
      shared++;
    }
    previous = segments;
    return (shared || '') + segments.slice(shared).join('.');
  });
  const decoded = new Function(`${decodeKeys(coded)}return keys`)();
  if (JSON.stringify(decoded) !== JSON.stringify(keys)) {
    fail('strings.ts', 'Editor keys do not survive front-coding (a leading digit or 10+ segments)');
  }
  return coded;
}

function decodeKeys(coded) {
  return `const keys=${JSON.stringify(coded)};let prefix=[];for(let i=0;i<keys.length;i++){const shared=+keys[i][0]||0;prefix=prefix.slice(0,shared).concat((shared?keys[i].slice(1):keys[i]).split("."));keys[i]=prefix.join(".")}`;
}

/** Generate one ordinary-map decoder shared by English and every translated vector. */
export function editorDecoderSource(keys) {
  return `${decodeKeys(frontCodeKeys(keys))};export default values=>Object.fromEntries(keys.map((key,i)=>[key,values[i]]).filter(([,value])=>value!==null));`;
}

/** Editor translations built into the editor rather than shipped as files of their own. */
export const BUILT_IN_EDITOR_LANGUAGES = ['en-GB'];

/**
 * The FNV-1a hash `keyFingerprint` in `src/rendering/editor/translations/files.ts` computes.
 * Written twice because a build script cannot import TypeScript; a test holds them together.
 */
export function editorKeyFingerprint(keys) {
  const text = keys.join('\n');
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/** One language file: its version, the key fingerprint and its value vector, importing nothing. */
export function editorLanguageFileSource(version, keys, values) {
  return `export default{v:${JSON.stringify(version)},k:${JSON.stringify(editorKeyFingerprint(keys))},s:${JSON.stringify(values)}};\n`;
}

/**
 * A Rollup plugin that writes one language file per language beside its bundle, named
 * `<prefix><code>.js` with a lowercase code, from sources it watches by hand: the bundle imports
 * none of them, so a `--watch` rebuild must rewrite a language when its source or the English
 * keys change. Shared by the editor's language files and the card's.
 *
 * @param options - `name` of the plugin; `prefix` of each file name; `watched()` the paths to
 *   watch; `languages()` the codes to emit, as their source files spell them; `source(code)` the
 *   file's contents
 * @returns The plugin
 */
function emitLanguages({ name, prefix, watched, languages, source }) {
  return {
    name,
    buildStart() {
      for (const file of watched()) this.addWatchFile(file);
    },
    generateBundle() {
      for (const code of languages()) {
        this.emitFile({
          type: 'asset',
          fileName: `${prefix}${code.toLowerCase()}.js`,
          source: source(code),
        });
      }
    },
  };
}

/**
 * Emits every editor translation but the built-in ones as a file of its own beside the editor.
 * Each holds one value per English key, in the sorted order the editor's own decoder rebuilds its
 * keys in (`compactEditorStrings`), so a file is read by position and the fingerprint proves the
 * positions agree.
 *
 * @param options - `version` stamped into each file, `prefix` of each file name
 * @returns The plugin
 */
export function emitEditorLanguages({ version, prefix, root = process.cwd() }) {
  const absoluteRoot = path.resolve(root);
  const stringsPath = path.join(absoluteRoot, 'src/rendering/editor/strings.ts');
  const translationsPath = path.join(absoluteRoot, 'src/rendering/editor/translations');
  const languages = () =>
    readdirSync(translationsPath)
      .filter((file) => file.endsWith('.json'))
      .map((file) => file.slice(0, -5))
      .filter((code) => !BUILT_IN_EDITOR_LANGUAGES.includes(code))
      .sort();
  return emitLanguages({
    name: 'emit-editor-languages',
    prefix,
    languages,
    watched: () => [
      stringsPath,
      ...languages().map((code) => path.join(translationsPath, `${code}.json`)),
    ],
    source(code) {
      const { keys } = parseEnglishStrings(readFileSync(stringsPath, 'utf8'), stringsPath);
      const id = path.join(translationsPath, `${code}.json`);
      const values = parseEditorTranslation(readFileSync(id, 'utf8'), keys, id);
      return editorLanguageFileSource(version, keys, values);
    },
  });
}

/**
 * Card languages the card holds itself, as their files are spelled: English, and British English,
 * whose tables are the same (`src/translations/card-language-files.ts` › `BUILT_IN_CARD_LANGUAGES`).
 */
export const BUILT_IN_CARD_LANGUAGES = ['en', 'en-GB'];

/**
 * One language's table, by English's keys: each value the language gives a key, or `null` where it
 * gives none or the same value as English, which the reader fills in from its own English.
 *
 * @param english - The English table
 * @param translated - The language's table
 * @param id - The language's file, for a failure
 * @returns The values, in English's key order
 */
export function cardTableValues(english, translated, id) {
  for (const key of Object.keys(translated)) {
    if (!Object.hasOwn(english, key)) fail(id, 'Unknown key', key);
  }
  return Object.keys(english).map((key) =>
    !Object.hasOwn(translated, key) ||
    JSON.stringify(translated[key]) === JSON.stringify(english[key])
      ? null
      : translated[key],
  );
}

/** What a log call left out of the release may call, as written there: nothing here changes anything. */
const PURE_IN_LOGS = new Set([
  ...['Date.now', 'JSON.stringify', 'Object.fromEntries', 'Object.keys', 'String'],
  ...['Math.ceil', 'Math.floor', 'Math.round'],
  ...['getLocalDateKey', 'FormatUtils.getLocalDateKey', 'Paging.pageKey'],
  ...['this._host.layoutView'],
]);

/**
 * What else it may hold: names, literals, templates and what joins them. A bracket read, a spread, a
 * function, a getter of its own or anything new to this list is refused, since what it runs cannot be
 * told from here.
 */
const PLAIN_IN_LOGS = new Set(
  [
    ...['Identifier', 'ThisKeyword', 'PropertyAccessExpression', 'QuestionDotToken'],
    ...['StringLiteral', 'NumericLiteral', 'NoSubstitutionTemplateLiteral'],
    ...['TrueKeyword', 'FalseKeyword', 'NullKeyword'],
    ...['TemplateExpression', 'TemplateHead', 'TemplateSpan', 'TemplateMiddle', 'TemplateTail'],
    ...['ConditionalExpression', 'QuestionToken', 'ColonToken', 'ParenthesizedExpression'],
    ...['BinaryExpression', 'PrefixUnaryExpression', 'TypeOfExpression', 'NonNullExpression'],
    ...['ArrayLiteralExpression', 'ObjectLiteralExpression', 'PropertyAssignment'],
    ...['ShorthandPropertyAssignment', 'CallExpression', 'NewExpression'],
  ].map((kind) => ts.SyntaxKind[kind]),
);

/**
 * What a log call left out of the release may read under a name some getter in `src/` has, as it is
 * written there: plain values, and getters that change nothing.
 */
const READ_IN_LOGS = new Set([
  ...['colors.size', 'next.hidden.size', 'next.lists.size', 'drawn.day', 'row.day'],
  ...['this._authored', 'this.monthNarrow', 'this.monthSelection.day'],
]);

/** Where the logger itself is handed on: to `todos.js`, which is given its warnings and errors alone. */
const HANDS_LOGGER_ON = /[/\\]src[/\\]utils[/\\]todos-loader\.ts$/;

/**
 * The names of every getter in a folder's sources, which reading a property may run.
 *
 * @param directory - The folder
 * @returns The names
 */
export function getterNames(directory) {
  const names = new Set();
  for (const file of sourceFiles(directory)) {
    const code = readFileSync(file, 'utf8');
    if (!/\bget\b/.test(code)) continue;
    walk(parse(code, file), (node) => {
      if (ts.isGetAccessor(node)) names.add(node.name.text ?? node.name.getText());
      if (!ts.isCallExpression(node) || !/\bdefineProperty$/.test(node.expression.getText()))
        return;
      const [, name, described] = node.arguments;
      if (described?.properties?.some((each) => each.name?.getText() === 'get')) {
        names.add(name.text ?? name.getText());
      }
    });
  }
  return names;
}

/**
 * A source file without its `Logger.debug` and `Logger.info` calls, which a released card never
 * prints: together they were 3.5 KB of it at gzip -9. Its warnings stay, as a user can turn them on.
 *
 * A call goes with everything in it. So the build fails on one that holds anything but plain values
 * and the calls and getters listed above, which are known to change nothing. It fails as well on
 * a logger used under another name, whose calls would stay.
 *
 * @param code - TypeScript source
 * @param id - The file, for a failure
 * @param getters - From {@link getterNames}
 * @returns The code, or `null` where it holds no such call
 */
export function dropQuietLogs(code, id, getters = new Set()) {
  if (!/\bLogger\b|\/logger['"]/.test(code)) return null;
  const ast = parse(code, id);
  const textOf = (node) => node.getText(ast);
  const cuts = [];
  const judge = (call) => (part) => {
    const refuse = (what) =>
      fail(id, `A log call left out of the release ${what} (${textOf(part)}): ${textOf(call)}`);
    const operator = part.operatorToken?.kind ?? part.operator;
    if (
      (operator >= ts.SyntaxKind.FirstAssignment && operator <= ts.SyntaxKind.LastAssignment) ||
      operator === ts.SyntaxKind.PlusPlusToken ||
      operator === ts.SyntaxKind.MinusMinusToken
    ) {
      refuse('changes something');
    }
    const joins = ts.isBinaryExpression(part.parent) && part.parent.operatorToken === part;
    if (!joins && !PLAIN_IN_LOGS.has(part.kind)) refuse('holds more than plain values');
    if (ts.isCallExpression(part)) {
      if (!PURE_IN_LOGS.has(textOf(part.expression))) {
        refuse('calls what is not known to change nothing');
      }
    }
    if (ts.isNewExpression(part) && textOf(part.expression) !== 'Date') {
      refuse('makes what is not known to change nothing');
    }
    if (
      ts.isPropertyAccessExpression(part) &&
      getters.has(part.name.text) &&
      !READ_IN_LOGS.has(textOf(part)) &&
      !(ts.isCallExpression(part.parent) && part.parent.expression === part)
    ) {
      refuse('may run a getter');
    }
  };
  walk(ast, (node) => {
    if (ts.isImportDeclaration(node) && /\/logger$/.test(node.moduleSpecifier.text)) {
      const clause = node.importClause;
      const named = clause && textOf(clause);
      if (named !== '* as Logger' && !clause?.isTypeOnly) {
        fail(
          id,
          `Import the logger as "* as Logger", not "${named}": a release drops its calls by name`,
        );
      }
      return;
    }
    if (!ts.isIdentifier(node) || node.text !== 'Logger') return;
    const access = node.parent;
    if (ts.isNamespaceImport(access) || ts.isTypeQueryNode(access) || HANDS_LOGGER_ON.test(id))
      return;
    // A parameter keeps the name, and a type's member of that name is no logger.
    if ((ts.isParameter(access) || ts.isPropertySignature(access)) && access.name === node) return;
    if (ts.isPropertyAccessExpression(access) && access.name === node) return;
    const called =
      ts.isPropertyAccessExpression(access) &&
      ts.isCallExpression(access.parent) &&
      access.parent.expression === access;
    const quiet =
      ts.isPropertyAccessExpression(access) && ['debug', 'info'].includes(access.name.text);
    if (!ts.isPropertyAccessExpression(access) || (quiet && !called)) {
      fail(
        id,
        `The logger goes by another name (${textOf(access)}), so a release could not drop its calls`,
      );
    }
    if (!quiet) return;
    const call = access.parent;
    for (const argument of call.arguments) walk(argument, judge(call));
    cuts.push([
      call.getStart(ast),
      call.end,
      ts.isExpressionStatement(call.parent) ? '' : 'void 0',
    ]);
  });
  if (cuts.length === 0) return null;
  let out = code;
  for (const [start, end, instead] of cuts.sort((a, b) => b[0] - a[0])) {
    out = out.slice(0, start) + instead + out.slice(end);
  }
  return out;
}

/**
 * Card languages Day.js knows by another name than their tag.
 *
 * Day.js names the Serbian scripts the opposite way round from BCP 47: its `sr` is Latin and its
 * Cyrillic is `sr-cyrl`, where `Intl` and Home Assistant read a bare `sr` as Cyrillic and write
 * Latin as `sr-Latn`. Without this, Cyrillic users would read Latin relative times, with every other
 * string on the card still in Cyrillic.
 */
export const DAYJS_LOCALE_NAMES = { sr: 'sr-cyrl', 'sr-latn': 'sr' };

/**
 * The Day.js locale module of a card language.
 *
 * @param code - Card language code, in any casing
 * @returns Its path; throws where Day.js ships none
 */
export function dayjsLocalePath(code) {
  const lower = code.toLowerCase();
  const name = DAYJS_LOCALE_NAMES[lower] ?? lower;
  try {
    return createRequire(import.meta.url).resolve(`dayjs/locale/${name}`);
  } catch {
    return fail(
      `dayjs/locale/${name}`,
      `Day.js ships no such locale, for the card language ${code}`,
    );
  }
}

/**
 * How Day.js words a relative time in a language, as an expression: its locale module, trimmed
 * (`trimDayjsLocaleFields`), run on a stand-in for Day.js. An expression rather than data, since the
 * plural rules of several languages are functions.
 *
 * @param code - Card language code
 * @returns The expression's source, whose value holds `name` and `relativeTime`
 */
export function relativeGrammarSource(code) {
  const id = dayjsLocalePath(code);
  const ast = parse(trimDayjsLocaleFields(readFileSync(id, 'utf8'), id), id, ts.ScriptKind.JS);
  // The module is `!function(…){…}(this, (function(dayjs){…}))`; its last argument is the locale.
  let factory;
  walk(ast, (node) => {
    if (factory || !ts.isCallExpression(node)) return;
    const last = node.arguments.length === 2 ? unwrap(node.arguments[1]) : undefined;
    if (last && ts.isFunctionExpression(last) && last.parameters.length === 1) factory = last;
  });
  if (!factory) fail(id, 'Unrecognized Day.js locale module; its factory was not found');
  const source = `(${factory.getText(ast)})({locale(){}})`;
  const locale = new Function(`return ${source}`)();
  if (typeof locale?.name !== 'string' || typeof locale.relativeTime?.future !== 'string') {
    fail(id, 'The emitted relative-time grammar does not evaluate to one');
  }
  return source;
}

/**
 * One card language file: its version, then the card's table (`k`, `s`) and the to-do table
 * (`t`, `d`), each a key fingerprint and a value vector, and how Day.js words a relative time in the
 * language (`r`). Imports nothing.
 *
 * @param version - Stamped into the file
 * @param card - The card's English keys and the language's values
 * @param todos - The to-do English keys and the language's values
 * @param relative - From {@link relativeGrammarSource}
 * @returns The file's source
 */
export function cardLanguageFileSource(version, card, todos, relative) {
  return (
    `export default{v:${JSON.stringify(version)},` +
    `k:${JSON.stringify(editorKeyFingerprint(card.keys))},s:${JSON.stringify(card.values)},` +
    `t:${JSON.stringify(editorKeyFingerprint(todos.keys))},d:${JSON.stringify(todos.values)},` +
    `r:${relative}};\n`
  );
}

/**
 * Emits every card language but the built-in ones as a file of its own beside the card, holding
 * the card's strings, the to-do strings (backlog item 686) and its relative times. Read from the JSON on
 * disk, so a new language needs no registration for the build: `src/translations/languages/` and
 * `src/translations/todos/` hold the same set of files, which `check:i18n` keeps.
 *
 * @param options - `version` stamped into each file, `prefix` of each file name
 * @returns The plugin
 */
export function emitCardLanguages({ version, prefix, root = process.cwd() }) {
  const absoluteRoot = path.resolve(root);
  const cardPath = path.join(absoluteRoot, 'src/translations/languages');
  const todosPath = path.join(absoluteRoot, 'src/translations/todos');
  const read = (dir, code) => {
    const id = path.join(dir, `${code}.json`);
    try {
      return JSON.parse(readFileSync(id, 'utf8'));
    } catch (error) {
      fail(id, `Unreadable language file: ${error.message}`);
    }
  };
  const languages = () =>
    readdirSync(cardPath)
      .filter((file) => file.endsWith('.json'))
      .map((file) => file.slice(0, -5))
      .filter((code) => !BUILT_IN_CARD_LANGUAGES.includes(code))
      .sort();
  return emitLanguages({
    name: 'emit-card-languages',
    prefix,
    languages,
    watched: () =>
      ['en', ...languages()].flatMap((code) => [
        path.join(cardPath, `${code}.json`),
        path.join(todosPath, `${code}.json`),
        ...(code === 'en' ? [] : [dayjsLocalePath(code)]),
      ]),
    source(code) {
      const card = read(cardPath, 'en');
      const todos = read(todosPath, 'en');
      return cardLanguageFileSource(
        version,
        {
          keys: Object.keys(card),
          values: cardTableValues(card, read(cardPath, code), `languages/${code}.json`),
        },
        {
          keys: Object.keys(todos),
          values: cardTableValues(todos, read(todosPath, code), `todos/${code}.json`),
        },
        relativeGrammarSource(code),
      );
    },
  });
}

/**
 * British English as the editor build emits it: the en-GB derivation run over the English strings
 * the editor already holds, rather than a vector with a slot for every key. Only the substitutions
 * that change one of today's strings are written, longest first as `britishise` applies them, and
 * the build fails unless that reproduces `deriveEnGb` over the whole list. `en-GB.json` stays the
 * authoring record, which `check:i18n` holds to the same derivation.
 *
 * @param entries - The English strings, by key
 * @param stringsPath - `strings.ts`, which the emitted module imports `EDITOR_STRINGS` from
 * @param id - The JSON file, for a failure
 * @returns The module's source
 */
export function britishDerivationSource(entries, stringsPath, id) {
  const values = [...entries.values()].map((value) => value.replace(/\{\w+\}/g, ''));
  const rules = [...SUBSTITUTIONS]
    .sort((a, b) => b[0].length - a[0].length)
    .filter(([us]) => values.some((value) => new RegExp(`\\b${us}\\b`, 'i').test(value)));
  const derive =
    `s=>{const r=${JSON.stringify(rules)},o={};for(const k of Object.keys(s)){let v=s[k];` +
    'for(const[u,b]of r)v=v.replace(RegExp("\\\\{\\\\w+\\\\}|\\\\b"+u+"\\\\b","gi"),m=>m[0]==="{"?m:m[0]===m[0].toUpperCase()?b[0].toUpperCase()+b.slice(1):b);' +
    'if(v!==s[k])o[k]=v}return o}';
  const strings = Object.fromEntries(entries);
  const emitted = new Function(`return ${derive}`)()(strings);
  if (JSON.stringify(emitted) !== JSON.stringify(deriveEnGb(strings))) {
    fail(id, 'The emitted British derivation differs from deriveEnGb');
  }
  return `import{EDITOR_STRINGS as s}from${JSON.stringify(stringsPath)};export default(${derive})(s);`;
}

/** Compact emitted payloads only; the on-disk English and JSON remain authoring sources. */
export function compactEditorStrings(root = process.cwd()) {
  const absoluteRoot = path.resolve(root);
  const stringsPath = path.join(absoluteRoot, 'src/rendering/editor/strings.ts');
  const translationsPath = path.join(absoluteRoot, 'src/rendering/editor/translations');
  let english;
  const isJson = (id) => path.dirname(id) === translationsPath && id.endsWith('.json');
  const generated = (id) => id === stringsPath || id === DECODER_ID || isJson(id);
  return {
    name: 'compact-editor-strings',
    buildStart() {
      // A fresh build snapshot, not configuration-time state: watch can change the key vector.
      english = parseEnglishStrings(readFileSync(stringsPath, 'utf8'), stringsPath);
      // English is watched by load and transform, wherever a module is generated from it.
    },
    shouldTransformCachedModule({ id }) {
      // Unchanged JSON source still needs a new vector when English keys change.
      return generated(id) ? true : null;
    },
    resolveId(id) {
      return id === DECODER_ID ? id : null;
    },
    load(id) {
      if (id !== DECODER_ID) return null;
      this.addWatchFile(stringsPath);
      return editorDecoderSource(english.keys);
    },
    transform(code, id) {
      if (!generated(id) || id === DECODER_ID) return null;
      this.addWatchFile(stringsPath);
      let binding = '__compactEditorDecode';
      while (code.includes(binding)) binding += '_';
      const prefix = `import ${binding} from ${JSON.stringify(DECODER_ID)};\n`;
      if (id === stringsPath) {
        const current = parseEnglishStrings(code, id);
        if (JSON.stringify(current.keys) !== JSON.stringify(english.keys)) {
          fail(id, 'English keys changed during this build; rebuild to take a consistent snapshot');
        }
        const values = current.keys.map((key) => current.entries.get(key));
        return {
          code:
            prefix +
            code.slice(0, current.object.getStart(current.ast)) +
            `${binding}(${JSON.stringify(values)})` +
            code.slice(current.object.end),
          map: null,
        };
      }
      if (BUILT_IN_EDITOR_LANGUAGES.includes(path.basename(id, '.json'))) {
        parseEditorTranslation(code, english.keys, id);
        return { code: britishDerivationSource(english.entries, stringsPath, id), map: null };
      }
      return {
        code: `${prefix}export default ${binding}(${JSON.stringify(parseEditorTranslation(code, english.keys, id))});`,
        map: null,
      };
    },
  };
}

function symbolsFor(ast) {
  const options = { noLib: true, noResolve: true, allowJs: true };
  const host = ts.createCompilerHost(options);
  host.getSourceFile = (id) => (id === ast.fileName ? ast : undefined);
  const program = ts.createProgram([ast.fileName], options, host);
  const checker = program.getTypeChecker();
  return (node) => {
    if (ts.isShorthandPropertyAssignment(node.parent)) {
      return checker.getShorthandAssignmentValueSymbol(node.parent);
    }
    if (ts.isExportSpecifier(node.parent)) {
      return checker.getExportSpecifierLocalTargetSymbol(node.parent);
    }
    return checker.getSymbolAtLocation(node);
  };
}

function unwrap(node) {
  while (ts.isParenthesizedExpression(node)) node = node.expression;
  return node;
}

function reference(node) {
  const parent = node.parent;
  return !(
    (ts.isPropertyAccessExpression(parent) && parent.name === node) ||
    (ts.isPropertyAssignment(parent) && parent.name === node && !ts.isComputedPropertyName(node)) ||
    ((ts.isVariableDeclaration(parent) ||
      ts.isParameter(parent) ||
      ts.isFunctionDeclaration(parent) ||
      ts.isImportClause(parent)) &&
      parent.name === node)
  );
}

/** Fail closed on any source use outside the current, relative-time-only Day.js surface. */
export function validateDayjsUsage(code, id = 'source.ts') {
  const ast = parse(code, id);
  const symbol = symbolsFor(ast);
  const factories = new Set();
  const plugins = new Set();
  const instances = new Set();
  const calls = [];
  const dependencies = [];
  walk(ast, (node) => {
    if (ts.isStringLiteralLike(node) && /^dayjs(?:\/|$)/.test(node.text)) {
      const declaration = node.parent;
      if (!ts.isImportDeclaration(declaration) || declaration.moduleSpecifier !== node) {
        fail(
          id,
          'Day.js must use a direct static import; aliases, re-exports, and dynamic loads are unsupported',
        );
      }
      const clause = declaration.importClause;
      if (/^dayjs\/locale\/[a-z]+(?:-[a-z]+)?(?:\.js)?$/.test(node.text) && !clause) {
        dependencies.push(node.text.replace(/\.js$/, ''));
      } else if (
        (node.text === 'dayjs' || node.text === 'dayjs/plugin/relativeTime') &&
        clause?.name &&
        !clause.namedBindings &&
        !clause.isTypeOnly
      ) {
        (node.text === 'dayjs' ? factories : plugins).add(symbol(clause.name));
        dependencies.push(node.text);
      } else {
        fail(
          id,
          `Unsupported Day.js import ${JSON.stringify(node.text)}; revisit locale compaction`,
        );
      }
    }
    if (ts.isPropertyAccessExpression(node) && node.name.text === 'dayjs') {
      fail(id, 'Global or indirect Day.js access is unsupported');
    }
    if (ts.isCallExpression(node)) {
      calls.push(node);
      if (
        node.expression.kind === ts.SyntaxKind.ImportKeyword &&
        !ts.isStringLiteralLike(node.arguments[0]) &&
        !(
          path.basename(id) === 'calendar-card-pro.ts' &&
          node.arguments.length === 1 &&
          ts.isCallExpression(node.arguments[0]) &&
          node.arguments[0].expression.getText(ast) === 'editorModuleUrl' &&
          node.arguments[0].arguments.length === 1 &&
          node.arguments[0].arguments[0].getText(ast) === 'import.meta.url'
        ) &&
        // A language file, the card's or the editor's, by the URL its loader builds for one and
        // hands `importLanguageFile` as `href`; it is a bare table, which imports nothing.
        !(
          id.replace(/\\/g, '/').endsWith('/src/translations/language-file.ts') &&
          node.arguments.length === 1 &&
          ts.isIdentifier(node.arguments[0]) &&
          node.arguments[0].text === 'href'
        ) &&
        // `todos.js`, by the URL `todosModuleUrl` builds beside the card, which its loader is
        // handed as `href`; it is our own bundle, which imports no Day.js.
        !(
          id.replace(/\\/g, '/').endsWith('/src/utils/todos-loader.ts') &&
          node.arguments.length === 1 &&
          ts.isIdentifier(node.arguments[0]) &&
          node.arguments[0].text === 'href'
        ) &&
        // `dialogs.js` and `year.js`, the same way: they are handed what they use of the card, Day.js
        // included.
        !(
          id.replace(/\\/g, '/').endsWith('/src/utils/kit-file.ts') &&
          node.arguments.length === 1 &&
          ts.isIdentifier(node.arguments[0]) &&
          node.arguments[0].text === 'href'
        ) &&
        // `zone.js`, by the URL `zoneModuleUrl` builds beside the card, handed to its loader as
        // `href` the same way; the time-zone engine imports nothing at all.
        !(
          id.replace(/\\/g, '/').endsWith('/src/utils/zone-loader.ts') &&
          node.arguments.length === 1 &&
          ts.isIdentifier(node.arguments[0]) &&
          node.arguments[0].text === 'href'
        )
      ) {
        fail(id, 'Unrecognized dynamic import could bypass the Day.js source guard');
      }
      if (ts.isIdentifier(node.expression) && node.expression.text === 'require') {
        fail(id, 'CommonJS loads can bypass the Day.js source guard; use static imports');
      }
    }
  });

  function instance(node) {
    node = unwrap(node);
    if (ts.isIdentifier(node)) return instances.has(symbol(node));
    if (!ts.isCallExpression(node)) return false;
    const callee = unwrap(node.expression);
    if (ts.isIdentifier(callee) && factories.has(symbol(callee))) return true;
    return (
      ts.isPropertyAccessExpression(callee) &&
      callee.name.text === 'locale' &&
      instance(callee.expression)
    );
  }

  // Bind by symbol, not spelling: a shadowed identifier cannot hide an escaping instance.
  let added;
  do {
    added = false;
    walk(ast, (node) => {
      if (ts.isVariableDeclaration(node) && node.initializer && instance(node.initializer)) {
        if (!ts.isIdentifier(node.name) || !(node.parent.flags & ts.NodeFlags.Const)) {
          fail(
            id,
            'Day.js instances require a local const identifier, not destructuring or mutation',
          );
        }
        const owner = node.parent.parent;
        if (
          !ts.isVariableStatement(owner) ||
          owner.parent === ast ||
          owner.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword)
        ) {
          fail(id, 'Day.js instances must not escape their function');
        }
        const value = symbol(node.name);
        if (!instances.has(value)) {
          instances.add(value);
          added = true;
        }
      }
    });
  } while (added);

  for (const call of calls) {
    const callee = unwrap(call.expression);
    if (ts.isIdentifier(callee) && factories.has(symbol(callee))) {
      if (
        call.questionDotToken ||
        call.arguments.length !== 1 ||
        ts.isSpreadElement(call.arguments[0])
      ) {
        fail(id, 'Only dayjs(date) is supported');
      }
    }
    if (ts.isPropertyAccessExpression(callee)) {
      if (ts.isIdentifier(callee.expression) && factories.has(symbol(callee.expression))) {
        if (
          callee.name.text !== 'extend' ||
          call.arguments.length !== 1 ||
          !ts.isIdentifier(call.arguments[0]) ||
          !plugins.has(symbol(call.arguments[0]))
        ) {
          fail(id, `Unsupported Day.js core API ${callee.name.text}; revisit locale compaction`);
        }
      } else if (instance(callee.expression)) {
        const method = callee.name.text;
        if (
          call.questionDotToken ||
          callee.questionDotToken ||
          !['locale', 'from', 'fromNow'].includes(method) ||
          call.arguments.some(ts.isSpreadElement) ||
          (method === 'fromNow' ? call.arguments.length !== 0 : call.arguments.length !== 1) ||
          (method === 'from' && !instance(call.arguments[0])) ||
          (method === 'locale' &&
            !ts.isIdentifier(call.arguments[0]) &&
            !ts.isStringLiteralLike(call.arguments[0]))
        ) {
          fail(id, `Unsupported Day.js instance API ${method}; revisit locale compaction`);
        }
      }
    }
    if (instance(call)) {
      let outer = call;
      while (ts.isParenthesizedExpression(outer.parent)) outer = outer.parent;
      const parent = outer.parent;
      if (!(
        (ts.isVariableDeclaration(parent) && parent.initializer === outer) ||
        (ts.isPropertyAccessExpression(parent) && parent.expression === outer) ||
        (ts.isCallExpression(parent) &&
          ts.isPropertyAccessExpression(parent.expression) &&
          parent.expression.name.text === 'from' &&
          instance(parent.expression.expression) &&
          parent.arguments[0] === outer)
      )) {
        fail(id, 'Day.js instance escapes the guarded relative-time call surface');
      }
    }
  }
  walk(ast, (node) => {
    if (
      (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) &&
      instance(node.expression) &&
      (!ts.isPropertyAccessExpression(node) ||
        !['locale', 'from', 'fromNow'].includes(node.name.text) ||
        !ts.isCallExpression(node.parent) ||
        node.parent.expression !== node)
    ) {
      fail(id, 'Day.js instance member must be a direct relative-time method call');
    }
    if (!ts.isIdentifier(node) || !reference(node)) return;
    const value = symbol(node);
    const parent = node.parent;
    if (factories.has(value)) {
      if (!(
        (ts.isCallExpression(parent) && parent.expression === node) ||
        (ts.isPropertyAccessExpression(parent) &&
          parent.expression === node &&
          parent.name.text === 'extend' &&
          ts.isCallExpression(parent.parent) &&
          parent.parent.expression === parent)
      )) {
        fail(id, 'Day.js factory alias, computed member, or escape is unsupported');
      }
    } else if (plugins.has(value)) {
      if (
        !ts.isCallExpression(parent) ||
        !ts.isPropertyAccessExpression(parent.expression) ||
        parent.expression.name.text !== 'extend' ||
        !factories.has(symbol(parent.expression.expression)) ||
        parent.arguments[0] !== node
      ) {
        fail(id, 'relativeTime plugin must only be passed directly to dayjs.extend');
      }
    } else if (instances.has(value)) {
      if (
        !ts.isPropertyAccessExpression(parent) ||
        parent.expression !== node ||
        !ts.isCallExpression(parent.parent) ||
        parent.parent.expression !== parent
      ) {
        fail(id, 'Day.js instance alias, computed member, or escape is unsupported');
      }
    }
  });
  return dependencies;
}

function pureInitializer(node, symbol, seen = new Set()) {
  node = unwrap(node);
  if (
    ts.isStringLiteralLike(node) ||
    ts.isNumericLiteral(node) ||
    ts.isRegularExpressionLiteral(node) ||
    ts.isFunctionExpression(node) ||
    ts.isArrowFunction(node) ||
    [ts.SyntaxKind.TrueKeyword, ts.SyntaxKind.FalseKeyword, ts.SyntaxKind.NullKeyword].includes(
      node.kind,
    )
  ) {
    return true;
  }
  if (ts.isIdentifier(node)) {
    const declaration = symbol(node)?.valueDeclaration;
    if (!declaration || seen.has(declaration)) return false;
    if (ts.isFunctionDeclaration(declaration)) return true;
    if (!ts.isVariableDeclaration(declaration) || !declaration.initializer) return false;
    return pureInitializer(declaration.initializer, symbol, new Set([...seen, declaration]));
  }
  if (ts.isArrayLiteralExpression(node)) {
    return node.elements.every(
      (value) => !ts.isSpreadElement(value) && pureInitializer(value, symbol, seen),
    );
  }
  if (ts.isObjectLiteralExpression(node)) {
    return node.properties.every(
      (property) =>
        ts.isPropertyAssignment(property) &&
        !ts.isComputedPropertyName(property.name) &&
        propertyKey(property.name, 'locale initializer') !== '__proto__' &&
        pureInitializer(property.initializer, symbol, seen),
    );
  }
  if (
    ts.isPrefixUnaryExpression(node) &&
    [ts.SyntaxKind.MinusToken, ts.SyntaxKind.PlusToken, ts.SyntaxKind.ExclamationToken].includes(
      node.operator,
    )
  ) {
    return pureInitializer(node.operand, symbol, seen);
  }
  // The shipped corpus uses literal.split("_"); arbitrary calls can have observable effects.
  return (
    ts.isCallExpression(node) &&
    ts.isPropertyAccessExpression(node.expression) &&
    ts.isStringLiteralLike(node.expression.expression) &&
    node.expression.name.text === 'split' &&
    node.arguments.length === 1 &&
    ts.isStringLiteralLike(node.arguments[0])
  );
}

function relativeValue(node, symbol, seen = new Set()) {
  node = unwrap(node);
  if (ts.isStringLiteralLike(node) || ts.isFunctionExpression(node) || ts.isArrowFunction(node))
    return true;
  // Serbian keeps its formatter on a helper object (translator.relativeTimeFormatter). Follow
  // that only into a local object literal of plain, static properties with one match.
  if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression)) {
    const declaration = symbol(node.expression)?.valueDeclaration;
    if (
      !declaration ||
      seen.has(declaration) ||
      !ts.isVariableDeclaration(declaration) ||
      !declaration.initializer
    ) {
      return false;
    }
    const holder = unwrap(declaration.initializer);
    if (
      !ts.isObjectLiteralExpression(holder) ||
      !holder.properties.every(
        (property) =>
          ts.isPropertyAssignment(property) &&
          (ts.isIdentifier(property.name) || ts.isStringLiteral(property.name)),
      )
    ) {
      return false;
    }
    const matches = holder.properties.filter((property) => property.name.text === node.name.text);
    return (
      matches.length === 1 &&
      relativeValue(matches[0].initializer, symbol, new Set([...seen, declaration]))
    );
  }
  if (!ts.isIdentifier(node)) return false;
  const declaration = symbol(node)?.valueDeclaration;
  if (!declaration || seen.has(declaration)) return false;
  return (
    ts.isFunctionDeclaration(declaration) ||
    (ts.isVariableDeclaration(declaration) &&
      declaration.initializer &&
      relativeValue(declaration.initializer, symbol, new Set([...seen, declaration])))
  );
}

/** Remove unused locale metadata, retaining complete relative-time grammar and its helpers. */
export function trimDayjsLocaleFields(code, id) {
  const ast = parse(code, id, ts.ScriptKind.JS);
  const symbol = symbolsFor(ast);
  const candidates = [];
  walk(ast, (node) => {
    if (
      ts.isObjectLiteralExpression(node) &&
      node.properties.some((property) => property.name && propertyKey(property.name, id) === 'name')
    ) {
      candidates.push(node);
    }
  });
  if (candidates.length !== 1)
    fail(id, `Expected exactly one locale object; found ${candidates.length}`);
  const object = candidates[0];
  const fields = properties(object, id);
  const name = fields.get('name');
  const locale = path.basename(id, '.js');
  if (!name || !ts.isStringLiteral(name) || name.text !== locale) {
    fail(id, `Locale name must match filename ${JSON.stringify(locale)}`, 'name');
  }
  const relative = fields.get('relativeTime');
  if (!relative) {
    if (locale === 'en' && ts.isReturnStatement(object.parent)) return code;
    fail(id, 'Missing relativeTime object; dependency format changed', 'relativeTime');
  }
  const grammar = properties(relative, id);
  for (const key of RELATIVE_KEYS) {
    if (!grammar.has(key) || !relativeValue(grammar.get(key), symbol)) {
      fail(id, 'Missing or unsupported relative-time string/function', `relativeTime.${key}`);
    }
  }
  for (const [key, value] of grammar) {
    if (!relativeValue(value, symbol))
      fail(id, 'Unsupported relative-time value', `relativeTime.${key}`);
  }
  const declaration = object.parent;
  if (
    !ts.isVariableDeclaration(declaration) ||
    declaration.initializer !== object ||
    !ts.isIdentifier(declaration.name)
  ) {
    fail(
      id,
      'Locale object must directly initialize one local variable; composition is unsupported',
    );
  }
  const localeSymbol = symbol(declaration.name);
  let registrations = 0;
  walk(ast, (node) => {
    if (
      !ts.isIdentifier(node) ||
      symbol(node) !== localeSymbol ||
      node === declaration.name ||
      !reference(node)
    )
      return;
    const parent = node.parent;
    if (
      ts.isCallExpression(parent) &&
      ts.isPropertyAccessExpression(parent.expression) &&
      parent.expression.name.text === 'locale' &&
      parent.arguments.length === 3 &&
      parent.arguments[0] === node &&
      parent.arguments[1].kind === ts.SyntaxKind.NullKeyword &&
      parent.arguments[2].getText(ast) === '!0'
    ) {
      registrations++;
      return;
    }
    let returned = node;
    while (
      ts.isBinaryExpression(returned.parent) &&
      returned.parent.operatorToken.kind === ts.SyntaxKind.CommaToken &&
      returned.parent.right === returned
    ) {
      returned = returned.parent;
    }
    if (ts.isReturnStatement(returned.parent) && returned.parent.expression === returned) return;
    fail(id, 'Locale binding has an unsupported use; removed metadata may still be reachable');
  });
  if (registrations !== 1) fail(id, `Expected one locale registration; found ${registrations}`);
  for (const [key, value] of fields) {
    if (key !== 'name' && key !== 'relativeTime' && !pureInitializer(value, symbol)) {
      fail(id, 'Removed initializer may have side effects; refusing to trim', key);
    }
  }
  const kept = object.properties.filter((property) =>
    ['name', 'relativeTime'].includes(propertyKey(property.name, id)),
  );
  return (
    code.slice(0, object.getStart(ast)) +
    `{${kept.map((property) => property.getText(ast)).join(',')}}` +
    code.slice(object.end)
  );
}

function sourceFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    return entry.isDirectory()
      ? sourceFiles(file)
      : /\.[cm]?[jt]sx?$/.test(entry.name)
        ? [file]
        : [];
  });
}

/**
 * Holds every source file to the relative-time calls the trimmed locales support
 * (`validateDayjsUsage`), and keeps every Day.js locale out of the bundles: a language's comes in its
 * own file (`relativeGrammarSource`).
 */
export function guardDayjsUsage(root = process.cwd()) {
  const sourcePath = path.join(path.resolve(root), 'src');
  const refuse = (id, what) =>
    fail(
      id,
      `${what} a Day.js locale; a card language's comes in its own file (emitCardLanguages)`,
    );
  return {
    name: 'guard-dayjs-usage',
    buildStart() {
      this.addWatchFile(sourcePath);
      for (const file of sourceFiles(sourcePath)) {
        this.addWatchFile(file);
        for (const dependency of validateDayjsUsage(readFileSync(file, 'utf8'), file)) {
          if (dependency.startsWith('dayjs/locale/')) refuse(file, 'Imports');
        }
      }
    },
    transform(code, id) {
      if (/[/\\]node_modules[/\\]dayjs[/\\](?:esm[/\\])?locale[/\\][^/\\]+\.js$/.test(id))
        refuse(id, 'Bundles');
      return null;
    },
  };
}

// HTML and CSS whitespace only: a no-break space is text, and collapsing one would change it.
const ASCII_SPACE = /[ \t\n\f\r]/;

/** A backslash escape, or an element whose text a `<` cannot end (`collapseTemplateWhitespace`). */
const UNSURE_FOR_TAGS =
  /\\|<(?:iframe|noembed|noframes|noscript|plaintext|script|style|textarea|title|xmp)\b/i;

/**
 * The static text of a template literal, as `[start, end)` ranges of `code` between its
 * backticks and interpolations.
 */
function templateChunks(template, ast) {
  return ts.isNoSubstitutionTemplateLiteral(template)
    ? [[template.getStart(ast) + 1, template.end - 1]]
    : [
        [template.head.getStart(ast) + 1, template.head.end - 2],
        ...template.templateSpans.map((span) => [
          span.literal.getStart(ast) + 1,
          span.literal.end - (ts.isTemplateTail(span.literal) ? 1 : 2),
        ]),
      ];
}

/**
 * Collapse each run of whitespace that spans a line break in an `html` template's static text
 * to one character. Outside `white-space: pre`, which no editor template uses, a browser
 * renders such a run exactly as it renders one space, so this changes the source's
 * indentation and not what is drawn. Quoted attribute values are left alone, and every
 * nested template is a template of its own.
 *
 * `css` templates are collapsed too (see `cssEdits`), and `{ html: false }` collapses those
 * alone. `{ html: 'tags' }` collapses an `html` template's runs only inside a tag, between its
 * attributes and outside quotes, where no run reaches the DOM: the card's text keeps its
 * whitespace, which its snapshots depend on, and its tags lose their indentation.
 *
 * A stylesheet's interpolation is read from the file it is imported from, and from the file that one
 * imports in turn, so what this returns depends on those files too. `read` is told each of them,
 * whatever it held: a watching build watches them, or it would keep a collapse that no longer holds.
 */
export function collapseTemplateWhitespace(code, id, { html = true, read = () => {} } = {}) {
  if (!(html && code.includes('html`')) && !code.includes('css`')) return null;
  const tagsOnly = html === 'tags';
  const ast = parse(code, id);
  const edits = [];
  walk(ast, (node) => {
    if (
      !ts.isTaggedTemplateExpression(node) ||
      !ts.isIdentifier(node.tag) ||
      (node.tag.text !== 'html' && node.tag.text !== 'css')
    ) {
      return;
    }
    if (node.tag.text === 'css') {
      const spans = ts.isNoSubstitutionTemplateLiteral(node.template)
        ? []
        : node.template.templateSpans;
      cssEdits(
        code,
        templateChunks(node.template, ast),
        edits,
        spans.map((span) => interpolatedCss(span.expression, ast, read)),
      );
      return;
    }
    if (!html) return;
    const chunks = templateChunks(node.template, ast);
    // The scan reads the source, and Lit the cooked strings: an escape can open a quote the scan
    // does not see (`\u0022`), and inside a raw-text element a `<` opens no tag. Tags-only mode
    // leaves such a template as written rather than guess.
    if (tagsOnly && chunks.some(([start, end]) => UNSURE_FOR_TAGS.test(code.slice(start, end)))) {
      return;
    }
    let state = 'text';
    for (const [start, end] of chunks) {
      for (let i = start; i < end; i++) {
        const ch = code[i];
        if (state === 'comment') {
          if (code.startsWith('-->', i)) {
            state = 'text';
            i += 2;
          }
          continue;
        }
        if (state === '"' || state === "'") {
          if (ch === state) state = 'tag';
          continue;
        }
        if (ASCII_SPACE.test(ch)) {
          let j = i;
          while (j < end && ASCII_SPACE.test(code[j])) j++;
          if (code.slice(i, j).includes('\n') && (!tagsOnly || state === 'tag')) {
            edits.push([i, j]);
          }
          i = j - 1;
          continue;
        }
        if (state === 'text') {
          if (code.startsWith('<!--', i)) state = 'comment';
          else if (ch === '<' && /[a-zA-Z/]/.test(code[i + 1] ?? '')) state = 'tag';
        } else if (ch === '"' || ch === "'") {
          state = ch;
        } else if (ch === '>') {
          state = 'text';
        }
      }
    }
  });
  if (edits.length === 0) return null;
  let out = code;
  for (const [start, end, text = ' '] of edits.sort((a, b) => b[0] - a[0])) {
    out = out.slice(0, start) + text + out.slice(end);
  }
  return out;
}

/** Whether a node is an `html` or `css` template, as the collapse finds them. */
function isTagged(node, tag) {
  return ts.isTaggedTemplateExpression(node) && ts.isIdentifier(node.tag) && node.tag.text === tag;
}

/**
 * The values under which a browser keeps a template's line breaks or its runs of spaces, as
 * `white-space` (and its longhand `white-space-collapse`) writes them. Under any of them, the
 * collapse's one space draws differently from the run it replaced.
 */
const KEEPS_WHITESPACE =
  /(?:^|\s)(?:pre|pre-wrap|pre-line|break-spaces|preserve|preserve-breaks|preserve-spaces)(?=\s|$)/;

/** Elements a browser draws under `white-space: pre` or `pre-wrap` by its own stylesheet. */
const PRE_ELEMENTS = ['listing', 'plaintext', 'pre', 'textarea', 'xmp'];

/** Elements with no content and no end tag. */
const VOID_ELEMENTS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'source',
  'track',
  'wbr',
]);

/**
 * Splits a selector list or a selector at its top-level occurrences of `at`, so `:is(a, b)` and
 * `[title="a b"]` stay whole.
 */
function splitTopLevel(text, at) {
  const parts = [];
  let depth = 0;
  let quote = null;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      if (ch === '\\') i++;
      else if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth--;
    else if (depth === 0 && at.test(ch)) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts.map((part) => part.trim()).filter(Boolean);
}

/**
 * Every `white-space` declaration in a stylesheet's text, with the style rule holding it.
 * Comments go first; quotes and parentheses are tracked, so a brace or a semicolon inside a
 * string or a condition ends nothing.
 */
function whiteSpaceDeclarations(text) {
  const css = text.replace(/\/\*[\s\S]*?\*\//g, '');
  const out = [];
  const rules = [];
  let start = 0;
  let depth = 0;
  let quote = null;
  for (let i = 0; i < css.length; i++) {
    const ch = css[i];
    if (quote) {
      if (ch === '\\') i++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '(') depth++;
    else if (ch === ')') depth--;
    else if (depth > 0) continue;
    else if (ch === '{') {
      rules.push(css.slice(start, i).trim());
      start = i + 1;
    } else if (ch === ';' || ch === '}') {
      const found = /^\s*white-space(?:-collapse)?\s*:\s*([^]*?)\s*$/i.exec(css.slice(start, i));
      if (found) {
        const rule = rules.findLast((prelude) => !prelude.startsWith('@')) ?? '';
        out.push({ selector: rule, value: found[1].replace(/!important$/i, '').trim() });
      }
      if (ch === '}') rules.pop();
      start = i + 1;
    }
  }
  return out;
}

/**
 * What the stylesheets in `sources` draw under a `white-space` that keeps a template's
 * whitespace: the classes of each such rule's subject, and the elements a browser draws that way
 * by itself or a rule names by type. A rule on a pseudo-element draws generated content, not a
 * template's text, and is left out. A rule whose subject names neither, such as `:host` or `*`,
 * fails: the gate could not tell which text it reaches.
 *
 * @param sources - `[id, code]` of each source file
 * @returns The classes and the element names
 */
export function whiteSpacePreRules(sources) {
  const classes = new Set();
  const elements = new Set(PRE_ELEMENTS);
  for (const [id, code] of sources) {
    if (!code.includes('css`')) continue;
    const ast = parse(code, id);
    walk(ast, (node) => {
      if (!isTagged(node, 'css')) return;
      const text = templateChunks(node.template, ast)
        .map(([start, end]) => code.slice(start, end))
        .join(' ');
      for (const { selector, value } of whiteSpaceDeclarations(text)) {
        if (!KEEPS_WHITESPACE.test(value)) continue;
        for (const part of splitTopLevel(selector, /,/)) {
          if (/::|:(?:before|after|first-line|first-letter)(?![\w-])/.test(part)) continue;
          const subject = splitTopLevel(part, /[\s>+~]/).pop() ?? '';
          const named = [...subject.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map((match) => match[1]);
          const type = /^[a-zA-Z][\w-]*/.exec(subject)?.[0];
          if (named.length) named.forEach((name) => classes.add(name));
          else if (type) elements.add(type.toLowerCase());
          else {
            fail(
              id,
              `white-space: ${value} on "${part}" names no class or element, so the template ` +
                'whitespace gate cannot tell which text it reaches. Give the rule a class.',
            );
          }
        }
      }
    });
  }
  return { classes, elements };
}

/**
 * {@link whiteSpacePreRules} over every source file under `root/src`.
 *
 * @param root - The repository
 * @returns The classes and the element names
 */
export function sourceWhiteSpacePreRules(root = process.cwd()) {
  return whiteSpacePreRules(
    sourceFiles(path.join(path.resolve(root), 'src')).map((file) => [
      file,
      readFileSync(file, 'utf8'),
    ]),
  );
}

/**
 * Where {@link collapseTemplateWhitespace} would change what is drawn: a run of whitespace
 * spanning a line break in an `html` template's static text, inside an element drawn under a
 * `white-space` that keeps it. Such an element is one of `rules.elements`, or carries one of
 * `rules.classes` in its `class` attribute, written there or in a binding whose expression names
 * the class in a string (one hop through a variable of this file included), or has `white-space`
 * in its `style`. Its descendants count too, since `white-space` is inherited: the templates an
 * interpolation inside it writes out, and those of the functions and variables of this file it
 * names, are read as wholly inside it.
 *
 * A template from another module, interpolated into such an element, is not followed.
 *
 * @param code - A source file
 * @param id - Its path, for messages
 * @param rules - From {@link whiteSpacePreRules}
 * @returns Each such run: its line and column, and the element it is inside
 */
export function preTextViolations(code, id, rules) {
  if (!code.includes('html`')) return [];
  const ast = parse(code, id);
  const declared = new Map();
  walk(ast, (node) => {
    if (
      (ts.isFunctionDeclaration(node) || ts.isVariableDeclaration(node)) &&
      node.name &&
      ts.isIdentifier(node.name)
    ) {
      declared.set(node.name.text, [...(declared.get(node.name.text) ?? []), node]);
    }
  });
  const referenced = (expression, visit) =>
    walk(expression, (node) => {
      if (!ts.isIdentifier(node)) return;
      const parent = node.parent;
      if (parent && ts.isPropertyAccessExpression(parent) && parent.name === node) return;
      for (const declaration of declared.get(node.text) ?? []) visit(declaration);
    });
  const strings = (node) => {
    const out = [];
    walk(node, (each) => {
      if (ts.isStringLiteralLike(each)) out.push(each.text);
      else if (ts.isTemplateExpression(each)) {
        out.push(each.head.text, ...each.templateSpans.map((span) => span.literal.text));
      }
    });
    return out;
  };
  const namesClass = (expression) => {
    const texts = strings(expression);
    referenced(expression, (declaration) => {
      if (ts.isVariableDeclaration(declaration) && declaration.initializer) {
        texts.push(...strings(declaration.initializer));
      }
    });
    return texts.some((text) => text.split(/\s+/).some((token) => rules.classes.has(token)));
  };
  const keepsStyle = (text) =>
    /white-?space(?:-collapse)?/i.test(text) &&
    /(?:pre|break-spaces|preserve)/i.test(text.slice(text.search(/white-?space/i)));

  const found = new Map();
  const queue = [];
  const scanned = new Set();
  const enqueue = (template, inherited) => {
    const key = `${template.pos}:${inherited}`;
    if (scanned.has(key)) return;
    scanned.add(key);
    queue.push([template, inherited]);
  };
  // Each declaration is followed once: two that reach each other, or a function that calls itself,
  // would otherwise be followed until the stack runs out. A second visit enqueues nothing new.
  const followed = new Set();
  const followInside = (expression) => {
    walk(expression, (node) => {
      if (isTagged(node, 'html')) enqueue(node.template, true);
    });
    referenced(expression, (declaration) => {
      if (followed.has(declaration)) return;
      followed.add(declaration);
      const body = ts.isFunctionDeclaration(declaration)
        ? declaration.body
        : declaration.initializer;
      if (body) followInside(body);
    });
  };

  const scan = (template, inherited) => {
    const chunks = templateChunks(template, ast);
    const spans = ts.isNoSubstitutionTemplateLiteral(template) ? [] : template.templateSpans;
    const open = [];
    let tag = null;
    let state = 'text';
    const inside = () =>
      inherited
        ? 'a template interpolated inside such an element'
        : open.findLast((element) => element.keeps)?.what;
    const finish = (selfClosing) => {
      if (tag.closing) {
        const at = open.findLastIndex((element) => element.name === tag.name);
        if (at >= 0) open.length = at;
        return;
      }
      const attrs = tag.attrs;
      const written = /(?:^|\s)class\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i.exec(attrs);
      const tokens = (written?.slice(1).find((value) => value !== undefined) ?? '').split(/\s+/);
      const style = /(?:^|\s)style\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attrs);
      const keeps =
        tag.keeps ||
        rules.elements.has(tag.name) ||
        tokens.some((token) => rules.classes.has(token)) ||
        (style !== null && keepsStyle(style[1] ?? style[2]));
      if (!selfClosing && !VOID_ELEMENTS.has(tag.name)) {
        open.push({
          name: tag.name,
          keeps,
          what: `<${tag.name}${written ? ` class="${tokens.join(' ').trim()}"` : ''}>`,
        });
      }
    };
    chunks.forEach(([start, end], index) => {
      for (let i = start; i < end; i++) {
        const ch = code[i];
        if (state === 'comment') {
          if (code.startsWith('-->', i)) {
            state = 'text';
            i += 2;
          }
          continue;
        }
        if (state === '"' || state === "'") {
          if (ch === state) state = 'tag';
          tag.attrs += ch;
          continue;
        }
        if (state === 'tag') {
          if (ch === '"' || ch === "'") state = ch;
          else if (ch === '>') {
            finish(code[i - 1] === '/');
            state = 'text';
            continue;
          }
          tag.attrs += ch;
          continue;
        }
        if (code.startsWith('<!--', i)) {
          state = 'comment';
          i += 3;
          continue;
        }
        const opening = ch === '<' ? /^<(\/?)([a-zA-Z][\w-]*)/.exec(code.slice(i, end)) : null;
        if (opening) {
          tag = {
            name: opening[2].toLowerCase(),
            closing: opening[1] === '/',
            attrs: ' ',
            keeps: false,
          };
          state = 'tag';
          i += opening[0].length - 1;
          continue;
        }
        if (!ASCII_SPACE.test(ch)) continue;
        let j = i;
        while (j < end && ASCII_SPACE.test(code[j])) j++;
        const what = inside();
        if (what && code.slice(i, j).includes('\n')) {
          const { line, character } = ast.getLineAndCharacterOfPosition(i);
          found.set(i, { line: line + 1, column: character + 1, inside: what });
        }
        i = j - 1;
      }
      if (index >= spans.length) return;
      const expression = spans[index].expression;
      if (state === 'text') {
        if (inside()) followInside(expression);
      } else if (state !== 'comment') {
        const binding = /(?:^|\s)[.?]?(class|classname|style)\s*=\s*(?:"[^"]*|'[^']*)?$/i.exec(
          tag.attrs,
        );
        if (binding?.[1].toLowerCase() === 'style') {
          if (keepsStyle(expression.getText(ast)) || strings(expression).some(keepsStyle)) {
            tag.keeps = true;
          }
        } else if (binding && namesClass(expression)) tag.keeps = true;
        tag.attrs += ' \0 ';
      }
    });
  };

  walk(ast, (node) => {
    if (isTagged(node, 'html')) enqueue(node.template, false);
  });
  while (queue.length) scan(...queue.shift());
  return [...found.values()].sort((a, b) => a.line - b.line || a.column - b.column);
}

/**
 * The text an interpolation in a `css` template stands for, where the build can know it: a number,
 * or a `css` template held by a top-level `const` of the same file or of the one it is imported from
 * by name, whose own interpolations are known in turn. A name counts only where the file binds it
 * nowhere else, so no reference to it can mean another binding, and a fragment holding a comment
 * counts as unknown, since the comment pass turns its text into a space first. Anything else, a
 * package's export, a re-export, an `unsafeCSS()` or a parameter, is unknown, and `cssEdits` tightens
 * nothing after it.
 *
 * @param expression - The interpolation
 * @param ast - Its file
 * @param read - Told every other file the answer was read from
 * @param depth - How many fragments deep the resolver is
 * @returns The text, or null where it is not known
 */
function interpolatedCss(expression, ast, read, depth = 0) {
  if (depth > 4) return null;
  if (ts.isParenthesizedExpression(expression) || ts.isAsExpression(expression)) {
    return interpolatedCss(expression.expression, ast, read, depth);
  }
  if (ts.isNumericLiteral(expression)) return expression.text;
  if (
    ts.isPrefixUnaryExpression(expression) &&
    expression.operator === ts.SyntaxKind.MinusToken &&
    ts.isNumericLiteral(expression.operand)
  ) {
    return `-${expression.operand.text}`;
  }
  if (!ts.isIdentifier(expression) || bindings(ast, expression.text) !== 1) return null;
  const declaration = topLevelConst(ast, expression.text);
  if (declaration) return constCss(declaration, ast, read, depth);
  const imported = importedName(ast, expression.text, read);
  if (!imported || bindings(imported.ast, imported.name) !== 1) return null;
  const source = topLevelConst(imported.ast, imported.name);
  return source ? constCss(source, imported.ast, read, depth + 1) : null;
}

/**
 * The file a name is imported from, parsed, and the name it has there: only a named import by a
 * relative path to a `.ts` file, and only where that file exists.
 */
function importedName(ast, name, read) {
  for (const statement of ast.statements) {
    if (!ts.isImportDeclaration(statement)) continue;
    const named = statement.importClause?.namedBindings;
    if (!named || !ts.isNamedImports(named)) continue;
    const specifier = named.elements.find((element) => element.name.text === name);
    if (!specifier) continue;
    const from = statement.moduleSpecifier.text;
    if (!/^\.\.?\//.test(from)) return null;
    const file = path.resolve(path.dirname(ast.fileName), `${from}.ts`);
    if (!existsSync(file)) return null;
    read(file);
    const exported = (specifier.propertyName ?? specifier.name).text;
    return { ast: parse(readFileSync(file, 'utf8'), file), name: exported };
  }
  return null;
}

/** How many times a file declares a name: as a variable, parameter, function, class or import. */
function bindings(ast, name) {
  let count = 0;
  walk(ast, (node) => {
    const named =
      ts.isVariableDeclaration(node) ||
      ts.isParameter(node) ||
      ts.isBindingElement(node) ||
      ts.isFunctionDeclaration(node) ||
      ts.isFunctionExpression(node) ||
      ts.isClassDeclaration(node) ||
      ts.isClassExpression(node) ||
      ts.isImportClause(node) ||
      ts.isImportSpecifier(node) ||
      ts.isNamespaceImport(node) ||
      ts.isImportEqualsDeclaration(node) ||
      ts.isEnumDeclaration(node) ||
      ts.isModuleDeclaration(node);
    if (named && node.name && ts.isIdentifier(node.name) && node.name.text === name) count++;
  });
  return count;
}

/** A top-level `const` declaration by name. */
function topLevelConst(ast, name) {
  for (const statement of ast.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    if (!(statement.declarationList.flags & ts.NodeFlags.Const)) continue;
    for (const declaration of statement.declarationList.declarations) {
      if (ts.isIdentifier(declaration.name) && declaration.name.text === name) return declaration;
    }
  }
  return null;
}

/** The text of a `const` holding a number or a `css` template without a comment, or null. */
function constCss(declaration, ast, read, depth) {
  let value = declaration.initializer;
  while (value && (ts.isAsExpression(value) || ts.isParenthesizedExpression(value))) {
    value = value.expression;
  }
  if (!value) return null;
  if (!ts.isTaggedTemplateExpression(value)) {
    return ts.isNumericLiteral(value) || ts.isPrefixUnaryExpression(value)
      ? interpolatedCss(value, ast, read, depth + 1)
      : null;
  }
  if (!ts.isIdentifier(value.tag) || value.tag.text !== 'css') return null;
  const chunks = templateChunks(value.template, ast).map(([a, b]) => ast.text.slice(a, b));
  if (chunks.some((chunk) => chunk.includes('/*'))) return null;
  if (ts.isNoSubstitutionTemplateLiteral(value.template)) return chunks[0];
  const parts = [chunks[0]];
  for (const [index, span] of value.template.templateSpans.entries()) {
    const inner = interpolatedCss(span.expression, ast, read, depth + 1);
    if (inner === null) return null;
    parts.push(inner, chunks[index + 1]);
  }
  return parts.join('');
}

/**
 * Whether every backslash in a stylesheet's static text is a hex escape inside a quoted string,
 * the one kind `cssEdits` reads as the browser does: the source holds it as two backslashes and
 * a hex digit. An escaped quote, comma or brace, or any escape outside a string, makes the answer
 * false. Comments are passed over, so an apostrophe in one opens no string.
 */
function plainEscapes(code, chunks) {
  let quote = null;
  let comment = false;
  for (const [start, end] of chunks) {
    for (let i = start; i < end; i++) {
      const ch = code[i];
      if (comment) {
        if (code.startsWith('*/', i)) {
          comment = false;
          i++;
        }
      } else if (!quote && code.startsWith('/*', i)) {
        comment = true;
        i++;
      } else if (ch === '\\') {
        if (!quote || code[i + 1] !== '\\' || !/[0-9a-f]/i.test(code[i + 2] ?? '')) return false;
        i++;
      } else if (quote ? ch === quote : ch === '"' || ch === "'") {
        quote = quote ? null : ch;
      }
    }
  }
  return true;
}

/** What stands for an interpolation `cssEdits` cannot read. */
const UNKNOWN = '\u0000';

/**
 * Whether the characters ending at `i` could make the whitespace run starting at `i` significant
 * to JS or CSS: a backslash, an unresolved interpolation (which may end in a backslash or hex
 * escape), or a sequence of hex digits / JS escape characters (`\x..`, `\u....`, `\u{...}`, `\r`,
 * or a JS line continuation) leading back to a backslash or unresolved interpolation. Collapsing
 * a line-spanning run right after any of these can turn an escaped line break or JS line
 * continuation into a space, or drop spaces that follow a hex escape or escaped line break.
 */
function escapeBefore(stream, i) {
  let k = i;
  while (k > 0) {
    const c = stream[k - 1];
    if (c === '\\' || c === UNKNOWN) return true;
    if (c === '\n' || c === '\r' || c === '\u2028' || c === '\u2029') {
      if (c === '\n' && k >= 2 && stream[k - 2] === '\r') k--;
      return k >= 2 && stream[k - 2] === '\\';
    }
    if (!/[0-9a-fA-Fxur{}]/.test(c)) return false;
    k--;
  }
  return false;
}

/**
 * In a stylesheet, a run of whitespace spanning a line break goes entirely after a brace or a
 * semicolon or before a brace, and becomes one space elsewhere, where it may be a
 * descendant combinator. Quoted strings are left alone, and so is any line-spanning run directly
 * after an escape or an unresolved interpolation (`escapeBefore`), where the scan cannot know it
 * is outside a string and collapsing the run could alter an escaped line break, a hex escape's
 * trailing newline, or a JS line continuation.
 *
 * The template's own ends count as a brace, since nothing comes before or after them. An
 * interpolation does not: it may be a value (`${MAX_WIDTH}px`) or a whole stylesheet, so a run
 * beside one keeps a space unless its other side is a brace or a semicolon. A string the
 * interpolation sits inside stays open across it.
 *
 * Beyond that, a run goes only where it is known to be read by nothing: a one-line run beside a
 * brace or a semicolon that opens or ends a rule or a declaration, and a run after a comma between
 * selectors or in a declaration's value. The scan reads each interpolation as the text it stands
 * for where the build can know it (`interpolatedCss`: a number or a `const` fragment), editing
 * none of it. Known means all of this: every interpolation before the run was resolved, since an
 * unknown one may be any fragment, an open string or parenthesis included; the template has opened
 * a rule, so it is no value fragment; every block around it is a rule or a grouping at-rule, not a
 * descriptor block such as `@property`'s; it is not in a custom property, whose value keeps its
 * whitespace, or an at-rule's prelude; a comma's declaration holds no `var()`, `env()` or `attr()`,
 * whose value the CSSOM keeps as written, no `url()`, read whole to its `)`, and no interpolation
 * or comment marker; and the template holds no backslash other than a hex escape in a string
 * (`plainEscapes`), since the scan reads escapes raw. After an interpolation the scan cannot
 * resolve, only the collapse of line breaks above runs, leaving runs after an escape or the
 * unresolved interpolation itself untouched.
 *
 * Comments are kept as written, so an apostrophe in one opens no string. The build strips them
 * before this runs; this matters when `stripCssComments` is switched off to measure it.
 *
 * @param code - The file
 * @param chunks - The template's static text, as ranges of `code`
 * @param edits - Where the edits go
 * @param pieces - Each interpolation's text, or null where it is not known
 */
function cssEdits(code, chunks, edits, pieces = []) {
  // The template read as one stream: its static text, where `place` maps each character back to
  // `code` and `chunkOf` to its chunk, and each interpolation's text, which maps to neither.
  let stream = '';
  const place = [];
  const chunkOf = [];
  const bounds = [];
  let unknownBefore = Infinity;
  for (const [index, [start, end]] of chunks.entries()) {
    bounds.push([stream.length, stream.length + end - start]);
    stream += code.slice(start, end);
    for (let k = start; k < end; k++) {
      place.push(k);
      chunkOf.push(index);
    }
    if (index < chunks.length - 1) {
      const piece = pieces[index] ?? null;
      if (piece === null && unknownBefore === Infinity) unknownBefore = index + 1;
      const text = piece ?? UNKNOWN;
      stream += text;
      for (let k = 0; k < text.length; k++) {
        place.push(-1);
        chunkOf.push(-1);
      }
    }
  }
  const plain = plainEscapes(stream, [[0, stream.length]]);
  let quote = null;
  let comment = false;
  // The first character of the current declaration, selector or prelude, an at-rule's name,
  // whether the segment follows a brace or a semicolon, and where it starts; the depth of braces
  // inside a value; the parentheses and brackets open, by function; the blocks open, by kind.
  let lead = '';
  let at = '';
  let fresh = false;
  let segment = 0;
  let braces = 0;
  let opened = false;
  const open = [];
  const blocks = [];
  const begin = (i) => {
    lead = '';
    at = '';
    fresh = true;
    segment = i + 1;
  };
  const custom = () => lead === '-';
  const structural = () => open.length === 0 && braces === 0;
  const valueBrace = () => braces > 0 || custom() || (lead === '' && !fresh);
  const inRules = () => blocks.every((kind) => kind !== 'other');
  // Whether the declaration a comma is in holds a pending substitution, a url(), an
  // interpolation, a comment marker or a NUL, read from its start to its end.
  const substitutes = () => {
    let depth = 0;
    let q = null;
    let k = segment;
    for (; k < stream.length; k++) {
      const c = stream[k];
      // An interpolation or a comment marker in it: the declaration is left alone.
      if (place[k] === -1 || stream.startsWith('/*', k) || stream.startsWith('*/', k)) return true;
      if (q) {
        if (c === '\\') k++;
        else if (c === q) q = null;
      } else if (c === '"' || c === "'") q = c;
      else if (c === '(' || c === '[') depth++;
      else if (c === ')' || c === ']') depth--;
      else if (depth <= 0 && /[;{}]/.test(c)) break;
    }
    return /\b(?:var|env|attr|url)\(|\0/i.test(stream.slice(segment, k));
  };
  const commaOk = () =>
    opened &&
    inRules() &&
    braces === 0 &&
    (lead === '.' || (lead === '@' && /^keyframes$|-keyframes$/i.test(at))) &&
    !substitutes();
  for (let i = 0; i < stream.length; i++) {
    const ch = stream[i];
    if (comment) {
      if (stream.startsWith('*/', i)) {
        comment = false;
        i++;
      }
      continue;
    }
    if (quote) {
      if (ch === '\\') i++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (stream.startsWith('/*', i)) {
      comment = true;
      i++;
      continue;
    }
    if (!ASCII_SPACE.test(ch)) {
      if (ch === '(') {
        const name = /[\w-]*$/.exec(stream.slice(Math.max(0, i - 40), i))[0];
        const close = stream.indexOf(')', i);
        // An unquoted url() is one token to its first `)`, whatever it holds.
        if (/^url$/i.test(name) && !/^\s*["']/.test(stream.slice(i + 1)) && close !== -1) {
          i = close;
          continue;
        }
        open.push(name);
      } else if (ch === '[') open.push('[');
      else if (ch === ')') {
        if (open.length && open[open.length - 1] !== '[') open.pop();
      } else if (ch === ']') {
        if (open[open.length - 1] === '[') open.pop();
      } else if (open.length === 0 && ch === '{' && valueBrace()) {
        braces++;
        // A segment that opens with a value's brace is a value to its end, as a custom
        // property is.
        if (lead === '') lead = '-';
        continue;
      } else if (open.length === 0 && ch === '}' && braces > 0) {
        braces--;
        continue;
      } else if (structural() && /[{};]/.test(ch)) {
        if (ch === '{') {
          opened = true;
          blocks.push(
            lead === '@'
              ? /^(?:media|supports|container|layer|document|scope|(?:-webkit-)?keyframes)$/i.test(
                  at,
                )
                ? 'group'
                : 'other'
              : 'rule',
          );
        } else if (ch === '}') blocks.pop();
        begin(i);
        continue;
      }
      if (lead === '') {
        lead = ch === '-' || ch === '@' ? ch : '.';
        if (ch === '@') at = /^@([\w-]*)/.exec(stream.slice(i))[1];
      }
      continue;
    }
    let j = i;
    while (j < stream.length && ASCII_SPACE.test(stream[j])) j++;
    const index = chunkOf[i];
    // Whitespace an interpolation stands for is not the template's to edit.
    if (index === -1) {
      i = j - 1;
      continue;
    }
    const [start, end] = bounds[index];
    j = Math.min(j, end);
    const run = stream.slice(i, j);
    const afterValue = index > 0;
    const beforeValue = index < chunks.length - 1;
    const known = plain && index < unknownBefore;
    const inside = i > start && j < end;
    const afterComma = known && inside && stream[i - 1] === ',' && commaOk();
    let edit = null;
    if (run.includes('\n')) {
      if (!escapeBefore(stream, i)) {
        const tightBefore = i === start ? !afterValue : /[{};]/.test(stream[i - 1]) || afterComma;
        const tightAfter = j === end ? !beforeValue : /[{}]/.test(stream[j]);
        const tight = tightBefore || tightAfter;
        if (tight || run !== ' ') edit = tight ? '' : ' ';
      }
    } else if (
      afterComma ||
      (known &&
        inside &&
        inRules() &&
        structural() &&
        ((lead === '' && fresh && /[{};]/.test(stream[i - 1])) ||
          ((lead === '.' || lead === '@') &&
            /[{};]/.test(stream[j]) &&
            (opened || stream[j] === '{')) ||
          (custom() && /[;}]/.test(stream[j]))))
    ) {
      edit = '';
    }
    if (edit !== null) edits.push([place[i], place[j - 1] + 1, edit]);
    i = j - 1;
  }
}
