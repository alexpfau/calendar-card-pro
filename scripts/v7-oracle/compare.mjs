#!/usr/bin/env node
/**
 * Compares a candidate reader with v7.3's frozen one, on the corpus and on cards of your own:
 *
 *   node scripts/v7-oracle/compare.mjs <candidate> [--gate] [--allow 2,35] [--cards <file>]…
 *     [--list] [--no-memory]
 *
 * The candidate is a module exporting `migrate`, `read` and, once it has them, `remember` and
 * `forget`; TypeScript is fine. Exits 1 on any difference no allowed changed default explains, and
 * 2 where it has nothing to compare.
 *
 * - `--gate` is the run a finished reader has to pass: the corpus and the generated cards, with
 *   nothing left unanswered and every allowed change happened.
 * - `--cards` compares the cards of a JSON or YAML file instead: a dashboard's configuration, whose
 *   cards are found inside stacks and pop-ups, or a list of `{ card, from }`. Nothing of them is
 *   written anywhere.
 * - `--list` names every card and option instead of one example a cause.
 * - `--no-memory` leaves out what a device remembers, most of an ordinary run.
 *
 * See `README.md` beside this file.
 */
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { build } from 'esbuild';
import { parse } from 'yaml';

import { compare, report } from './comparison.mjs';
import { cardsIn, readCorpus } from './corpus.mjs';
import { generatedCards } from './generated.mjs';

const root = resolve(fileURLToPath(import.meta.url), '../../..');

/** The candidate, bundled so that it may be TypeScript over `src/`. */
async function loadCandidate(file) {
  const folder = join(root, 'node_modules/.cache/v7-oracle');
  const outfile = join(folder, `candidate-${process.pid}.mjs`);
  mkdirSync(folder, { recursive: true });
  try {
    await build({
      entryPoints: [resolve(file)],
      outfile,
      bundle: true,
      format: 'esm',
      platform: 'node',
      target: 'es2022',
      tsconfig: join(root, 'tsconfig.json'),
      nodePaths: [join(root, 'node_modules')],
      logLevel: 'error',
    });
    const module = await import(pathToFileURL(outfile).href);
    return module.default ?? module;
  } finally {
    rmSync(outfile, { force: true });
  }
}

/** The cards of a file: a list of them with their places, or a dashboard to look through. */
function readCards(file) {
  const value = parse(readFileSync(file, 'utf8'), { uniqueKeys: false, logLevel: 'silent' });
  const listed = Array.isArray(value) && value.some((each) => each?.card ?? each?.c);
  const cards = listed
    ? value
        .filter((each) => !each.fragment)
        .map((each, at) => ({
          card: each.card ?? each.c,
          from: [each.from ?? each.f ?? `${file}, card ${at + 1}`].flat(),
        }))
    : cardsIn(value).map(({ card, path }) => ({ card, from: [`${file}${path}`] }));
  const odd = cards.find(({ card }) => typeof card !== 'object' || card === null);
  if (cards.length === 0 || odd) {
    console.error(odd ? `${odd.from[0]} is no card.` : `${file} holds no card of ours.`);
    process.exit(2);
  }
  return cards;
}

const args = process.argv.slice(2);
const values = (flag) => args.filter((_, at) => args[at - 1] === flag);
const file = args.find(
  (arg, at) => !arg.startsWith('--') && !args[at - 1]?.match(/^--(allow|cards)$/),
);
if (!file) {
  console.error('Name a candidate module. See scripts/v7-oracle/README.md.');
  process.exit(2);
}
const candidate = await loadCandidate(file);
const files = values('--cards');
const strict = args.includes('--gate');
const own = files.flatMap(readCards);
const cards = files.length > 0 ? own : [...readCorpus(), ...(strict ? generatedCards() : [])];
// A reader warns about what it reads, and this reads thousands of cards.
for (const level of ['log', 'info', 'debug', 'warn', 'error']) {
  if (level !== 'log') console[level] = () => {};
}
const allow = values('--allow').flatMap((list) => list.split(','));
const memory = !args.includes('--no-memory');
const result = compare(candidate, cards, { allow, strict, memory });
const what = files.length > 0 ? `a sample, ${files.join(', ')}` : 'the corpus';
const added = strict && files.length === 0 ? ' and the generated cards' : '';
const run = !strict
  ? 'An ordinary run'
  : files.length > 0
    ? 'Not the gate run, but as strict'
    : 'The gate run';
console.log(`${run}: ${what}${added}`);
console.log(report(result, cards, { list: args.includes('--list') }));
if (result.differences.length > 0) process.exitCode = 1;
if (result.compared === 0) process.exitCode = 2;
