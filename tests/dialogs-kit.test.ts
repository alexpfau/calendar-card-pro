/**
 * What the build holds `dialogs.js` to (`scripts/dialogs-kit.mjs`): the kit the card hands it is what
 * its dialogs import, no more and no less, and neither file holds a module of the other's.
 */

import { type Plugin, rollup } from 'rollup';
import { describe, expect, it } from 'vitest';

import {
  DIALOG_MODULES,
  dialogsStamp,
  installWithKit,
  litNames,
  readKit,
  withoutDialogs,
} from '../scripts/dialogs-kit.mjs';

const root = process.cwd();
/** Builds `dialogs.js` from an entry of a test's own, in place of `src/dialogs/index.ts`. */
async function build(entry: string, extra = '') {
  const id = `${root}/${DIALOG_MODULES[0]}`;
  const text = `${extra}export const STAMP = 's';\n${entry}`;
  const held: Plugin = {
    name: 'entry',
    load: (at) => (at === id ? text : 'export const own = 1;'),
  };
  const bundle = await rollup({
    input: id,
    onwarn: () => undefined,
    plugins: [installWithKit(), held],
  });
  const { output } = await bundle.generate({ format: 'es' });
  return output[0].code;
}
/** An entry that asks for everything the kit holds, but for some names. */
const asksForAll = (but: string[] = []) =>
  [...readKit()]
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
    ).rejects.toThrow(/lacks what a dialog uses: toString from lit/);
    await expect(
      build(`import * as Zone from '${zone}'; export const a = Zone.sameDay;`, all),
    ).rejects.toThrow(/lacks what a dialog uses: sameDay from .*zone\.ts/);
    await expect(
      build(`import * as Zone from '${zone}'; export const a = [Zone];`, all),
    ).rejects.toThrow(/lacks what a dialog uses: all of .*zone\.ts/);
  });

  it('holds nothing no dialog asks for', async () => {
    await expect(build('export const a = 1;', asksForAll(['svg', 'warn']))).rejects.toThrow(
      /holds what no dialog uses: svg, warn/,
    );
  });

  it('is of every name’s own module', () => {
    const kit = readKit();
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
  const id = `${root}/${DIALOG_MODULES[1]}`;
  const plugins: Plugin[] = [
    withoutDialogs() as Plugin,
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

it('the stamp is one for both files, and the version’s own', () => {
  expect(dialogsStamp('8.0.0')).toMatch(/^[0-9a-f]{12}$/);
  expect(dialogsStamp('8.0.0')).toBe(dialogsStamp('8.0.0'));
  expect(dialogsStamp('8.0.1')).not.toBe(dialogsStamp('8.0.0'));
});

it('Lit’s own short names are kept free', () => {
  expect(litNames()).toEqual(expect.arrayContaining(['_$AL', 'P', 'C', 'requestUpdate']));
});
