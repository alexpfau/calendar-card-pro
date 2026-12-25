/**
 * What the build holds `dialogs.js` and `year.js` to (`scripts/file-kits.mjs`): the kit the card
 * hands each is what its modules import, no more and no less, and neither the card nor the file holds
 * a module of the other's. Shown on `dialogs.js`, whose kit is the larger; `year.js` goes through the
 * same functions.
 */

import { type Plugin, rollup } from 'rollup';
import { describe, expect, it } from 'vitest';

import {
  DIALOGS,
  YEAR,
  installWithKit,
  litNames,
  readKit,
  stampOf,
  withoutFile,
} from '../scripts/file-kits.mjs';

const root = process.cwd();
/** Builds `dialogs.js` from an entry of a test's own, in place of `src/dialogs/index.ts`. */
async function build(entry: string, extra = '') {
  const id = `${root}/${DIALOGS.modules[0]}`;
  const text = `${extra}export const STAMP = 's';\n${entry}`;
  const held: Plugin = {
    name: 'entry',
    load: (at) => (at === id ? text : 'export const own = 1;'),
  };
  const bundle = await rollup({
    input: id,
    onwarn: () => undefined,
    plugins: [installWithKit(DIALOGS), held],
  });
  const { output } = await bundle.generate({ format: 'es' });
  return output[0].code;
}
/** An entry that asks for everything the kit holds, but for some names. */
const asksForAll = (but: string[] = []) =>
  [...readKit(DIALOGS)]
    .filter(([name]) => !but.includes(name))
    .map(
      ([name, from], at) => `import { ${name} as _${at} } from '${from}'; globalThis.x = _${at};\n`,
    )
    .join('');

describe('the kit', () => {
  it('is handed to one function, and nothing is imported', async () => {
    const code = await build(
      'export const openDateFieldPicker = html;',
      asksForAll(['html']) + "import { html } from 'lit';\n",
    );
    expect(code).not.toMatch(/^import/m);
    const file = (await import(`data:text/javascript,${encodeURIComponent(code)}`)) as {
      STAMP: string;
      install(kit: Record<string, unknown>): Record<string, unknown>;
    };
    expect(file.STAMP).toBe('s');
    expect(file.install({ html: 'the card’s' })).toEqual({ openDateFieldPicker: 'the card’s' });
  });

  it('must hold what a dialog imports, by name or through its module', async () => {
    const zone = `${root}/src/utils/zone.ts`;
    const all = asksForAll();
    await expect(
      build("import { toString } from 'lit'; export const a = [toString];", all),
    ).rejects.toThrow(/lacks what dialogs\.js uses: toString from lit/);
    await expect(
      build(`import * as Zone from '${zone}'; export const a = Zone.sameDay;`, all),
    ).rejects.toThrow(/lacks what dialogs\.js uses: sameDay from .*zone\.ts/);
    await expect(
      build(`import * as Zone from '${zone}'; export const a = [Zone];`, all),
    ).rejects.toThrow(/lacks what dialogs\.js uses: all of .*zone\.ts/);
  });

  it('holds nothing no dialog asks for', async () => {
    await expect(build('export const a = 1;', asksForAll(['svg', 'warn']))).rejects.toThrow(
      /holds what dialogs\.js doesn't use: svg, warn/,
    );
  });

  it('is of every name’s own module', () => {
    const kit = readKit(DIALOGS);
    expect(kit.get('html')).toBe('lit');
    expect(kit.get('at')).toBe(`${root}/src/utils/zone.ts`);
    expect(kit.size).toBeGreaterThan(100);
  });
});

it('no module of the card is in the dialogs’ file', async () => {
  await expect(
    build(
      `import { own } from '${root}/src/utils/word-match.ts'; export const a = own;`,
      asksForAll(),
    ),
  ).rejects.toThrow(/dialogs\.js holds modules of the card: .*word-match\.ts/);
});

it('no module of the dialogs is in the card’s', async () => {
  const id = `${root}/${DIALOGS.modules[1]}`;
  const plugins: Plugin[] = [
    withoutFile(DIALOGS) as Plugin,
    {
      name: 'card',
      resolveId: (at) => at,
      load: (at) => (at === id ? 'export {};' : `import '${id}';`),
    },
  ];
  await expect(rollup({ input: 'card.js', plugins })).rejects.toThrow(
    /The card holds modules of dialogs\.js/,
  );
});

it.each([DIALOGS, YEAR])('the stamp of $file is its own, and the version’s', (file) => {
  expect(stampOf(file, '8.0.0')).toMatch(/^[0-9a-f]{12}$/);
  expect(stampOf(file, '8.0.0')).toBe(stampOf(file, '8.0.0'));
  expect(stampOf(file, '8.0.1')).not.toBe(stampOf(file, '8.0.0'));
  expect(stampOf(DIALOGS, '8.0.0')).not.toBe(stampOf(YEAR, '8.0.0'));
});

it('Lit’s own short names are kept free', () => {
  expect(litNames()).toEqual(expect.arrayContaining(['_$AL', 'P', 'C', 'requestUpdate']));
});
