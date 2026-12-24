#!/usr/bin/env node
/**
 * Freezes v7.3's configuration reader as a test fixture, from any commit since v7.2.0-beta.2:
 *
 *   node scripts/v7-oracle/freeze.mjs <commit, branch or tag> [--list]
 *   node scripts/v7-oracle/freeze.mjs --check
 *
 * It bundles `reader-entry.mjs` over that commit's own `src/` into
 * `tests/fixtures/v7-oracle/reader.mjs`, one file that imports nothing, and holds it to that
 * commit's own card before it writes anything. Then it says for which cards of the corpus the
 * answers changed against the fixture it replaces, and exits 1 where any did, so that a changed
 * answer is always read. The fixture is written either way. Needs `node_modules` and git, no
 * registry.
 *
 * `--check` builds the fixture again from the commit it names and compares the two, writing
 * nothing. See `README.md` beside this file.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

import { build, version as esbuildVersion } from 'esbuild';

import { readCorpus } from './corpus.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const entry = join(here, 'reader-entry.mjs');
const fixture = join(root, 'tests/fixtures/v7-oracle/reader.mjs');
const digest = (text) => createHash('sha256').update(text).digest('hex');
const git = (...args) =>
  execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 }).trim();

/** A commit's `src/` in a folder of its own, with this tree's `node_modules`. */
function checkout(commit) {
  // Its real path: under a linked one, as macOS's temporary folder is, esbuild takes each module
  // twice, once by either name.
  const folder = realpathSync(mkdtempSync(join(tmpdir(), 'v7-oracle-')));
  const archive = execFileSync('git', ['archive', commit, 'src', 'tsconfig.json'], {
    cwd: root,
    maxBuffer: 1 << 28,
  });
  execFileSync('tar', ['-x', '-C', folder], { input: archive });
  symlinkSync(join(root, 'node_modules'), join(folder, 'node_modules'));
  return folder;
}

/**
 * The commit's modules under `v7:`, and a logger that says nothing: a reader only answers. None is
 * kept for what it does on loading, so a function taken from a large module, as the Day List's is,
 * doesn't bring that module's own imports, every date locale among them.
 */
const frozenModules = (folder, sideEffects = false) => ({
  name: 'v7-modules',
  setup(plugin) {
    plugin.onResolve({ filter: /^v7:/ }, ({ path }) => ({
      path: join(folder, 'src', `${path.slice(3)}.ts`),
      sideEffects,
    }));
    plugin.onResolve({ filter: /^/ }, async ({ path, pluginData, ...from }) => {
      if (sideEffects || pluginData === 'resolved' || from.kind === 'entry-point') return undefined;
      const found = await plugin.resolve(path, { ...from, pluginData: 'resolved' });
      return { ...found, sideEffects };
    });
    plugin.onLoad({ filter: /\/src\/utils\/logger\.ts$/ }, ({ path }) => ({
      contents: [...readFileSync(path, 'utf8').matchAll(/^export function (\w+)/gm)]
        .map(([, name]) => `export function ${name}() {}`)
        .join('\n'),
      loader: 'ts',
    }));
  },
});

/** The reader's code, the same bytes for the same commit, entry and esbuild. */
async function bundle(folder) {
  const result = await build({
    stdin: { contents: readFileSync(entry, 'utf8'), sourcefile: 'reader-entry.mjs', loader: 'js' },
    absWorkingDir: folder,
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'neutral',
    mainFields: ['module', 'main'],
    target: 'es2022',
    charset: 'utf8',
    legalComments: 'none',
    plugins: [frozenModules(folder)],
    // A name the commit doesn't export would otherwise be `undefined` until a card needs it.
    logOverride: { 'import-is-undefined': 'error' },
    logLevel: 'silent',
  }).catch(({ errors }) => {
    throw new Error(
      `The reader can't be built from this commit, so nothing was written. It needs every module\n` +
        `and name reader-entry.mjs imports, which v7.2.0-beta.2 is the first release to have:\n` +
        errors
          .slice(0, 5)
          .map(({ text }) => `  ${text}`)
          .join('\n'),
    );
  });
  return result.outputFiles[0].text;
}

const header = (commit, body) => `/**
 * v7.3's configuration reader, frozen: what every card up to version 7 draws. Generated from the
 * commit below by scripts/v7-oracle/freeze.mjs, which its README explains. Never edit it.
 *
 * @commit ${commit}
 * @entry ${digest(readFileSync(entry, 'utf8'))}
 * @body ${digest(body)}
 * @esbuild ${esbuildVersion}
 */
`;

/** The commit's own card, in a DOM of its own, to hold the reader to. */
async function loadCard(folder) {
  const { Window } = await import('happy-dom');
  const window = new Window({ url: 'http://localhost/lovelace/0' });
  for (const key of Object.getOwnPropertyNames(window)) {
    if (key in globalThis || key.startsWith('_')) continue;
    Object.defineProperty(globalThis, key, { get: () => window[key], configurable: true });
  }
  const file = join(folder, 'card.mjs');
  await build({
    entryPoints: [join(folder, 'src/calendar-card-pro.ts')],
    absWorkingDir: folder,
    outfile: file,
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    plugins: [frozenModules(folder, true)],
    logLevel: 'error',
  });
  await import(pathToFileURL(file).href);
  return window;
}

/** Where the reader and the card of its commit part, over the corpus. */
async function heldToTheCard(reader, folder, cards) {
  const window = await loadCard(folder);
  const parted = [];
  // Through JSON, as `undefined` and an absent key are the same to the card.
  const plain = (value) => JSON.parse(JSON.stringify(value ?? null));
  const make = (config, frame) => {
    const card = window.document.createElement('calendar-card-pro-dev');
    if (frame) card.overlayFrame = frame;
    card.setConfig(config);
    return card;
  };
  let held = 0;
  for (const { card: raw, from } of cards) {
    if (reader.read(raw).newer) continue;
    const ours = reader.configure(raw);
    const theirs = make(raw);
    const check = (what, a, b) => {
      if (!isDeepStrictEqual(plain(a), plain(b))) parted.push(`${what}: ${from[0]}`);
    };
    check('the configuration', ours.merged, theirs.config);
    check('the to-do setup', ours.todos, theirs._todoSetup);
    check('the switcher', reader.read(raw).card.switcher, theirs._switcherEntries);
    const reads = reader.remembers(ours);
    check('the device memory it reads', reads, {
      view: theirs._wantsViewSwitcher,
      legend: theirs._wantsLegend,
      only: theirs._wantsOnly,
      todos: theirs._todoSetup.kind !== 'none',
    });
    let opened;
    theirs._showDialog = (_tag, params) => (opened = params);
    theirs._openOverlay();
    const { config, frame } = reader.fullSize(ours);
    check('the full-size configuration', config, opened.config);
    check('the full-size to-do setup', frame.todos?.setup, opened.todos?.setup);
    if (!reader.read(raw).full.newer) {
      const large = make(opened.config, { ...opened, close() {} });
      const own = reader.configure(config, frame);
      check('the full-size card', own.merged, large.config);
      check('the full-size card, its to-dos', own.todos, large._todoSetup);
    }
    held++;
  }
  return { held, parted };
}

const load = (file) => import(`${pathToFileURL(file).href}?${Date.now()}`);

/**
 * What differs between two readers' answers, each first difference of a card with the cards it is
 * the first of.
 */
function changedAnswers(before, after, cards) {
  const open = (value) => typeof value === 'object' && value !== null;
  const first = (a, b, path = '') => {
    if (isDeepStrictEqual(a, b)) return undefined;
    if (!open(a) || !open(b)) return `${path}: ${JSON.stringify(a)} -> ${JSON.stringify(b)}`;
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const found = first(a[key], b[key], path ? `${path}.${key}` : key);
      if (found) return found;
    }
    return `${path}: the same members, another shape`;
  };
  // The key a device's choices are kept under is an answer too: a moved one loses them.
  const answers = (reader, raw) => ({
    ...reader.read(raw),
    key: reader.fingerprint(reader.migrate(raw).config),
  });
  const changed = new Map();
  for (const each of cards) {
    const found = first(answers(before, each.card), answers(after, each.card))?.slice(0, 200);
    if (found) changed.set(found, [...(changed.get(found) ?? []), each]);
  }
  return [...changed].sort(([, a], [, b]) => b.length - a.length);
}

async function main([ref, flag]) {
  if (!ref) throw new Error('Name a commit, branch or tag to freeze, or --check.');
  const old = existsSync(fixture) ? readFileSync(fixture, 'utf8') : undefined;
  const check = ref === '--check';
  const commit = check
    ? /^ \* @commit (\w+)$/m.exec(old)[1]
    : git('rev-parse', '--verify', '--end-of-options', `${ref}^{commit}`);
  const folder = checkout(commit);
  try {
    const body = await bundle(folder);
    const text = header(commit, body) + body;
    if (check) {
      console.log(text === old ? `The fixture is what ${commit} builds.` : 'The fixture differs.');
      if (text !== old) process.exitCode = 1;
      return;
    }
    const cards = readCorpus();
    const draft = join(folder, 'reader.mjs');
    writeFileSync(draft, text);
    const reader = await load(draft);
    // The previous fixture's answers first, before a DOM is there for either to see.
    const changed = old && changedAnswers(await load(fixture), reader, cards);
    const { held, parted } = await heldToTheCard(reader, folder, cards);
    if (parted.length > 0) {
      const lines = parted.slice(0, 20).map((line) => `  ${line}`);
      throw new Error(
        `The reader and the card of ${commit} part on ${parted.length} counts, so nothing was\n` +
          `written. reader-entry.mjs has to follow what setConfig does there:\n${lines.join('\n')}`,
      );
    }
    writeFileSync(fixture, text);
    console.log(`Froze ${commit}. tests/v7-oracle.test.ts names the commit too: change it there.`);
    console.log(`Held to that commit's own card on ${held} cards, on the dashboard and full size.`);
    if (!changed) return console.log('There was no fixture before, so nothing to compare.');
    const count = changed.reduce((sum, [, each]) => sum + each.length, 0);
    console.log(`Its answers changed for ${count} of ${cards.length} corpus cards.`);
    for (const [what, each] of changed) {
      console.log(`\n${each.length} cards, first in ${what}`);
      const named = flag === '--list' ? each : each.slice(0, 5);
      for (const { card, from } of named) console.log(`  ${from[0]}: ${JSON.stringify(card)}`);
      if (named.length < each.length) {
        console.log(`  and ${each.length - named.length} more, which --list names`);
      }
    }
    if (count > 0) process.exitCode = 1;
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

await main(process.argv.slice(2)).catch((error) => {
  console.error(error.message);
  process.exitCode = 2;
});
// The card's timers would keep the process open; a pipe still takes all that was written first.
process.stdout.write('', () => process.exit());
