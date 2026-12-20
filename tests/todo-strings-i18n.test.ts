// @vitest-environment node
/**
 * `check:i18n`'s rules for the to-do strings (`scripts/check-i18n.mjs` › `checkTodoStrings`, spec
 * §19.5), run on the repository and on a copy with one violation planted at a time, so each rule
 * is shown able to fail.
 */

import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { checkTodoStrings } from '../scripts/check-i18n.mjs';

const ROOT = join(__dirname, '..');
const LANGUAGES = join(ROOT, 'src/translations/languages');
const TODOS = join(ROOT, 'src/translations/todos');
const WIRING = readFileSync(join(ROOT, 'src/translations/todos/registry.ts'), 'utf8');

/** The card's languages, as the gate reads them. */
function cardLanguages(edit?: (code: string, data: Record<string, unknown>) => void) {
  return new Map(
    readdirSync(LANGUAGES)
      .filter((file) => file.endsWith('.json'))
      .map((file) => {
        const data = JSON.parse(readFileSync(join(LANGUAGES, file), 'utf8'));
        const code = basename(file, '.json').toLowerCase();
        edit?.(code, data);
        return [code, { file, data }] as const;
      }),
  );
}

let copies: string[] = [];
afterEach(() => {
  for (const dir of copies) rmSync(dir, { recursive: true, force: true });
  copies = [];
});

/** A copy of the to-do strings with one change, and what the gate says about it. */
function run(
  change: (dir: string) => void = () => {},
  options: { wiring?: string; languages?: ReturnType<typeof cardLanguages> } = {},
): string[] {
  const dir = mkdtempSync(join(tmpdir(), 'todo-strings-'));
  copies.push(dir);
  // The strings alone: the registry beside them is read as `wiring`.
  cpSync(TODOS, dir, { recursive: true, filter: (from) => !from.endsWith('.ts') });
  change(dir);
  const found: string[] = [];
  checkTodoStrings(options.languages ?? cardLanguages(), {
    dir,
    wiring: options.wiring ?? WIRING,
    fail: (where: string, message: string) => found.push(`${where}: ${message}`),
  });
  return found;
}

const edit = (dir: string, file: string, apply: (data: Record<string, unknown>) => void) => {
  const path = join(dir, file);
  const data = JSON.parse(readFileSync(path, 'utf8'));
  apply(data);
  writeFileSync(path, JSON.stringify(data));
};

describe('the to-do strings', () => {
  it('pass on the repository, as a control', () => {
    expect(run()).toEqual([]);
  });

  it('need a file for every card language, and none for another', () => {
    expect(run((dir) => rmSync(join(dir, 'de.json')))).toEqual([
      expect.stringContaining('translations/todos/de.json: is missing'),
    ]);
    expect(run((dir) => writeFileSync(join(dir, 'xx.json'), '{}'))).toContain(
      'translations/todos/xx.json: names no card language in translations/languages/',
    );
  });

  it('need every file imported and registered by translations/todos/registry.ts', () => {
    const unimported = WIRING.replace("import de from './de.json';\n", '');
    expect(unimported).not.toBe(WIRING);
    expect(run(undefined, { wiring: unimported })).toContain(
      'src/translations/todos/registry.ts: never imports translations/todos/de.json',
    );
    expect(run(undefined, { wiring: WIRING.replace('  de: de,\n', '') })).toContain(
      "src/translations/todos/registry.ts: imports de.json but registers it under no 'de' key",
    );
  });

  it('hold exactly English’s keys, as text with its placeholders', () => {
    expect(run((dir) => edit(dir, 'fr.json', (data) => delete data.notSetUp))).toEqual([
      'translations/todos/fr.json: is missing `notSetUp`',
    ]);
    expect(run((dir) => edit(dir, 'fr.json', (data) => (data.extra = 'x')))).toEqual([
      'translations/todos/fr.json: has `extra`, which en.json does not',
    ]);
    expect(
      run((dir) => edit(dir, 'fr.json', (data) => (data.needsVersion = 'Home Assistant {versio}'))),
    ).toEqual([
      'translations/todos/fr.json: `needsVersion` has placeholders {versio}, not {version}',
    ]);
  });

  it('hold every plural form a language reaches, other always, and none it never does', () => {
    const plural = (dir: string, forms: Record<string, Record<string, string>>) => {
      for (const file of readdirSync(dir)) {
        const code = basename(file, '.json');
        edit(
          dir,
          file,
          (data) => (data.count = forms[code] ?? { one: '{count} item', other: '{count} items' }),
        );
      }
    };
    expect(run((dir) => plural(dir, {}))).toEqual(
      expect.arrayContaining([
        expect.stringContaining('translations/todos/pl.json: `count` needs its `few` form'),
        expect.stringContaining(
          'translations/todos/ja.json: `count` has a `one` form ja never reaches',
        ),
      ]),
    );
    expect(run((dir) => plural(dir, { en: { one: '{count} item' } }))).toContain(
      'translations/todos/en.json: `count` needs its `other` form',
    );
  });

  it('stay off the eager path: no to-do key in languages/', () => {
    const languages = cardLanguages((code, data) => {
      if (code === 'de') data.notSetUp = 'x';
    });
    expect(run(undefined, { languages })).toEqual([
      expect.stringContaining('languages/de.json: holds the to-do key `notSetUp`'),
    ]);
  });
});

describe('a passed time', () => {
  // A row's time line is a phrase, as every other line the card draws is, not a sentence: no
  // language ends it with a full stop (backlog item 865).
  it('ends without a full stop in every language', () => {
    const files = readdirSync(TODOS).filter((file) => file.endsWith('.json'));
    expect(files.length).toBeGreaterThan(30);
    const stopped = files.filter((file) => {
      const { timePassed } = JSON.parse(readFileSync(join(TODOS, file), 'utf8'));
      expect(timePassed).toContain('{when}');
      return /[.。]$/u.test(timePassed);
    });
    expect(stopped).toEqual([]);
  });
});
