/**
 * The rules around the card's time-zone funnel (backlog item 900): the switch that keeps Home
 * Assistant's server zone off ships as it should, no file reads the browser's zone once that switch
 * is on, and every deliberate exception to the `zone/local-time` lint rule says why.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import { describe, expect, it } from 'vitest';

import { ZONE_PENDING } from '../eslint.config.mjs';
import { SERVER_ZONE } from '../src/utils/zone-loader';

const ROOT = join(__dirname, '..');

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? sources(path) : path.endsWith('.ts') ? [path] : [];
  });
}

describe('the server-zone switch', () => {
  it('ships on, every file reading days through zone.ts', () => {
    expect(SERVER_ZONE.enabled).toBe(true);
    expect(ZONE_PENDING).toEqual([]);
  });

  it('is on only once no file is left reading the browser zone', () => {
    if (SERVER_ZONE.enabled) expect(ZONE_PENDING).toEqual([]);
    for (const file of ZONE_PENDING) expect(existsSync(join(ROOT, file)), file).toBe(true);
  });
});

describe('zone/local-time exceptions', () => {
  it('say why, after "zone:"', () => {
    const unexplained: string[] = [];
    for (const path of sources(join(ROOT, 'src'))) {
      readFileSync(path, 'utf8')
        .split('\n')
        .forEach((line, i) => {
          if (/eslint-disable.*zone\/local-time/.test(line) && !/--\s*zone:\s*\S/.test(line)) {
            unexplained.push(`${relative(ROOT, path)}:${i + 1}`);
          }
        });
    }
    expect(unexplained).toEqual([]);
  });
});
