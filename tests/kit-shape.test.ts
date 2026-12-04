/**
 * The kit's shape guard reads the contract, not the text it is written in (`helpers/kit-shape.ts`,
 * backlog item 677): a change of formatting, a body or a private member moves nothing, and a
 * change of what a declaration promises moves it.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import { kitShape } from './helpers/kit-shape';

const folders: string[] = [];
afterAll(() => folders.forEach((folder) => rmSync(folder, { recursive: true, force: true })));

/** The shape of a repository whose kit is `source`, with no other file. */
function shapeOf(source: string): string {
  const folder = mkdtempSync(join(tmpdir(), 'kit-shape-test-'));
  folders.push(folder);
  mkdirSync(join(folder, 'src/todos'), { recursive: true });
  writeFileSync(
    join(folder, 'tsconfig.json'),
    JSON.stringify({ compilerOptions: { target: 'ES2022', strict: true, types: [] } }),
  );
  writeFileSync(join(folder, 'src/todos/kit.ts'), source);
  return kitShape(folder);
}

const KIT = `
export const KIT_VERSION = 1;

/** What the card hands over. */
export interface Host {
  readonly name: string;
  close(): void;
}

export class Store {
  private cache = new Map<string, number>();
  count(id: string): number {
    return this.cache.get(id) ?? 0;
  }
}

export type Key = \`a-\${string}\`;
export type Tuple = readonly [string];
export type Words = 'a b';
export const WORDS = 'a - b' as const;
export const SPACED = 'a b' as const;

export class Base {
  readonly name = 'm';
}

export class Mark extends Base {
  readonly name = 'm';
}

export function pick<T extends string>(value: T): T {
  return value;
}

export function open(host: Host): boolean {
  return host.name === 'a';
}
`;

describe('the kit’s shape', () => {
  it('is the same where only the text changes', () => {
    const shape = shapeOf(KIT);
    expect(shapeOf(KIT.replace(/;\n/g, ';\n\n').replace("'a b'", '"a b"'))).toBe(shape);
    expect(shapeOf(KIT.replace('/** What the card hands over. */', '// Another comment.'))).toBe(
      shape,
    );
    expect(shapeOf(KIT.replace('KIT_VERSION = 1', 'KIT_VERSION = 2'))).toBe(shape);
    expect(shapeOf(KIT.replace("host.name === 'a'", 'host.name.length > 3'))).toBe(shape);
    expect(shapeOf(KIT.replace('new Map<string, number>()', 'new Map()'))).toBe(shape);
    expect(shapeOf(KIT.replace('  private cache = new Map<string, number>();\n', ''))).toBe(shape);
    expect(shapeOf(KIT.replace('  close(): void;', '  close(): void\n'))).toBe(shape);
  });

  it('moves where a declaration promises something else', () => {
    const shape = shapeOf(KIT);
    for (const changed of [
      KIT.replace('readonly name: string;', 'readonly name: string;\n  readonly id: number;'),
      KIT.replace('readonly name: string;', 'name: string;'),
      KIT.replace('close(): void;', 'close(force?: boolean): void;'),
      KIT.replace('count(id: string): number', 'count(id: string): string | number'),
      KIT.replace('export function open', 'export async function open'),
      KIT.replace('`a-${string}`', '`b-${string}`'),
      KIT.replace('readonly [string]', 'keyof [string]'),
      KIT.replace("'a b'", "'a  b'"),
      KIT.replace("SPACED = 'a b'", "SPACED = 'a  b'"),
      KIT.replace("'a - b'", "'a-b'"),
      KIT.replace('Mark extends Base', 'Mark implements Base'),
      KIT.replace('pick<T extends string>', 'pick<T = string>'),
      KIT.replace('open(host: Host): boolean', 'open(host: Host): boolean | undefined'),
      KIT.replace('  count(', '  static of(): Store {\n    return new Store();\n  }\n  count('),
    ]) {
      expect(changed).not.toBe(KIT);
      expect(shapeOf(changed)).not.toBe(shape);
    }
  });
});
