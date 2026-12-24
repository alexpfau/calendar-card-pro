/** Writes down each configuration a test hands over, once a test file (`harvest.config.mjs`). */
import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

import { expect } from 'vitest';

const folder = process.env.HARVEST;
if (!folder) throw new Error('HARVEST names no folder to write to.');
mkdirSync(folder, { recursive: true });
const seen = new Set();

globalThis.__harvest = (card) => {
  let line;
  try {
    const test = (expect.getState().testPath ?? '').split('/tests/').pop();
    line = JSON.stringify({ test, card });
  } catch {
    return; // A test's configuration no YAML could hold, such as a circular one.
  }
  if (card === null || typeof card !== 'object' || seen.has(line)) return;
  seen.add(line);
  appendFileSync(join(folder, `${process.pid}.jsonl`), `${line}\n`);
};
