import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { runInNewContext } from 'node:vm';

import commonjs from '@rollup/plugin-commonjs';
import json from '@rollup/plugin-json';
import resolve from '@rollup/plugin-node-resolve';
import { transformSync } from 'esbuild';
import { css } from 'lit';
import { type Plugin, type RollupCache, type RollupWatcherEvent, rollup, watch } from 'rollup';
import esbuild from 'rollup-plugin-esbuild';
import { afterEach, describe, expect, it } from 'vitest';

import buildConfigs, { createBuildPlugins } from '../rollup.config.mjs';
import {
  EDITOR_TRANSLATION_GLOB,
  britishDerivationSource,
  collapseTemplateWhitespace,
  compactEditorStrings,
  dayjsLocalePath,
  dropQuietLogs,
  editorDecoderSource,
  frontCodeKeys,
  getterNames,
  guardDayjsUsage,
  parseEditorTranslation,
  parseEnglishStrings,
  preTextViolations,
  relativeGrammarSource,
  sourceWhiteSpacePreRules,
  trimDayjsLocaleFields,
  validateDayjsUsage,
  whiteSpacePreRules,
} from '../scripts/compact-payloads.mjs';
import { CARD_LANGUAGES } from '../src/translations/language-codes';

const require = createRequire(import.meta.url);
const scratch: string[] = [];
const fixtures = () => {
  const root = join(process.cwd(), 'tests', `.compact-payload-${randomUUID()}`);
  scratch.push(root);
  mkdirSync(join(root, 'src/rendering/editor/translations'), { recursive: true });
  return root;
};
const english = (body: string) => `export const EDITOR_STRINGS: Record<string,string> = {${body}};`;
const sourceImports = `import dayjs from 'dayjs';import relativeTime from 'dayjs/plugin/relativeTime';dayjs.extend(relativeTime);`;
const source = (body: string) =>
  `${sourceImports}function probe(date:Date, locale:string){${body}}`;
const grammar =
  'future:"in %s",past:"%s ago",s:"seconds",m:"minute",mm:"%d minutes",h:"hour",hh:"%d hours",d:"day",dd:"%d days",M:"month",MM:"%d months",y:"year",yy:"%d years"';
const locale = (fields = 'months:"One_Two".split("_")', relative = `{${grammar}}`) =>
  `function factory(dayjs){var data={name:"xx",${fields ? fields + ',' : ''}relativeTime:${relative}};return dayjs.locale(data,null,!0),data}`;

afterEach(() => {
  for (const root of scratch.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe('canonical English literal validation', () => {
  it('normalizes escaped keys and concatenations, retaining empty strings and sorted keys', () => {
    const result = parseEnglishStrings(
      english(`z:'', "\\u0061":'A' + ('B' + \`C\`), "constructor":'own'`),
      'authoring.ts',
    );
    expect(result.keys).toEqual(['a', 'constructor', 'z']);
    expect([...result.entries]).toEqual([
      ['z', ''],
      ['a', 'ABC'],
      ['constructor', 'own'],
    ]);
  });

  it.each([
    [`a:"one","\\u0061":"two"`, /Duplicate normalized key.*|Duplicate normalized key/],
    [`"__proto__":"one"`, /__proto__/],
    [`["a"]:"one"`, /static property key/],
    [`...other`, /spreads/],
    [`a`, /shorthand/],
    [`get a(){return "one"}`, /getters/],
    [`a(){return "one"}`, /methods/],
    [`a:1`, /string literal/],
    [`a:null`, /string literal/],
    [`a:true`, /string literal/],
    [`a:undefined`, /string literal/],
    [`a:"one"+2`, /string literal/],
    [`a:compute()`, /string literal/],
    ['a:`value ${name}`', /string literal/],
    [`a:"\\uZZZZ"`, /Invalid syntax/],
  ])('rejects unsupported English member %s', (body, diagnostic) => {
    expect(() => parseEnglishStrings(english(body), 'authoring.ts')).toThrow(diagnostic);
    expect(() => parseEnglishStrings(english(body), 'authoring.ts')).toThrow('authoring.ts');
  });

  it.each([
    'export const EDITOR_STRINGS = build();',
    'export const EDITOR_STRINGS = ({a:"A"} as const);',
    'export let EDITOR_STRINGS = {a:"A"};',
    'const EDITOR_STRINGS = {a:"A"};',
    'function local(){const EDITOR_STRINGS={a:"A"}}',
    `${english('a:"A"')} function local(){const EDITOR_STRINGS={b:"B"}}`,
    `${english('a:"A"')} function local({EDITOR_STRINGS}:any){}`,
    `${english('a:"A"')} const {EDITOR_STRINGS} = other;`,
    `${english('a:"A"')} import {EDITOR_STRINGS} from "./other";`,
    'export const EDITOR_STRINGS = {a: "A";',
    'export const OTHER = {};',
  ])('fails closed on ambiguous or invalid table declarations: %s', (code) => {
    expect(() => parseEnglishStrings(code, 'authoring.ts')).toThrow('authoring.ts');
  });

  it('parses the live table independently of the emitted decoder', () => {
    const result = parseEnglishStrings(
      readFileSync(join(process.cwd(), 'src/rendering/editor/strings.ts'), 'utf8'),
    );
    expect(result.keys.length).toBeGreaterThan(400);
    expect(result.keys).toEqual([...result.entries.keys()].sort());
  });
});

describe('raw editor JSON vectors', () => {
  it('uses the English key order, omits absent values, and preserves empty translations', () => {
    const keys = ['a', 'b', 'constructor'];
    const values = parseEditorTranslation('{"b":"","constructor":"own"}', keys, 'xx.json');
    expect(values).toEqual([null, '', 'own']);
    const decode = runInNewContext(editorDecoderSource(keys).replace('export default', 'decode='));
    const result = decode(values);
    expect(Object.getPrototypeOf(result)).not.toBeNull();
    expect(Object.keys(result)).toEqual(['b', 'constructor']);
    expect(result.b).toBe('');
    expect(result.constructor).toBe('own');
    expect(Object.prototype.hasOwnProperty.call(result, 'a')).toBe(false);
  });

  it.each([
    ['{"a":"first","a":"second"}', /Duplicate normalized JSON key/],
    ['{"a":"first","\\u0061":"second"}', /Duplicate normalized JSON key/],
    ['{"unknown":"value"}', /Unknown editor translation key/],
    ['{"a":null}', /string value/],
    ['{"a":3}', /string value/],
    ['{"a":false}', /string value/],
    ['{"a":[]}', /string value/],
    ['{"a":{}}', /string value/],
    ['[]', /object root/],
    ['null', /object root|Invalid syntax/],
    ['"text"', /object root/],
    ['{"a":"one",}', /Invalid JSON/],
    ["{'a':'one'}", /Invalid JSON|Invalid syntax/],
    ['{"a":"one"} // comment', /Invalid JSON/],
    ['{"a":"one"} {"a":"two"}', /Invalid syntax|object root/],
  ])('rejects invalid raw JSON %s before information is lost', (code, diagnostic) => {
    expect(() => parseEditorTranslation(code, ['a'], 'xx.json')).toThrow(diagnostic);
    expect(() => parseEditorTranslation(code, ['a'], 'xx.json')).toThrow('xx.json');
  });

  it('includes the offending normalized key in duplicate and value diagnostics', () => {
    expect(() => parseEditorTranslation('{"a":null}', ['a'], 'xx.json')).toThrow('xx.json ["a"]');
    expect(() => parseEditorTranslation('{"a":"A","\\u0061":"B"}', ['a'], 'xx.json')).toThrow(
      'xx.json ["a"]',
    );
  });

  it('validates every shipped editor JSON, including partial and override-only files', () => {
    const editor = join(process.cwd(), 'src/rendering/editor');
    const keys = parseEnglishStrings(readFileSync(join(editor, 'strings.ts'), 'utf8')).keys;
    const files = readdirSync(join(editor, 'translations')).filter((file) =>
      file.endsWith('.json'),
    );
    expect(files.length).toBeGreaterThan(8);
    for (const file of files) {
      const code = readFileSync(join(editor, 'translations', file), 'utf8');
      const values = parseEditorTranslation(code, keys, file);
      expect(values).toHaveLength(keys.length);
      expect(values.filter((value: string | null) => value !== null)).toHaveLength(
        Object.keys(JSON.parse(code)).length,
      );
    }
  });
});

describe('a release without debug and info messages', () => {
  it('leaves everything around a call as it was, and warnings and errors in', () => {
    const code =
      "import * as Logger from './logger';\n" +
      'if (a) Logger.info(`one ${String(a)}`);\nelse Logger.debug("two");\n' +
      'load().catch((e) => Logger.debug("three", e));\nLogger.warn("four");Logger.error("five");';
    expect(dropQuietLogs(code, 'x.ts')).toBe(
      "import * as Logger from './logger';\nif (a) ;\nelse ;\n" +
        'load().catch((e) => void 0);\nLogger.warn("four");Logger.error("five");',
    );
    expect(dropQuietLogs('Logger.warn("four");', 'x.ts')).toBeNull();
  });

  it.each([
    'Logger.info(count++)',
    'Logger.debug(`${(seen = true)}`)',
    'Logger.info(await load())',
    'Logger.info(events.pop())',
    'Logger.info(`${measure()} px`)',
    'Logger.debug(new Probe())',
    'Logger.debug(text`one`)',
    'Logger.debug(() => delete seen.day)',
    'Logger.info(rows.map(String))',
    'Logger.info({ get row() { return (seen += 1); } }.row)',
    "Logger.info(card['width'])",
    'Logger.info([...rows])',
    'Logger.info(`${{ ...card }}`)',
  ])('refuses to leave out a call that changes something: %s', (call) => {
    expect(() => dropQuietLogs(`async function f() { ${call}; }`, 'x.ts')).toThrow('x.ts');
  });

  it('refuses to leave out a call that reads a getter it does not know', () => {
    const root = fixtures();
    writeFileSync(
      join(root, 'src/room.ts'),
      'class Room { private get _width() { return this.measure(); } static get day() { return 1; } }\n' +
        "const lone = { get 'high'() { return 2; } }; Object.defineProperty(lone, 'low', { get: () => 3 });",
    );
    const getters = getterNames(join(root, 'src'));
    expect(getters).toEqual(new Set(['_width', 'day', 'high', 'low']));
    const drop = (call: string) => dropQuietLogs(call, 'x.ts', getters);
    expect(() => drop('Logger.info(`${this._width} px`)')).toThrow('getter');
    for (const name of ['day', 'high', 'low']) {
      expect(() => drop(`Logger.info(other.${name})`)).toThrow('getter');
    }
    // Known to change nothing, and no getter of that name.
    expect(drop('Logger.info(row.day, this.width, String(-1) + `${row.top ?? 0}`)')).toBe('');
  });

  it.each([
    "import * as Log from './logger'; Log.info('one');",
    "import { info } from './logger'; info('one');",
    "import * as Logger from './logger'; const log = Logger; log.info('one');",
    "import * as Logger from './logger'; const { info } = Logger; info('one');",
    "import * as Logger from './logger'; const say = Logger.debug; say('one');",
    "import * as Logger from './logger'; Logger['info']('one');",
    "import * as Logger from './logger'; use({ Logger });",
  ])('refuses a logger under another name, whose calls would stay: %s', (code) => {
    expect(() => dropQuietLogs(code, 'x.ts')).toThrow('x.ts');
  });
});

describe('Day.js source API guard', () => {
  it('accepts the live relative-time call surface, which imports no locale', () => {
    const code = readFileSync(join(process.cwd(), 'src/translations/dayjs.ts'), 'utf8');
    const imports = validateDayjsUsage(code, 'dayjs.ts');
    expect(imports).toContain('dayjs/plugin/relativeTime');
    expect(imports.filter((id: string) => id.startsWith('dayjs/locale/'))).toEqual([]);
    expect(() =>
      validateDayjsUsage(
        source('const target=dayjs(date).locale(locale);return target.from(dayjs(date));'),
      ),
    ).not.toThrow();
    expect(() =>
      validateDayjsUsage(
        source('const target=dayjs(date).locale(locale);return target.fromNow();'),
      ),
    ).not.toThrow();
  });

  it.each([
    'return dayjs(date).format("MMMM");',
    'return dayjs(date).month();',
    'return dayjs(date).day();',
    'return dayjs(date).week();',
    'return dayjs(date).startOf("week");',
    'return dayjs(date).localeData();',
    'return dayjs(date).$locale();',
    'return dayjs(date)["format"]("MMMM");',
    'const format=dayjs(date).format;return format("MMMM");',
    'const target=dayjs(date);const format=target.format;',
    'const target=dayjs(date);const method=target.fromNow;',
    'const target=dayjs(date);const {format}=target;',
    'const target=dayjs(date);return target["month"]();',
    'const target=dayjs(date);const alias=target;',
    'const target=dayjs(date);return target;',
    'const target=dayjs(date);return {target};',
    'const target=dayjs(date);return consume(target);',
    'return consume(dayjs(date));',
    'return {target:dayjs(date)};',
    'return dayjs(date);',
    'const factory=dayjs;return factory(date).format();',
    'const {extend}=dayjs;',
    'dayjs["extend"](relativeTime);',
    'return dayjs.locale("de");',
    'return dayjs.Ls.de.months;',
    'return dayjs.prototype.format;',
    'dayjs.extend(unknown);',
    'const plugin=relativeTime;',
    'const target=dayjs(date) as any;return target.format();',
    'const target=(dayjs as any)(date);return target.format();',
    'let target=dayjs(date);return target.fromNow();',
    'return dayjs(date).locale({name:"de"}).fromNow();',
    'return dayjs(date).locale();',
    'return dayjs(date).fromNow(true);',
    'const target=dayjs(date);return target.from(date);',
    'return dayjs(...dates).fromNow();',
    'return dayjs(date)?.locale(locale).fromNow();',
    'return window.dayjs(date).format();',
    'return window["dayjs"](date).format();',
    'return import(moduleName);',
    'return require(moduleName);',
  ])('rejects new formatting, aliases, computed members, or escaping instances: %s', (body) => {
    expect(() => validateDayjsUsage(source(body), 'mutation.ts')).toThrow('mutation.ts');
  });

  it.each([
    "import advancedFormat from 'dayjs/plugin/advancedFormat';",
    "import localeData from 'dayjs/plugin/localeData';",
    "import * as factory from 'dayjs';",
    "import {Dayjs} from 'dayjs';",
    "import type {Dayjs} from 'dayjs';",
    "import factory from 'dayjs/esm';",
    "export {default as factory} from 'dayjs';",
    "export * from 'dayjs';",
    "const factory=require('dayjs');",
    "const factory=await import('dayjs');",
    "const factory=await import('dayjs'+'/esm');",
    "import data from 'dayjs/locale/de';",
  ])('rejects future dependency/plugin import forms: %s', (code) => {
    expect(() => validateDayjsUsage(code, 'mutation.ts')).toThrow('mutation.ts');
  });

  it('follows import binding symbols even with renamed factories and nested shadowing', () => {
    const code = source(
      'const target=dayjs(date);function nested(target:string){return target.toUpperCase()}return target.fromNow();',
    );
    expect(() => validateDayjsUsage(code)).not.toThrow();
    expect(() =>
      validateDayjsUsage(
        code
          .replace('import dayjs', 'import factory')
          .replace('dayjs.extend', 'factory.extend')
          .replace(/dayjs\(/g, 'factory('),
      ),
    ).not.toThrow();
    expect(() =>
      validateDayjsUsage(
        source(
          'const target=dayjs(date);function nested(){return {target}}return target.fromNow();',
        ),
      ),
    ).toThrow();
    expect(() => validateDayjsUsage(`${sourceImports}export {dayjs as alias};`)).toThrow();
    expect(() => validateDayjsUsage(`${sourceImports}export const target=dayjs(date);`)).toThrow();
  });
});

describe('fail-closed locale trimming', () => {
  it('preserves whole relative-time functions and reachable helpers, removing only metadata', () => {
    const code = locale(
      'months:"One_Two".split("_"),ordinal:function(n){return n+"th"}',
      `{${grammar.replace('mm:"%d minutes"', 'mm:translate')}}`,
    ).replace(
      'var data=',
      'function helper(n){return n+" units"}function translate(n){return helper(n)}var data=',
    );
    const result = trimDayjsLocaleFields(code, '/locales/xx.js');
    expect(result).toContain('function helper(n){return n+" units"}');
    expect(result).toContain('function translate(n){return helper(n)}');
    expect(result).not.toContain('months:');
    expect(result).not.toContain('ordinal:');
    const original = runInNewContext(`${code};factory({locale(){}})`);
    const compacted = runInNewContext(`${result};factory({locale(){}})`);
    expect(Object.keys(compacted)).toEqual(['name', 'relativeTime']);
    expect(Object.keys(compacted.relativeTime)).toEqual(Object.keys(original.relativeTime));
    expect(compacted.relativeTime.mm(7)).toBe(original.relativeTime.mm(7));
  });

  it('follows a formatter kept on a local helper object, as Serbian keeps it', () => {
    const code = locale(
      'months:"One_Two".split("_")',
      `{${grammar.replace('mm:"%d minutes"', 'mm:t.format')}}`,
    ).replace(
      'var data=',
      'var t={words:{mm:"%d units"},format:function(n){return t.words.mm.replace("%d",n)}};var data=',
    );
    const result = trimDayjsLocaleFields(code, '/locales/xx.js');
    expect(result).not.toContain('months:');
    const original = runInNewContext(`${code};factory({locale(){}})`);
    const compacted = runInNewContext(`${result};factory({locale(){}})`);
    expect(compacted.relativeTime.mm(7)).toBe('7 units');
    expect(compacted.relativeTime.mm(7)).toBe(original.relativeTime.mm(7));
  });

  it.each([
    ['var t=make();', 't.format', /relativeTime.mm/],
    ['var t={format:dynamic()};', 't.format', /relativeTime.mm/],
    ['var t={other:function(){}};', 't.format', /relativeTime.mm/],
    ['var t={format:function(){},format:function(){}};', 't.format', /relativeTime.mm/],
    ['var t={...base,format:function(){}};', 't.format', /relativeTime.mm/],
    ['var t={["format"]:function(){}};', 't.format', /static property key/],
    ['var t={get format(){return function(){}}};', 't.format', /relativeTime.mm/],
    ['var t={format:function(){}};', 'other.t.format', /relativeTime.mm/],
  ])(
    'rejects a helper-object formatter it cannot see statically: %s %s',
    (helper, value, diagnostic) => {
      const code = locale('', `{${grammar.replace('mm:"%d minutes"', `mm:${value}`)}}`).replace(
        'var data=',
        `${helper}var data=`,
      );
      expect(() => trimDayjsLocaleFields(code, '/locales/xx.js')).toThrow(diagnostic);
    },
  );

  it.each([
    [locale().replace('name:"xx"', 'name:"other"'), /filename/],
    [locale().replace('name:"xx"', 'name:dynamic'), /filename/],
    [locale().replace('name:"xx",', ''), /locale object/],
    [locale() + ';var extra={name:"xx"}', /found 2/],
    [
      locale()
        .replace('var data={', 'var data=Object.assign({}, {')
        .replace('};return', '});return'),
      /composition/,
    ],
    [locale('...more'), /spreads/],
    [locale('get months(){return []}'), /getters/],
    [locale('["months"]:[]'), /static property key/],
    [locale('name:"xx"'), /Duplicate normalized key/],
    [locale('"__proto__":null'), /__proto__/],
    [locale('months:sideEffect()'), /side effects/],
    [locale('months:(counter++,[])'), /side effects/],
    [locale('months:new Months()'), /side effects/],
    [locale('months:other.months'), /side effects/],
    [locale('months:unknown'), /side effects/],
    [locale('months:values').replace('var data=', 'var values=effect();var data='), /side effects/],
    [locale('months:class {static {effect()}}'), /side effects/],
    [locale('months:[...values]'), /side effects/],
    [locale('', `{...grammar}`), /spreads/],
    [locale('', '{}'), /relativeTime.future/],
    [locale('', `{${grammar.replace('mm:"%d minutes"', 'mm:null')}}`), /relativeTime.mm/],
    [locale('', `{${grammar.replace('mm:"%d minutes"', 'mm:dynamic()')}}`), /relativeTime.mm/],
    [locale('', '{get future(){return "in %s"}}'), /getters/],
    [locale().replace(',relativeTime:', ',relativeTimes:'), /Missing relativeTime/],
    [
      locale().replace('dayjs.locale(data,null,!0)', 'dayjs.locale({...data},null,!0)'),
      /unsupported use/,
    ],
    [
      locale().replace('dayjs.locale(data,null,!0)', 'dayjs.locale(data,null,false)'),
      /unsupported use/,
    ],
    [locale().replace('dayjs.locale(data,null,!0)', 'other(data)'), /unsupported use/],
    [locale().replace('return dayjs.locale', 'data.months;return dayjs.locale'), /unsupported use/],
    [locale().replace('};return', '};const copy={data};return'), /unsupported use/],
    [locale().replace('var data=', 'var data=;'), /Invalid syntax/],
  ])('rejects changed locale shape or unsafe removed initializer', (code, diagnostic) => {
    expect(() => trimDayjsLocaleFields(code, '/locales/xx.js')).toThrow(diagnostic);
    expect(() => trimDayjsLocaleFields(code, '/locales/xx.js')).toThrow('/locales/xx.js');
  });

  it('leaves shipped English without relativeTime byte-identical', () => {
    const file = require.resolve('dayjs/locale/en');
    const code = readFileSync(file, 'utf8');
    expect(trimDayjsLocaleFields(code, file)).toBe(code);
    expect(() => trimDayjsLocaleFields(code, '/locales/xx.js')).toThrow();
  });

  it('words every relative time as Day.js does, in every language with a file', () => {
    const plain = (code: string) => {
      const locale = require(dayjsLocalePath(code)) as { name: string; relativeTime: object };
      return { name: locale.name, relativeTime: locale.relativeTime };
    };
    for (const code of CARD_LANGUAGES.filter((each) => !['en', 'en-gb'].includes(each))) {
      const emitted = new Function(`return ${relativeGrammarSource(code)}`)();
      const own = plain(code);
      expect(Object.keys(emitted), code).toEqual(['name', 'relativeTime']);
      const words = ({ relativeTime }: { relativeTime: object }) =>
        Object.entries(relativeTime).flatMap(([unit, value]) =>
          typeof value !== 'function'
            ? [value]
            : [1, 2, 3, 5, 11, 21, 22, 44].flatMap((count) =>
                [true, false].flatMap((alone) =>
                  [true, false].map((future) => value(count, alone, unit, future)),
                ),
              ),
        );
      expect(emitted.name, code).toBe(own.name);
      expect(words(emitted), code).toEqual(words(own));
    }
  });

  it('checks newly introduced API use on every build, not only transformed modules', () => {
    const root = fixtures();
    const file = join(root, 'src/probe.ts');
    writeFileSync(file, source('return dayjs(date).fromNow();'));
    const plugin = guardDayjsUsage(root);
    const context = { addWatchFile() {} };
    expect(() => plugin.buildStart.call(context)).not.toThrow();
    writeFileSync(file, source('return dayjs(date).format("MMMM");'));
    expect(() => plugin.buildStart.call(context)).toThrow('probe.ts');
    writeFileSync(file, `import 'dayjs/locale/de';`);
    expect(() => plugin.buildStart.call(context)).toThrow('comes in its own file');
  });
});

function writeFixture(root: string, body: string) {
  const file = join(root, 'src/rendering/editor/strings.ts');
  writeFileSync(file, english(body));
  return file;
}

function buildPlugins(root: string, transformed: string[]) {
  const record: Plugin = {
    name: 'record-vectors',
    transform(_code, id) {
      if (id.endsWith('.json') || id.includes('compact-editor-strings:decoder'))
        transformed.push(id);
      return null;
    },
  };
  return [
    compactEditorStrings(root),
    record,
    json({ exclude: EDITOR_TRANSLATION_GLOB }),
    esbuild({ target: 'es2021' }),
  ];
}

function evaluate(code: string): Record<string, Record<string, string>> {
  const cjs = transformSync(code, { format: 'cjs', target: 'es2021' }).code;
  const module = { exports: {} };
  runInNewContext(cjs, { module, exports: module.exports });
  return module.exports;
}

describe('real Rollup builds and cache invalidation', () => {
  it('refuses a locale reached past the source, and new Day.js calls, across real cached builds', async () => {
    const root = fixtures();
    const entry = join(root, 'entry.ts');
    const probe = join(root, 'src/probe.ts');
    const dependency = join(root, 'dependency.ts');
    const body = (call: string) =>
      `${sourceImports}export const rendered=dayjs(new Date(2024,0,16)).locale("en").${call};`;
    writeFileSync(entry, `export * from "./src/probe";import "./dependency";`);
    writeFileSync(probe, body('from(dayjs(new Date(2024,0,15)))'));
    writeFileSync(dependency, '');
    const plugins = [guardDayjsUsage(root), esbuild({ target: 'es2021' }), resolve(), commonjs()];
    const bundle = await rollup({ input: entry, plugins });
    const { output } = await bundle.generate({ format: 'es' });
    expect(evaluate(output[0].code)).toEqual({ rendered: 'in a day' });
    const { cache } = bundle;
    await bundle.close();
    writeFileSync(dependency, `import 'dayjs/locale/de';`);
    await expect(rollup({ input: entry, plugins, cache })).rejects.toThrow('Bundles a Day.js');
    writeFileSync(dependency, '');
    writeFileSync(probe, body('format("MMMM")'));
    await expect(rollup({ input: entry, plugins, cache })).rejects.toThrow(
      'Unsupported Day.js instance API format',
    );
    // Over a second in a full local run; the limit is set for CI's slower runner under load
    // rather than for a hang.
  }, 30_000);

  function setup() {
    const root = fixtures();
    writeFixture(root, 'z:"Z",a:"A"');
    const editor = join(root, 'src/rendering/editor');
    const first = join(editor, 'translations/xx.json');
    const second = join(editor, 'translations/yy.json');
    writeFileSync(first, '{"z":""}');
    writeFileSync(second, '{"a":"Translated"}');
    writeFileSync(join(root, 'other.json'), '{"unrelated":true}');
    const entry = join(root, 'entry.ts');
    writeFileSync(
      entry,
      `export {EDITOR_STRINGS as english} from "./src/rendering/editor/strings";export {default as first} from "./src/rendering/editor/translations/xx.json";export {default as second} from "./src/rendering/editor/translations/yy.json";export {default as other} from "./other.json";`,
    );
    return { root, entry, first, second };
  }

  it('regenerates ALL unchanged language vectors and the decoder on add/reorder/remove with real cache builds', async () => {
    const { root, entry, first, second } = setup();
    const transformed: string[] = [];
    const plugins = buildPlugins(root, transformed);
    let cache: RollupCache | undefined;
    for (const [body, expected] of [
      ['z:"Z",a:"A"', { a: 'A', z: 'Z' }],
      ['z:"Z",middle:"Added",a:"A"', { a: 'A', middle: 'Added', z: 'Z' }],
      ['a:"A",middle:"Added",z:"Z"', { a: 'A', middle: 'Added', z: 'Z' }],
      ['a:"A",z:"Z"', { a: 'A', z: 'Z' }],
    ] as const) {
      const stringsPath = writeFixture(root, body);
      transformed.length = 0;
      const bundle = await rollup({ input: entry, plugins, cache });
      try {
        const { output } = await bundle.generate({ format: 'es' });
        const result = evaluate(output[0].code);
        expect(result.english).toEqual(expected);
        expect(result.first).toEqual({ z: '' });
        expect(result.second).toEqual({ a: 'Translated' });
        expect(result.other).toEqual({ unrelated: true });
        expect(transformed).toContain(first);
        expect(transformed).toContain(second);
        expect(transformed.some((id) => id.includes('compact-editor-strings:decoder'))).toBe(true);
        expect(bundle.watchFiles).toContain(stringsPath);
        cache = bundle.cache;
        for (const file of [first, second]) {
          expect(
            cache?.modules.find((module) => module.id === file)?.transformDependencies,
          ).toContain(stringsPath);
        }
      } finally {
        await bundle.close();
      }
    }
  }, 20000);

  it('does not capture English at factory evaluation or share state across plugin instances', async () => {
    const one = setup();
    const two = setup();
    const pluginsOne = buildPlugins(one.root, []);
    const pluginsTwo = buildPlugins(two.root, []);
    writeFixture(one.root, 'a:"One",z:"Z",unique:"First root"');
    writeFixture(two.root, 'z:"Z",a:"Two",distinct:"Second root"');
    const bundles = await Promise.all([
      rollup({ input: one.entry, plugins: pluginsOne }),
      rollup({ input: two.entry, plugins: pluginsTwo }),
    ]);
    try {
      const results = await Promise.all(
        bundles.map(async (bundle) => {
          const { output } = await bundle.generate({ format: 'es' });
          return evaluate(output[0].code);
        }),
      );
      expect(results[0].english).toEqual({ a: 'One', unique: 'First root', z: 'Z' });
      expect(results[1].english).toEqual({ a: 'Two', distinct: 'Second root', z: 'Z' });
    } finally {
      await Promise.all(bundles.map((bundle) => bundle.close()));
    }
  });

  it('rejects unknown translated keys after canonical removal even when JSON is cached', async () => {
    const { root, entry } = setup();
    const plugins = buildPlugins(root, []);
    const bundle = await rollup({ input: entry, plugins });
    const cache = bundle.cache;
    await bundle.close();
    writeFixture(root, 'z:"Z"');
    await expect(rollup({ input: entry, plugins, cache })).rejects.toThrow(
      'Unknown editor translation key',
    );
  });

  // Rollup hands each watch file to chokidar and emits BUNDLE_END in the same turn, and
  // chokidar awaits a stat before it watches the file. A write chained off BUNDLE_END
  // without yielding to the event loop therefore lands before the watch exists and is never
  // reported; CI's Linux runner lost it every time. FSEvents happens to report such a
  // write, which is why macOS passed; fsevents is off here, and the poll macOS falls back
  // to misses an early write as CI does. Each change is written once the watcher has been
  // quiet for a while and repeated until onInvalidate reports it, in case the watch is
  // still not ready. Every build must list English among its watch files and among its
  // JSON's transform dependencies, which holds whatever the timing; the quiet wait only
  // makes it unlikely that a late report of one change triggers the build that checks the
  // next. Both changes share one watcher, so the second shows the watch survives a rebuild.
  it('watches English as a dependency of JSON-only entry points and rebuilds unchanged languages', async () => {
    const { root, first } = setup();
    const stringsPath = writeFixture(root, 'z:"Z",a:"A"');
    const transformed: string[] = [];
    let invalidated: string[] = [];
    let rewrite: NodeJS.Timeout | undefined;
    let activity = () => {};
    const watcher = watch({
      input: first,
      plugins: buildPlugins(root, transformed),
      output: { file: join(root, 'bundle.js'), format: 'es' },
      watch: {
        skipWrite: true,
        chokidar: { useFsEvents: false },
        onInvalidate(id) {
          invalidated.push(id);
          clearInterval(rewrite);
          activity();
        },
      },
    });
    interface Build {
      code: string;
      transformed: string[];
      watchFiles: string[];
      dependencies: string[] | undefined;
    }
    const decoderKeys = (code: string) => /const keys=(\[[^\]]*\])/.exec(code)?.[1];
    const expectWatched = (build: Build) => {
      expect(build.watchFiles).toContain(stringsPath);
      expect(build.dependencies).toContain(stringsPath);
    };
    // Resolves with the last build once 300 ms pass with no build and no reported change:
    // three of the 100 ms polls macOS uses here, time for a queued rerun to start and, in
    // practice, for a late report of a repeat to arrive.
    const nextBuild = (write?: () => void) =>
      new Promise<Build>((resolve, reject) => {
        invalidated = [];
        let built: Build | undefined;
        let quiet: NodeJS.Timeout | undefined;
        activity = () => clearTimeout(quiet);
        const settle = () => {
          clearInterval(rewrite);
          clearTimeout(timer);
          clearTimeout(quiet);
          activity = () => {};
          watcher.off('event', listener);
        };
        const fail = (error: unknown) => {
          settle();
          reject(error);
        };
        const timer = setTimeout(
          () => fail(new Error('English dependency did not trigger a watch rebuild')),
          10000,
        );
        const listener = async (event: RollupWatcherEvent) => {
          if (event.code === 'ERROR') return fail(event.error);
          if (event.code === 'BUNDLE_START') {
            clearTimeout(quiet);
            transformed.length = 0;
          } else if (event.code === 'BUNDLE_END') {
            let failure: unknown;
            try {
              const { output } = await event.result.generate({ format: 'es' });
              built = {
                code: output[0].code,
                transformed: [...transformed],
                watchFiles: [...event.result.watchFiles],
                dependencies: event.result.cache?.modules.find((module) => module.id === first)
                  ?.transformDependencies,
              };
            } catch (error) {
              failure = error;
            }
            try {
              await event.result.close();
            } catch (error) {
              failure ??= error;
            }
            if (failure) fail(failure);
          } else if (event.code === 'END' && built) {
            const result = built;
            clearTimeout(quiet);
            quiet = setTimeout(() => {
              settle();
              resolve(result);
            }, 300);
          }
        };
        watcher.on('event', listener);
        if (!write) return;
        const attempt = () => {
          try {
            write();
          } catch (error) {
            fail(error);
          }
        };
        attempt();
        rewrite = setInterval(attempt, 100);
      });
    try {
      const initial = await nextBuild();
      expectWatched(initial);
      expect(decoderKeys(initial.code)).toBe('["a","z"]');
      expect(evaluate(initial.code).default).toEqual({ z: '' });
      for (const [body, keys] of [
        ['a:"A",middle:"Added",z:"Z"', '["a","middle","z"]'],
        ['middle:"Added",z:"Z"', '["middle","z"]'],
      ]) {
        const rebuilt = await nextBuild(() => writeFixture(root, body));
        expectWatched(rebuilt);
        expect(invalidated.length).toBeGreaterThan(0);
        expect(new Set(invalidated)).toEqual(new Set([stringsPath]));
        expect(decoderKeys(rebuilt.code)).toBe(keys);
        expect(evaluate(rebuilt.code).default).toEqual({ z: '' });
        expect(rebuilt.transformed).toContain(first);
        expect(
          rebuilt.transformed.some((id) => id.includes('compact-editor-strings:decoder')),
        ).toBe(true);
      }
    } finally {
      clearInterval(rewrite);
      await watcher.close();
    }
    // Longer than the three 10 s phase deadlines, so a stalled phase fails inside the test
    // and its finally still closes the watcher.
  }, 40000);

  it('keeps the JSON exclusion narrow and never wraps another plugin by generated-code sniffing', () => {
    expect(EDITOR_TRANSLATION_GLOB).toBe('**/src/rendering/editor/translations/*.json');
    expect(dirname(require.resolve('@rollup/plugin-json'))).toContain('@rollup/plugin-json');
  });
});

describe('front-coded key vector', () => {
  it('round-trips nested, numeric and single-segment keys through the emitted decoder', () => {
    const keys = [
      'a',
      'grid.slot_minutes.option.15.label',
      'grid.slot_minutes.option.20.label',
      'grid.title',
      'z.y',
    ];
    expect(frontCodeKeys(keys)).toEqual([
      'a',
      'grid.slot_minutes.option.15.label',
      '320.label',
      '1title',
      'z.y',
    ]);
    const decode = runInNewContext(editorDecoderSource(keys).replace('export default', 'decode='));
    expect(Object.keys(decode(keys.map((_, i) => String(i))))).toEqual(keys);
  });

  it('fails closed on a key the one-digit prefix cannot carry', () => {
    expect(() => frontCodeKeys(['1st.label'])).toThrow(/front-coding/);
  });
});

describe('British English in the editor build', () => {
  const strings = new Map([
    ['a', 'Color'],
    ['b', 'Two colors in gray'],
    ['c', 'Centered'],
    ['d', 'Plain'],
    ['e', 'Background color: {color}'],
    ['f', 'Automatic · {color}'],
    ['g', '{behavior}'],
  ]);
  const source = britishDerivationSource(strings, '/x/strings.ts', 'en-GB.json');

  it('writes only the substitutions that change a string, and reproduces deriveEnGb', () => {
    const rules = JSON.parse(/const r=(\[.*?\]\]),/.exec(source)![1]) as string[][];
    expect(rules.map(([us]) => us)).toEqual(['centered', 'colors', 'color', 'gray']);
    const derived = runInNewContext(
      source
        .replace(/^import\{EDITOR_STRINGS as s\}from"[^"]*";/, '')
        .replace('export default', 'out='),
      { s: Object.fromEntries(strings) },
    );
    expect(derived).toEqual({
      a: 'Colour',
      b: 'Two colours in grey',
      c: 'Centred',
      e: 'Background colour: {color}',
    });
  });
});

describe('template whitespace', () => {
  const run = (code: string) => collapseTemplateWhitespace(code, 'probe.ts');

  it('collapses line-spanning runs in html text and tags, leaving one-line spacing alone', () => {
    const code = 'html`<div\n    class="a">\n      <b>x</b> <i>y</i>\n    ${v}\n  </div>`';
    expect(run(code)).toBe('html`<div class="a"> <b>x</b> <i>y</i> ${v} </div>`');
  });

  it('keeps quoted attribute values and no-break spaces as written', () => {
    const code = 'html`<p title="one\n  two" data-x=\'a\n b\'>\u00a0\n  z</p>`';
    expect(run(code)).toBe('html`<p title="one\n  two" data-x=\'a\n b\'>\u00a0 z</p>`');
  });

  it('carries attribute state across interpolations and leaves comments alone', () => {
    const code = 'html`<p class="${a}\n  b">\n<!-- x\n y -->\n</p>`';
    expect(run(code)).toBe('html`<p class="${a}\n  b"> <!-- x\n y --> </p>`');
  });

  it('tightens css around braces and semicolons and keeps a combinator as one space', () => {
    const code = "css`\n  .a\n  .b {\n    color: red;\n    content: 'x\n y';\n  }\n`";
    expect(run(code)).toBe("css`.a .b{color: red;content: 'x\n y';}`");
  });

  it('keeps a space beside a css interpolation unless a brace or semicolon is on its other side', () => {
    const known = 'const sheet = css`.b{}`; const w = 1; const x = 2; const y = 3; ';
    const code =
      known +
      'css`\n  ${sheet}\n  .a {\n    width: ${w}px;\n    padding: ${x}px\n      ${y}px;\n  }\n`';
    expect(run(code)).toBe(known + 'css`${sheet} .a{width: ${w}px;padding: ${x}px ${y}px;}`');
  });

  it('keeps a css string open across an interpolation inside it', () => {
    const code =
      "css`.a {\n  content: '${x}\n  y';\n  grid-template-areas:\n    'a b'\n    'c d';\n}`";
    expect(run('const x = 1; ' + code)).toBe(
      "const x = 1; css`.a{content: '${x}\n  y';grid-template-areas: 'a b' 'c d';}`",
    );
    // Unresolved, only the line breaks collapse after it.
    expect(run(code)).toBe("css`.a{content: '${x}\n  y';grid-template-areas: 'a b' 'c d';}`");
  });

  it('keeps a css comment as written, so an apostrophe in it opens no string', () => {
    const code = "css`\n  /* it's\n     kept */\n  .a {\n    color: red;\n  }\n`";
    expect(run(code)).toBe("css`/* it's\n     kept */ .a{color: red;}`");
  });

  it('collapses css alone when html is left as written', () => {
    const code = 'html`<p>\n  x</p>`; css`\n  .a {\n    color: red;\n  }\n`';
    expect(collapseTemplateWhitespace(code, 'probe.ts', { html: false })).toBe(
      'html`<p>\n  x</p>`; css`.a{color: red;}`',
    );
    expect(
      collapseTemplateWhitespace('html`<p>\n  x</p>`', 'probe.ts', { html: false }),
    ).toBeNull();
  });

  it('tightens one-line runs beside braces, semicolons and commas, but not every comma', () => {
    const known = 'const v = css`.v{}`; const n = 4; ';
    const code =
      known +
      'css`.a, .b { color: rgb(0, 0, 0) ; --c: 1px, 2px; } ' +
      '@media (min-width: 1px), print { .d { x: y } } ${v}, a; ${n}: 1, 2;' +
      '\n  .e,\n  .f {\n    --g: 1,\n      2;\n  }`';
    expect(run(code)).toBe(
      known +
        'css`.a, .b{color: rgb(0,0,0);--c: 1px, 2px;}' +
        '@media (min-width: 1px), print{.d{x: y}} ${v},a; ${n}: 1, 2;.e,.f{--g: 1, 2;}`',
    );
  });

  it('tightens a stylesheet whose only escapes are hex code points in strings', () => {
    expect(run("css`.x{} .a, .b { content: '\\\\200B, \\\\2026'; }`")).toBe(
      "css`.x{}.a,.b{content: '\\\\200B, \\\\2026';}`",
    );
  });

  it('reads an interpolation it can resolve, and stops at one it cannot', () => {
    const local = 'const A = css`--a: 1, 2;`; const N = 4; ';
    expect(run(`${local}const s = css\`.x{} .a { \${A} b: c, d; width: \${N}px ; }\`;`)).toBe(
      `${local}const s = css\`.x{}.a{ \${A} b: c,d;width: \${N}px;}\`;`,
    );
    // A fragment that opens a string leaves what follows inside it until another closes it.
    const quotes = 'const P = css`content: "x`; const Q = css`"`; ';
    expect(run(`${quotes}const s = css\`.x{} .a { \${P} A; B, C \${Q}; d: e, f; }\`;`)).toBe(
      `${quotes}const s = css\`.x{}.a{ \${P} A; B, C \${Q};d: e,f;}\`;`,
    );
    // An import from no file there is, and a fragment holding a comment, which the comment pass
    // turns into a space first.
    expect(run("import { A } from './a'; css`.x{} .a { ${A} b: c, d; }`")).toBe(
      "import { A } from './a'; css`.x{}.a{ ${A} b: c, d; }`",
    );
    const commented = 'const A = css`/* " ; */ --a: 1;`; ';
    expect(run(`${commented}css\`.x{} .a { \${A} b: c, d; }\``)).toBe(
      `${commented}css\`.x{}.a{ \${A} b: c, d; }\``,
    );
    // A declaration an unknown interpolation completes may hold a var(), so its commas stay.
    expect(run('css`.x{} .a { b: c, d ${x}; }`')).toBe('css`.x{}.a{b: c, d ${x}; }`');
    expect(run('const s = css`.x{} .a { ${unsafeCSS(v)} b: c, d; }`;')).toBe(
      'const s = css`.x{}.a{ ${unsafeCSS(v)} b: c, d; }`;',
    );
  });

  it('reads a fragment imported by name as it reads one of its own', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ccp-fragments-'));
    try {
      writeFileSync(
        join(dir, 'ink.ts'),
        'const share = 4;\n' +
          'export const INK = css`--a: ${share}%, 2;`;\n' +
          'export const NOTED = css`/* " */ --a: 1;`;\n' +
          'export const SHADOWED = css`--a: 1;`;\nconst f = (SHADOWED) => SHADOWED;\n',
      );
      const file = join(dir, 'sheet.ts');
      const at = (names: string, use: string) =>
        `import { ${names} } from './ink'; css\`.x{} .a { \${${use}} b: c, d; }\``;
      const tight = (names: string, use: string) =>
        `import { ${names} } from './ink'; css\`.x{}.a{ \${${use}} b: c,d;}\``;
      const loose = (names: string, use: string) =>
        `import { ${names} } from './ink'; css\`.x{}.a{ \${${use}} b: c, d; }\``;
      expect(collapseTemplateWhitespace(at('INK', 'INK'), file)).toBe(tight('INK', 'INK'));
      expect(collapseTemplateWhitespace(at('INK as Q', 'Q'), file)).toBe(tight('INK as Q', 'Q'));
      for (const name of ['NOTED', 'SHADOWED', 'MISSING']) {
        expect(collapseTemplateWhitespace(at(name, name), file)).toBe(loose(name, name));
      }
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  it('watches every file a collapse was read from, one behind another and a number alone', async () => {
    const root = fixtures();
    const dir = join(root, 'src');
    const at = (name: string) => join(dir, `${name}.ts`);
    writeFileSync(at('size'), 'export const SIZE = 4;');
    writeFileSync(at('deep'), 'export const DEEP = css`--a: 1;`;');
    writeFileSync(at('ink'), "import { DEEP } from './deep'; export const INK = css`${DEEP}`;");
    writeFileSync(
      at('sheet'),
      "import { INK } from './ink'; import { SIZE } from './size'; " +
        'export const s = css`.x{} .a { ${INK} b: c, d; width: ${SIZE}px ; }`;',
    );
    const plugins = [
      createBuildPlugins().find((plugin: Plugin) => plugin?.name === 'collapse-css-whitespace'),
      { name: 'ts', resolveId: (id: string) => (id.startsWith('./') ? at(id.slice(2)) : null) },
    ];
    const bundle = await rollup({ input: at('sheet'), plugins, treeshake: false });
    try {
      const { output } = await bundle.generate({ format: 'es' });
      expect(output[0].code).toContain('b: c,d;width: ${SIZE}px;}');
      const sheet = bundle.cache?.modules.find((module) => module.id === at('sheet'));
      expect([...(sheet?.transformDependencies ?? [])].sort()).toEqual(
        [at('deep'), at('ink'), at('size')].sort(),
      );
    } finally {
      await bundle.close();
    }
    // A watching build transforms a module again when one of those changes, and this is why.
    writeFileSync(at('deep'), 'export const DEEP = css`/* " */ --a: 1;`;');
    const read = readFileSync(at('sheet'), 'utf8');
    expect(collapseTemplateWhitespace(read, at('sheet'))).toContain('b: c, d;');
  });

  it('resolves a name only where the file binds it once, as Lit would read it', () => {
    // The module-level P is not the P the template reads: a parameter shadows it.
    const source =
      'const P = css`color: red;`; ' +
      'const make = (P) => css`.x{} .a { ${P} B, C; d: e, f; }`; ' +
      'out = make(css`content: "x`).cssText;';
    const evaluate = (code: string) =>
      runInNewContext(code, {
        css: (strings: TemplateStringsArray, ...values: Array<{ cssText: string } | number>) => ({
          cssText: strings.raw.reduce(
            (text, part, i) =>
              text +
              (i === 0
                ? ''
                : String(
                    typeof values[i - 1] === 'object'
                      ? (values[i - 1] as { cssText: string }).cssText
                      : values[i - 1],
                  )) +
              part,
            '',
          ),
        }),
        out: '',
      });
    const before = evaluate(source);
    expect(before).toContain('content: "x B, C; d: e, f;');
    // P is a parameter, so nothing after it is read as the module-level P; the string and the
    // declaration after it reach Lit as written.
    expect(evaluate(run(source) ?? source)).toContain('content: "x B, C; d: e, f;');
  });

  it("reads a comma's whole declaration, its nested semicolons included", () => {
    const code =
      'css`.x{} .a { --rv: a, b; color: if(style(--rv: a, b): green; else: var(--f, black)); }`';
    expect(run(code)).toBe(
      'css`.x{}.a{--rv: a, b;color: if(style(--rv: a, b): green; else: var(--f, black));}`',
    );
  });

  it('keeps escaped line breaks and escape-bound newlines intact after an unresolved interpolation', () => {
    // Decode a CSS double-quoted string token (CSS Syntax §4.3.5 / §4.3.7): escaped newlines are
    // discarded, hex escapes consume up to six hex digits plus one optional whitespace, and other
    // escapes yield the escaped character.
    const cssContentString = (cssText: string): string => {
      const start = cssText.indexOf('content: "');
      expect(start, cssText).toBeGreaterThan(-1);
      let i = start + 'content: "'.length;
      let out = '';
      while (i < cssText.length && cssText[i] !== '"') {
        if (cssText[i] === '\n' || cssText[i] === '\r' || cssText[i] === '\f') {
          throw new Error(`unescaped newline in CSS string: ${JSON.stringify(cssText)}`);
        }
        if (cssText[i] === '\\') {
          i++;
          if (cssText[i] === '\r' && cssText[i + 1] === '\n') {
            i += 2;
            continue;
          }
          if (cssText[i] === '\n' || cssText[i] === '\r' || cssText[i] === '\f') {
            i++;
            continue;
          }
          const hex = /^[0-9a-f]{1,6}/i.exec(cssText.slice(i));
          if (hex) {
            out += String.fromCodePoint(parseInt(hex[0], 16));
            i += hex[0].length;
            if (cssText[i] === '\r' && cssText[i + 1] === '\n') i += 2;
            else if (
              cssText[i] === ' ' ||
              cssText[i] === '\t' ||
              cssText[i] === '\n' ||
              cssText[i] === '\r' ||
              cssText[i] === '\f'
            ) {
              i++;
            }
            continue;
          }
        }
        out += cssText[i++];
      }
      expect(cssText[i], cssText).toBe('"');
      return out;
    };

    const evalCss = (code: string, P = css`content: "x`): string =>
      (runInNewContext(`(${code})`, { css })(P) as { cssText: string }).cssText;

    const cases: Array<{
      label: string;
      template: string;
      expected: string;
      P?: ReturnType<typeof css>;
    }> = [
      // Exact reproduction: P opens the string, consumer has a CSS escaped newline.
      { label: 'escaped LF', template: '.x{}\n  .a { ${P} A\\\\\nB"; }', expected: 'x AB' },
      {
        label: 'escaped LF + indent',
        template: '.x{}\n  .a { ${P} A\\\\\n  B"; }',
        expected: 'x A  B',
      },
      {
        label: 'escaped CRLF + indent',
        template: '.x{}\n  .a { ${P} A\\\\\r\n  B"; }',
        expected: 'x A  B',
      },
      // Next char is `}`, where tightAfter would drop spaces after the escaped newline.
      {
        label: 'escaped LF before brace',
        template: '.x{}\n  .a { ${P} A\\\\\n  }B"; }',
        expected: 'x A  }B',
      },
      // Unresolved P itself ends in a backslash.
      {
        label: 'P ends in backslash + LF',
        template: '.x{}\n  .a { ${P}\nB"; }',
        expected: 'xB',
        P: css`content: "x\\`,
      },
      {
        label: 'P ends in backslash + hex + LF',
        template: '.x{}\n  .a { ${P}41\n  B"; }',
        expected: 'xA  B',
        P: css`content: "x\\`,
      },
      // CSS hex escape consumes the newline right after it; following spaces are literal text.
      {
        label: 'CSS hex escape + LF + spaces',
        template: '.x{}\n  .a { ${P} \\\\41\n  B"; }',
        expected: 'x A  B',
      },
      // JS single-backslash LineContinuation removes `\` + newline before CSS sees the string.
      {
        label: 'JS line continuation',
        template: '.x{}\n  .a { ${P} A\\\nB"; }',
        expected: 'x AB',
      },
      // JS escapes that cook to `\` before a literal newline produce a CSS escaped newline.
      { label: 'JS \\x5c + LF', template: '.x{}\n  .a { ${P} A\\x5c\nB"; }', expected: 'x AB' },
      { label: 'JS \\u005c + LF', template: '.x{}\n  .a { ${P} A\\u005c\nB"; }', expected: 'x AB' },
      { label: 'JS \\u{5c} + LF', template: '.x{}\n  .a { ${P} A\\u{5c}\nB"; }', expected: 'x AB' },
      {
        label: 'JS \\u{0005c} + LF',
        template: '.x{}\n  .a { ${P} A\\u{0005c}\nB"; }',
        expected: 'x AB',
      },
      // JS escapes cooking to hex digits, CR, or a line continuation splitting a hex escape.
      {
        label: 'JS hex-digit escapes + LF + spaces',
        template: '.x{}\n  .a { ${P} \\\\\\x34\\x31\n  B"; }',
        expected: 'x A  B',
      },
      {
        label: 'P ends in backslash + JS hex-digit escape + LF',
        template: '.x{}\n  .a { ${P}\\x34\\x31\n  B"; }',
        expected: 'xA  B',
        P: css`content: "x\\`,
      },
      {
        label: 'JS line continuation inside CSS hex escape',
        template: '.x{}\n  .a { ${P} \\\\\\\n41\n  B"; }',
        expected: 'x A  B',
      },
      {
        label: 'JS \\r + raw LF as CSS CRLF escape',
        template: '.x{}\n  .a { ${P} A\\\\\\r\n  B"; }',
        expected: 'x A  B',
      },
      // Static templates whose raw escapes hide an open string or hex-escape trailing newline.
      {
        label: 'static escaped quote then escaped LF',
        template: '.x{}\n  .a { content: "a\\\\" b\\\\\n  c"; }',
        expected: 'a" b  c',
      },
      {
        label: 'static escaped quote then JS \\r + raw LF',
        template: '.x{}\n  .a { content: "a\\\\" b\\\\\\r\n  c"; }',
        expected: 'a" b  c',
      },
    ];

    for (const { label, template, expected, P } of cases) {
      const fnSource = `(P) => css\`${template}\``;
      const collapsed = run(fnSource);
      expect(collapsed, `${label} (transformed)`).not.toBeNull();
      const beforeCss = evalCss(fnSource, P);
      const afterCss = evalCss(collapsed!, P);
      expect(cssContentString(beforeCss), `${label} (before)`).toBe(expected);
      expect(cssContentString(afterCss), `${label} (after)`).toBe(expected);
    }

    // Static selector cases: JS escapes / line continuations forming a CSS hex escape before a
    // newline + descendant space must keep the newline so the descendant combinator survives.
    for (const [label, template] of [
      ['static selector JS hex escape', '.x{}\n  .a\\\\\\x34\\x31\n  b { color: red; }'],
      [
        'static selector line continuation in hex escape',
        '.x{}\n  .a\\\\\\\n41\n  b { color: red; }',
      ],
    ] as const) {
      const fnSource = `() => css\`${template}\``;
      const collapsed = run(fnSource);
      expect(collapsed, `${label} (transformed)`).not.toBeNull();
      const beforeCss = evalCss(fnSource);
      const afterCss = evalCss(collapsed!);
      expect(beforeCss, `${label} (before)`).toContain('.a\\41\n  b');
      expect(afterCss, `${label} (after)`).toContain('.a\\41\n  b');
    }

    // Imported fragment shape: earlier line break still collapses while the escaped newline stays.
    const imported = "import { P } from './p'; css`.x{}\n  .a { ${P} A\\\\\nB\";\n  d: e;\n}`";
    expect(run(imported)).toBe(
      "import { P } from './p'; css`.x{}.a { ${P} A\\\\\nB\";\n  d: e;\n}`",
    );
  });

  it('still collapses ordinary line breaks after an unresolved interpolation', () => {
    const code = "import { P } from './p'; css`.x{} .a { ${P};\n  color: red;\n}`";
    expect(run(code)).toBe("import { P } from './p'; css`.x{}.a{ ${P};color: red;}`");
    const spaced = "import { P } from './p'; css`.x{} .a { ${P} a\n  b; }`";
    expect(run(spaced)).toBe("import { P } from './p'; css`.x{}.a{ ${P} a b; }`");
  });

  it('leaves a declaration alone where an interpolation or a comment marker is in it', () => {
    // `${SLASH}*` is a comment only once Lit joins it, so its `;` ends nothing.
    const code =
      'const SLASH = css`/`; css`.x{} .a { --rv: a, b; color: ${SLASH}* ; */ ' +
      'if(style(--rv: a, b): var(--f, green); else: black); }`';
    expect(run(code)).toBe(
      'const SLASH = css`/`; css`.x{}.a{--rv: a, b;color: ${SLASH}* ; */ ' +
        'if(style(--rv: a, b): var(--f, green); else: black);}`',
    );
    // A NUL in the static text, which the browser reads as U+FFFD.
    const nul = 'css`.x{} .a { --rv: a, b; color: if(style(--rv: a, b): green; else: \u0000); }`';
    expect(run(nul)).toBe(
      'css`.x{}.a{--rv: a, b;color: if(style(--rv: a, b): green; else: \u0000);}`',
    );
    // A comment's own semicolon, where the comment pass has not run.
    expect(
      run('css`.x{} .a { color: /* ; */ if(style(--rv: a, b): var(--f, green); else: black); }`'),
    ).toBe('css`.x{}.a{color: /* ; */ if(style(--rv: a, b): var(--f, green); else: black);}`');
  });

  it('leaves alone every one-line run whose whitespace could still be read', () => {
    for (const [code, out] of [
      // A value fragment, perhaps interpolated into a custom property, and its ends.
      ['css` rgba(0, 0, 0, 0.5) `', 'css` rgba(0, 0, 0, 0.5) `'],
      // A var() fallback keeps its leading space, which `+var(` needs.
      [
        'css`.x{} .a { width: calc(10px +var(--x, 5px)); }`',
        'css`.x{}.a{width: calc(10px +var(--x, 5px));}`',
      ],
      // Inside parentheses and a custom property's value, a semicolon or brace ends nothing.
      [
        'css`.x{} .a { --bg: url(data:a;b,c), x; --o: { a: 1, b: 2 }; b: url(a;b, c); }`',
        'css`.x{}.a{--bg: url(data:a;b,c), x;--o: { a: 1, b: 2 };b: url(a;b, c);}`',
      ],
      // After an interpolation, which may have emitted a declaration, until the next one.
      ['css`.x{} .a { color: ${v} --f: 1, 2; }`', 'css`.x{}.a{color: ${v} --f: 1, 2; }`'],
      // Braces and brackets in a custom property's value, or in a value fragment, end nothing.
      [
        'css`.x{} .a { --o: foo { a: 1 } bar; --arr: [a; b, c]; }`',
        'css`.x{}.a{--o: foo { a: 1 } bar;--arr: [a; b, c];}`',
      ],
      ['css`{ a: 1, b: 2 }`', 'css`{ a: 1, b: 2 }`'],
      ['css`{ a: 1 } bar { b: 2, c: 3 }`', 'css`{ a: 1 } bar { b: 2, c: 3 }`'],
      // After an interpolation a brace may open a custom property's value.
      ['css`.x{} .a { ${p} { a: 1, b: 2 }; }`', 'css`.x{}.a{ ${p} { a: 1, b: 2 }; }`'],
      // A comment split by an interpolation stays a comment for the escape check.
      [
        "css`.x{} /* ${v} ' */ .a { \\\\2d-foo: 1, 2; }`",
        "css`.x{} /* ${v} ' */ .a { \\\\2d-foo: 1, 2; }`",
      ],
      // An interpolation may open a string or a parenthesis, so nothing after it is tightened.
      ['css`.x{} .a { ${p} A; B, C ${q}; }`', 'css`.x{}.a{ ${p} A; B, C ${q}; }`'],
      ['css`.x{} .a { color: rgb(1,\n ${v}, 3); }`', 'css`.x{}.a{color: rgb(1, ${v}, 3); }`'],
      // An unquoted url() is one token to its `)`, a `]` in it included.
      [
        'css`.x{} .a { b: url(data:x,a], d) , e; --v: url(data:,a]}) , r, g; }`',
        'css`.x{}.a{b: url(data:x,a], d) , e;--v: url(data:,a]}) , r, g;}`',
      ],
      // A quote in an unquoted url() opens no string, so a real string after it stays one.
      ['css`.x{} .a { b: url(x"y); c: "p, q"; }`', 'css`.x{}.a{b: url(x"y);c: "p, q";}`'],
      // A bracket closes only a bracket.
      ['css`.x{} .a { --v: f(] ; c, d); }`', 'css`.x{}.a{--v: f(] ; c, d);}`'],
      // A descriptor block, and a condition reading a custom property.
      [
        'css`.x{} @property --r { syntax: "*"; inherits: false; initial-value: a, b; } @container style(--r: a, b) { .a { b: c, d; } }`',
        'css`.x{}@property --r{ syntax: "*"; inherits: false; initial-value: a, b; }@container style(--r: a, b){.a{b: c,d;}}`',
      ],
      // A declaration with a pending substitution keeps its commas, wherever they stand.
      ['css`.x{} .a { b: rgb(0, 0, 0) var(--c); }`', 'css`.x{}.a{b: rgb(0, 0, 0) var(--c);}`'],
      [
        'css`.x{} .a { b: calc(1px +env(--c, 2px)), d; }`',
        'css`.x{}.a{b: calc(1px +env(--c, 2px)), d;}`',
      ],
      ['css`.x{} .a { b: attr(data-c, "d") , e; }`', 'css`.x{}.a{b: attr(data-c, "d") , e;}`'],
      // A template with an escape is collapsed only as before.
      [
        'css`.x{} .a\\, .b { content: "a\\"b, c"; }`',
        'css`.x{} .a\\, .b { content: "a\\"b, c"; }`',
      ],
    ]) {
      expect(run(code) ?? code, code).toBe(out);
    }
  });

  it('touches nothing outside html and css tagged templates', () => {
    expect(run('const a = `x\n  y`;')).toBeNull();
    expect(run('svg`<g>\n  </g>`; html`<p>x</p>`')).toBeNull();
  });
});

describe('the template whitespace gate', () => {
  const rules = (css: string) => {
    const found = whiteSpacePreRules([['probe.ts', `css\`${css}\``]]);
    return { classes: [...found.classes].sort(), elements: [...found.elements].sort() };
  };
  const PRE = { classes: new Set(['lines']), elements: new Set(['pre', 'textarea']) };
  const at = (code: string) =>
    preTextViolations(code, 'probe.ts', PRE).map(({ line, inside }) => [line, inside]);

  it('reads the subject of every rule that keeps whitespace, and no other', () => {
    expect(
      rules(`
        .a .lines, .b > .when:hover { white-space: pre-line; }
        .kept { white-space-collapse: preserve; }
        @supports (white-space: pre) { pre.code { white-space: pre-wrap !important; } }
        .x::before, .y:after { white-space: pre; }
        .nowrap { white-space: nowrap; }
        dd { white-space: break-spaces; }
      `),
    ).toEqual({
      classes: ['code', 'kept', 'lines', 'when'],
      elements: ['dd', 'listing', 'plaintext', 'pre', 'textarea', 'xmp'],
    });
  });

  it('refuses a rule whose subject names no class or element', () => {
    expect(() => rules(':host { white-space: pre; }')).toThrow(/names no class or element/);
    expect(() => rules('.a > * { white-space: pre-wrap; }')).toThrow(/names no class or element/);
  });

  it('finds a line break in static text inside such an element or its descendants', () => {
    expect(
      at(
        'html`<p>\n  <span class="x lines">\n    <b>a\n  b</b></span>\n</p><span class="lines">one line</span>`',
      ),
    ).toEqual([
      [2, '<span class="x lines">'],
      [3, '<span class="x lines">'],
    ]);
    expect(at('html`<textarea>\n</textarea><textarea .value=${v}\n  ></textarea>`')).toEqual([
      [1, '<textarea>'],
    ]);
    expect(at('html`<span class="lines">${text}</span>\n`')).toEqual([]);
  });

  it('finds the class or the style in a binding, through a variable of the file', () => {
    expect(at("html`<p class=${on ? 'lines' : ''}>\n</p>`")).toHaveLength(1);
    expect(
      at("const c = ['a', 'lines'].join(' ');\nhtml`<p class=\"a ${c}\">\n</p>`"),
    ).toHaveLength(1);
    expect(at("html`<p .className=${'lines'}>\n</p><p class=${'other'}>\n</p>`")).toHaveLength(1);
    expect(at('html`<p style="white-space: pre-wrap">\n</p><p style=${s}>\n</p>`')).toHaveLength(1);
    expect(at("html`<p style=${styleMap({ whiteSpace: 'pre' })}>\n</p>`")).toHaveLength(1);
  });

  it('reads a template interpolated inside such an element as wholly inside it', () => {
    expect(at('html`<span class="lines">${html`<b>\n</b>`}</span>`')).toHaveLength(1);
    const code =
      'function body() {\n  return html`<b>\n</b>`;\n}\nconst tail = html`<i>\n</i>`;\n' +
      'html`<span class="lines">${body()}${tail}</span>`;\nhtml`<p>${body()}</p>`';
    expect(at(code)).toEqual([
      [2, 'a template interpolated inside such an element'],
      [5, 'a template interpolated inside such an element'],
    ]);
  });

  it('follows declarations that reach each other, or themselves, once', () => {
    // A function that calls itself, and two declarations that name each other, the second
    // through an object key spelled as the first, as a draft seeded with a list once was.
    const code =
      'function rows(n) {\n  return n ? html`<b>\n</b>${rows(n - 1)}` : null;\n}\n' +
      'const list = () => draft;\nconst draft = { list: 1 };\n' +
      'html`<span class="lines">${rows(2)}${draft}</span>`';
    expect(at(code)).toEqual([[2, 'a template interpolated inside such an element']]);
  });

  it('holds the real stylesheets to the classes they set, and finds every editor and to-do template clean', () => {
    const real = sourceWhiteSpacePreRules();
    expect([[...real.classes].sort(), [...real.elements].sort()]).toEqual([
      [
        'date-value',
        'day',
        'grid-more',
        'lane-failed-dot',
        'lines',
        'month-date-month',
        'month-first',
        'now-next-words',
        'time-part',
        'todo-mark-room-month',
        'todo-notes',
        'toolbar-month-text',
      ],
      ['listing', 'plaintext', 'pre', 'textarea', 'xmp'],
    ]);
    const files = [join('src', 'todos'), join('src', 'rendering', 'editor')].flatMap(function list(
      directory: string,
    ): string[] {
      return readdirSync(directory, { withFileTypes: true }).flatMap((entry) =>
        entry.isDirectory()
          ? list(join(directory, entry.name))
          : entry.name.endsWith('.ts')
            ? [join(directory, entry.name)]
            : [],
      );
    });
    expect(files.length).toBeGreaterThan(100);
    expect(
      files.flatMap((file) => preTextViolations(readFileSync(file, 'utf8'), file, real)),
    ).toEqual([]);
  });

  it('fails the editor’s and the to-do file’s builds on such a break, and only collapses theirs', () => {
    const gated = (options: Record<string, boolean>) => {
      const plugin = (createBuildPlugins(options) as Plugin[]).find(
        (each) => each.name === 'collapse-template-whitespace',
      );
      if (!plugin) return undefined;
      (plugin.buildStart as () => void).call({});
      return (code: string, file: string) =>
        (plugin.transform as (code: string, id: string) => unknown).call(
          {},
          code,
          join(process.cwd(), file),
        );
    };
    const planted = 'html`<span class="lines">\n  ${note}\n</span>`';
    for (const [options, file] of [
      [{ todos: true }, 'src/todos/probe.ts'],
      [{ editor: true }, 'src/rendering/editor/probe.ts'],
    ] as const) {
      const transform = gated(options)!;
      expect(() => transform(planted, file)).toThrow(
        /probe\.ts:1:26: a line break in a template's static text inside <span class="lines">/,
      );
      expect(transform('html`<p>\n  x</p>`', file)).toEqual({ code: 'html`<p> x</p>`', map: null });
      expect(transform(planted, 'src/rendering/probe.ts')).toBeNull();
    }
    expect(gated({})).toBeUndefined();
    // The emitted files' own builds: the card's, zone.js's, dialogs.js's and year.js's collapse no html, the editor's and
    // todos.js's do.
    const named = (buildConfigs as Array<{ input: string; plugins: Plugin[] }>).map(
      ({ input, plugins }) => [
        input,
        plugins.some((plugin) => plugin?.name === 'collapse-template-whitespace'),
      ],
    );
    expect(named).toEqual([
      ['src/calendar-card-pro.ts', false],
      ['src/rendering/editor/index.ts', true],
      ['src/todos/index.ts', true],
      ['src/zone/index.ts', false],
      ['src/dialogs/index.ts', false],
      ['src/year/index.ts', false],
    ]);
  });
});
