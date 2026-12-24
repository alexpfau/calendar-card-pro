#!/usr/bin/env node
/**
 * The corpus: every card the docs print and the unit tests configure, each once, with where it
 * came from (`tests/fixtures/v7-oracle/cards.json.gz`).
 *
 *   node scripts/v7-oracle/corpus.mjs --docs <ref> [--docs <ref> …] [--tests <folder>]
 *
 * writes it anew: each ref's `docs/` and README, a whole card as it stands and an option example on
 * a card of one calendar, then what `harvest.config.mjs` recorded into the folder. With no
 * arguments it says what the corpus holds. Compressed, since nobody reads 2,900 generated cards in
 * a diff; `--print` writes it out as JSON, for `jq` or a search.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';

import { parse } from 'yaml';

const root = resolve(fileURLToPath(import.meta.url), '../../..');
const file = join(root, 'tests/fixtures/v7-oracle/cards.json.gz');
const TYPE = 'custom:calendar-card-pro';
const isBlock = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Every card in a parsed YAML or JSON value, inside stacks, containers and pop-ups too. */
export function cardsIn(value, path = '') {
  if (Array.isArray(value)) return value.flatMap((each, at) => cardsIn(each, `${path}[${at}]`));
  if (!isBlock(value)) return [];
  if (typeof value.type === 'string' && value.type.startsWith(TYPE)) return [{ card: value, path }];
  return Object.entries(value).flatMap(([key, each]) => cardsIn(each, `${path}.${key}`));
}

/** An option example that is no card's: a dashboard, a resource, an action or an automation. */
const NOT_OPTIONS = ['resources', 'url', 'action', 'entity', 'views', 'automation'];

/** The cards a commit's docs and README print. */
export function docsCards(ref) {
  const git = (...args) =>
    execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 });
  const pages = git('ls-tree', '-r', '--name-only', ref, '--', 'docs', 'README.md')
    .split('\n')
    .filter((page) => page.endsWith('.md') && !page.includes('/development/'));
  const found = [];
  for (const page of pages) {
    const text = git('show', `${ref}:${page}`);
    for (const [, indent, body] of text.matchAll(/^( *)```ya?ml[^\n]*\n([\s\S]*?)^\1```/gm)) {
      const lines = body.split('\n').map((line) => line.replace(new RegExp(`^${indent}`), ''));
      let value;
      try {
        value = parse(lines.join('\n'), { uniqueKeys: false, logLevel: 'silent' });
      } catch {
        continue;
      }
      const from = `${page}@${ref}`;
      const whole = cardsIn(value);
      if (whole.length > 0) found.push(...whole.map(({ card }) => ({ card, from })));
      else if (isBlock(value) && !NOT_OPTIONS.some((key) => key in value)) {
        const sourced = ['entities', 'profiles', 'todo_lists'].some((key) => key in value);
        const card = sourced ? value : { entities: ['calendar.anna'], ...value };
        found.push({ card, from: `${from} (example)` });
      }
    }
  }
  return found;
}

/**
 * The cards the unit tests configure, as `harvest.config.mjs` recorded them. Left out: a
 * configuration already merged over the defaults, which nobody writes, and one with no calendar
 * and no list, which draws nothing.
 */
function testCards(folder) {
  const found = [];
  for (const name of readdirSync(folder).sort()) {
    if (!name.endsWith('.jsonl')) continue;
    for (const line of readFileSync(join(folder, name), 'utf8').split('\n')) {
      if (line === '') continue;
      const { test, card } = JSON.parse(line);
      if (Object.keys(card).length > 60 || '_profiles' in card) continue;
      const sources = [card.entities, card.profiles, card.todo_lists];
      if (!sources.some((each) => (Array.isArray(each) || typeof each === 'string') && each.length))
        continue;
      found.push({ card, from: `tests/${test}` });
    }
  }
  return found;
}

/** Each card once, without its `type`, in an order that does not depend on who ran first. */
function merge(found) {
  const cards = new Map();
  for (const { card, from } of found) {
    const key = JSON.stringify({ ...card, type: undefined });
    if (!cards.has(key)) cards.set(key, new Set());
    cards.get(key).add(from);
  }
  return [...cards]
    .map(([key, from]) => ({ card: JSON.parse(key), from: [...from].sort() }))
    .sort((a, b) => {
      const [x, y] = [a, b].map((each) => each.from[0] + JSON.stringify(each.card));
      return x < y ? -1 : x > y ? 1 : 0;
    });
}

/** Packed: the names of the sources once, and each card with their places. */
function pack(cards) {
  const sources = [...new Set(cards.flatMap(({ from }) => from))].sort();
  const place = new Map(sources.map((source, at) => [source, at]));
  const lines = cards.map(({ card, from }) =>
    JSON.stringify([card, ...from.map((each) => place.get(each))]),
  );
  return `{"sources":${JSON.stringify(sources)},\n"cards":[\n${lines.join(',\n')}\n]}\n`;
}

/** The corpus: each card as Home Assistant hands it over, with every place it came from. */
export function readCorpus() {
  const { sources, cards } = JSON.parse(gunzipSync(readFileSync(file)).toString('utf8'));
  return cards.map(([card, ...from]) => ({
    card: { type: TYPE, ...card },
    from: from.map((at) => sources[at]),
  }));
}

/** What a source is counted as: a kind of docs example at a commit, or the unit tests. */
const kindOf = (source) => {
  if (source.startsWith('tests/')) return 'configured by a unit test';
  const ref = source.split('@')[1].split(' ')[0];
  return `${source.endsWith('(example)') ? 'option examples' : 'whole cards'}, ${ref}`;
};

/**
 * How many cards of the corpus each kind of source holds. `tests/v7-oracle.test.ts` pins them, so
 * that no source leaves the corpus unnoticed.
 *
 * @returns The counts, by kind
 */
export function countSources() {
  const counts = {};
  for (const { from } of readCorpus()) {
    for (const kind of new Set(from.map(kindOf))) counts[kind] = (counts[kind] ?? 0) + 1;
  }
  return counts;
}

function main(args) {
  if (args[0] === '--print') {
    process.stdout.write(gunzipSync(readFileSync(file)));
    return;
  }
  const values = (flag) => args.filter((_, at) => args[at - 1] === flag);
  const refs = values('--docs');
  if (refs.length > 0) {
    const cards = merge([...refs.flatMap(docsCards), ...values('--tests').flatMap(testCards)]);
    // The time and the system stay out of the header, so the same cards are the same file.
    writeFileSync(file, gzipSync(pack(cards), { level: 9 }));
  }
  if (!existsSync(file)) throw new Error('There is no corpus yet. Name the docs to take: --docs.');
  const size = readFileSync(file);
  console.log(
    `${readCorpus().length} cards, ${size.length} bytes (${gunzipSync(size).length} uncompressed)`,
  );
  for (const [kind, count] of Object.entries(countSources()).sort()) {
    console.log(`  ${count} ${kind}`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main(process.argv.slice(2));
