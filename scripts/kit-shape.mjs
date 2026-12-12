#!/usr/bin/env node
/**
 * Reads the kit's contract of an earlier commit with the reader in this tree, so a change of
 * toolchain can be told from a change of contract (backlog item 677).
 *
 * `tests/todos-bundle.test.ts` records the hash of the contract `src/todos/kit.ts` promises, per
 * kit version, and never changes a hash once it is written. The hash is the reader's: it moves
 * with TypeScript, or with `tests/helpers/kit-shape.ts`, as well as with the contract. Where a
 * change of either moves it, this reads the contract at a base commit the same way, so the two
 * hashes are comparable. The same hash means the toolchain moved and the contract did not, and the
 * new hash is appended to the version's entry as one more reading; a different one lists the
 * declarations that differ, and the contract changed, which is a new kit version.
 *
 * Run with `node scripts/kit-shape.mjs [<base>]`: a commit, branch or tag. With none, it prints
 * this tree's hash alone. Exits 1 where the base reads differently. `--check-history <base>`
 * checks the recorded readings against the base without loading or running code from it.
 */

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { build } from 'esbuild';
import ts from 'typescript';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const recordsPath = 'tests/todos-bundle.test.ts';

/** Read the literal history table, never evaluate the source that contains it. */
function recordedShapes(text) {
  const file = ts.createSourceFile(recordsPath, text, ts.ScriptTarget.Latest);
  const table = file.statements
    .filter(ts.isVariableStatement)
    .flatMap((statement) => [...statement.declarationList.declarations])
    .find(
      (declaration) => ts.isIdentifier(declaration.name) && declaration.name.text === 'KIT_SHAPES',
    )?.initializer;
  if (!table || !ts.isObjectLiteralExpression(table))
    throw new Error(`Missing literal KIT_SHAPES in ${recordsPath}`);
  const entries = new Map();
  for (const entry of table.properties) {
    if (!ts.isPropertyAssignment(entry) || !ts.isNumericLiteral(entry.name))
      throw new Error('KIT_SHAPES versions must be numeric literals');
    const version = Number(entry.name.text);
    const hashes = ts.isArrayLiteralExpression(entry.initializer)
      ? entry.initializer.elements
      : [entry.initializer];
    if (
      entries.has(version) ||
      !hashes.length ||
      hashes.some((hash) => !ts.isStringLiteral(hash) || !/^[0-9a-f]{16}$/.test(hash.text))
    )
      throw new Error(`Invalid KIT_SHAPES entry for version ${version}`);
    entries.set(
      version,
      hashes.map((hash) => hash.text),
    );
  }
  return entries;
}

/** A base's recorded readings must be an unchanged prefix of each entry in this checkout. */
function checkHistory(ref) {
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  const commit = git('rev-parse', '--verify', '--end-of-options', `${ref}^{commit}`);
  const current = recordedShapes(readFileSync(join(root, recordsPath), 'utf8'));
  if (!git('ls-tree', '--name-only', commit, '--', recordsPath)) {
    console.log(`No kit history at ${commit}; the checked-out kit history is new.`);
    return;
  }
  const base = recordedShapes(git('show', `${commit}:${recordsPath}`));
  for (const [version, hashes] of base) {
    if (hashes.some((hash, at) => current.get(version)?.[at] !== hash))
      throw new Error(
        `KIT_SHAPES version ${version} rewrites readings from ${commit}; only append.`,
      );
  }
  console.log(`KIT_SHAPES preserves every reading from ${commit}.`);
}

/**
 * Bundles the reader and returns it, TypeScript left as the repository's own.
 *
 * @returns The reader's `kitContract` and `kitShape`
 */
async function loadReader() {
  const result = await build({
    entryPoints: [join(root, 'tests/helpers/kit-shape.ts')],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    target: 'es2022',
    external: ['typescript'],
    logLevel: 'silent',
  });
  // Beside the repository's modules, so that `typescript` resolves from its own `node_modules`.
  const cache = join(root, 'node_modules/.cache/kit-shape');
  mkdirSync(cache, { recursive: true });
  const file = join(cache, `reader-${process.pid}.mjs`);
  writeFileSync(file, result.outputFiles[0].text);
  try {
    return await import(pathToFileURL(file).href);
  } finally {
    rmSync(file, { force: true });
  }
}

/**
 * Extracts the sources of a commit into a folder of its own, with this tree's `node_modules`.
 *
 * @param ref - The commit, branch or tag
 * @returns The folder
 */
function checkout(ref) {
  const archive = execFileSync('git', ['archive', ref, 'src', 'tsconfig.json'], {
    cwd: root,
    maxBuffer: 1 << 28,
  });
  const folder = mkdtempSync(join(tmpdir(), 'kit-shape-'));
  try {
    execFileSync('tar', ['-x', '-C', folder], { input: archive });
    symlinkSync(join(root, 'node_modules'), join(folder, 'node_modules'));
  } catch (error) {
    rmSync(folder, { recursive: true, force: true });
    throw error;
  }
  return folder;
}

const digest = (text) => createHash('sha256').update(text).digest('hex').slice(0, 16);

async function compare(base) {
  const reader = await loadReader();
  const here = reader.kitShape(root);
  console.log(`this tree  ${here}`);
  if (!base) return;
  let folder;
  try {
    folder = checkout(base);
    const there = reader.kitShape(folder);
    console.log(`${base}  ${there}`);
    if (there === here) {
      console.log(
        'The same contract under this reader. If the recorded hash moved, append\n' +
          `'${here}' to its entry in KIT_SHAPES in tests/todos-bundle.test.ts.`,
      );
    } else {
      const ours = new Map(reader.kitContract(root));
      const theirs = new Map(reader.kitContract(folder));
      console.log('A different contract. The declarations that differ:');
      for (const key of [...new Set([...ours.keys(), ...theirs.keys()])].sort()) {
        if (!theirs.has(key)) console.log(`  added    ${key}`);
        else if (!ours.has(key)) console.log(`  removed  ${key}`);
        else if (digest(ours.get(key)) !== digest(theirs.get(key)))
          console.log(`  changed  ${key}`);
      }

      process.exitCode = 1;
    }
  } finally {
    if (folder) rmSync(folder, { recursive: true, force: true });
  }
}

const [mode, base] = process.argv.slice(2);
if (mode === '--check-history') {
  if (!base) throw new Error('--check-history requires a base commit');
  checkHistory(base);
} else await compare(mode);
