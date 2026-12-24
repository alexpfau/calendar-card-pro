/**
 * Records every configuration the unit tests hand the card, the editor or the reader, for the
 * corpus (`corpus.mjs`):
 *
 *   HARVEST=<folder> npx vitest run --config scripts/v7-oracle/harvest.config.mjs
 *
 * It runs the suite as it is, once, under UTC, with one line added to three functions, and leaves
 * out the files that walk a generated corpus of their own or read a built bundle.
 */
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import base from '../../vitest.config.mjs';

const root = resolve(fileURLToPath(import.meta.url), '../../..');

/** Each function that takes a configuration, and the parameter it takes it by. */
const TAKERS = [
  ['src/config/config.ts', /export function readProfileConfig\([\s\S]*?\} \{\n/, 'raw'],
  ['src/calendar-card-pro.ts', /\n {2}setConfig\(config: [^)]*\): void \{\n/, 'config'],
  ['src/rendering/editor/element.ts', /\n {2}setConfig\(config: [^)]*\): void \{\n/, 'config'],
];

const record = {
  name: 'v7-oracle-harvest',
  enforce: 'pre',
  transform(code, id) {
    const taker = TAKERS.find(([file]) => id.split('?')[0].endsWith(`/${file}`));
    if (!taker) return undefined;
    const [file, start, parameter] = taker;
    if (!start.test(code)) throw new Error(`${file} takes its configuration another way now.`);
    return code.replace(start, (text) => `${text}globalThis.__harvest?.(${parameter});\n`);
  },
};

const [unit] = base.test.projects;
export default {
  ...base,
  root,
  plugins: [record],
  test: {
    ...base.test,
    setupFiles: [...base.test.setupFiles, join('scripts/v7-oracle/harvest-setup.mjs')],
    projects: [
      {
        ...unit,
        test: {
          ...unit.test,
          exclude: [
            ...unit.test.exclude,
            'tests/editor-{reachability,warm-up-corpus,field-index}-*',
            'tests/editor-workspace.test.ts',
            'tests/todo-dock-month*',
            'tests/{compact-payloads,css-comment}*',
            'tests/*bundle*',
          ],
        },
      },
    ],
  },
};
