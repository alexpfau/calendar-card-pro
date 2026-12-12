/**
 * The kit's shape guard reads the contract, not the text it is written in (`helpers/kit-shape.ts`,
 * backlog item 677): a change of formatting, a body or a private member moves nothing, and a
 * change of what a declaration promises moves it.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import { kitShape } from './helpers/kit-shape';

const folders: string[] = [];
afterAll(() => folders.forEach((folder) => rmSync(folder, { recursive: true, force: true })));

/** The shape of a repository whose kit is `source`, with optional files beside it. */
function shapeOf(source: string, files: Record<string, string> = {}): string {
  const folder = mkdtempSync(join(tmpdir(), 'kit-shape-test-'));
  folders.push(folder);
  mkdirSync(join(folder, 'src/todos'), { recursive: true });
  writeFileSync(
    join(folder, 'tsconfig.json'),
    JSON.stringify({ compilerOptions: { target: 'ES2022', strict: true, types: [] } }),
  );
  writeFileSync(join(folder, 'src/todos/kit.ts'), source);
  for (const [file, contents] of Object.entries(files)) {
    const path = join(folder, 'src', file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, contents);
  }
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

// Each test parses the kit through the TypeScript compiler; the longest parses it
// about fifteen times, which took 5.0 to 5.2 s on a loaded CI runner against 0.9 s here.
describe('the kit’s shape', { timeout: 30_000 }, () => {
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

  it('sees a normalized list member inherited at the seam', () => {
    const source = `import type { ResolvedTodoList } from '../config/types';
      export type List = ResolvedTodoList;`;
    const types = `interface TodoListConfig { show_in_calendar: boolean }
      export interface ResolvedTodoList extends TodoListConfig { linked?: string }`;
    const files = (text: string) => ({ 'config/types.ts': text });
    expect(shapeOf(source, files(types))).not.toBe(
      shapeOf(source, files(types.replace('show_in_calendar', 'in_calendar'))),
    );
  });

  it('sees a picked external member through generic aliases, without pulling in the rest', () => {
    const source = `import type { Config } from '../config/types';
      type Select<T, K extends keyof T> = Pick<T, K>;
      type FromConfig<K extends keyof Config> = Select<Config, K>;
      type WithOther<K extends keyof Config> = FromConfig<K> & { extra: boolean };
      export type Options = WithOther<'color'>;`;
    const types = `export interface Config { color: string; size: number }`;
    const files = (text: string) => ({ 'config/types.ts': text });
    const shape = shapeOf(source, files(types));
    expect(shapeOf(source, files(types.replace('color: string', 'color: number')))).not.toBe(shape);
    expect(shapeOf(source, files(types.replace('size: number', 'size: string')))).toBe(shape);
  });

  it('does not pull in excluded options through other mapped types, even under aliases', () => {
    const source = `import type { TodosConfig } from '../config/types';
      type Rest<T> = Omit<T, 'layout'>;
      export type Options = Readonly<Required<Rest<TodosConfig>>> & Partial<TodosConfig>;`;
    const types = `export interface TodosConfig { layout?: string; other?: boolean }`;
    const files = (text: string) => ({ 'config/types.ts': text });
    expect(
      shapeOf(source, files(types.replace('other?: boolean', 'other?: boolean; more?: number'))),
    ).toBe(shapeOf(source, files(types)));
  });

  it('sees one reference rebound between two declarations it already reads', () => {
    const files = { 'a.ts': 'export type Value = string;', 'b.ts': 'export type Value = number;' };
    const source = `import type { Value } from '../a';
      export type First = import('../a').Value;
      export type Second = import('../b').Value;
      export type Target = Value;`;
    expect(shapeOf(source, files)).not.toBe(
      shapeOf(source.replace("from '../a'", "from '../b'"), files),
    );
  });

  it('sees a function, method or getter’s inferred return type, not its body', () => {
    for (const member of [
      'export function read()',
      'class Box { read()',
      'class Box { get read()',
    ]) {
      const source = `${member} { return 1; }${member.startsWith('class') ? ' }' : ''}`;
      const shape = shapeOf(source);
      expect(shapeOf(source.replace('return 1', 'return 2'))).toBe(shape);
      expect(shapeOf(source.replace('return 1', "return 'a'"))).not.toBe(shape);
    }
  });

  it('follows a named type nested inside an inferred return', () => {
    const source = `import type { Other } from '../other';
      export function read() { return { item: null as Other | null }; }`;
    const other = 'export interface Other { name: string }';
    expect(shapeOf(source, { 'other.ts': other })).not.toBe(
      shapeOf(source, { 'other.ts': other.replace('string', 'number') }),
    );
    expect(shapeOf(source, { 'other.ts': other })).toBe(shapeOf(source, { 'other.ts': other }));
  });

  it('sees overload order, not the implementation signature', () => {
    const first = 'export function read(x: string): number;';
    const second = 'export function read(x: unknown): string;';
    const impl = 'export function read(x: unknown): string | number { return 1; }';
    const shape = shapeOf(`${first}\n${second}\n${impl}`);
    expect(shapeOf(`${second}\n${first}\n${impl}`)).not.toBe(shape);
    expect(shapeOf(`${first}\n${second}\n${impl.replace('string | number', 'number')}`)).toBe(
      shape,
    );
  });

  it('preserves significant spaces inside a nested template in an inferred type', () => {
    const source = `/// <reference path="../../input.d.ts" />
      export const read = raw;`;
    const input = `type Hold<T extends string> = T & { brand: true };
      declare const raw: <T extends string>(x: \`a-\${Hold<\`b-\${T}  c\`>}\`) => number;`;
    expect(shapeOf(source, { '../input.d.ts': input.replace('b-${T}  c', 'b-${T} c') })).not.toBe(
      shapeOf(source, { '../input.d.ts': input }),
    );
  });

  it('preserves a backtick and significant spaces inside a template substitution’s string type', () => {
    const source = `import { raw } from '../../input'; export const read = raw;`;
    const input =
      'export declare const raw: <T extends Record<string, string>>(x: `a-${T["a`  b"]}`) => number;';
    expect(shapeOf(source, { '../input.d.ts': input.replace('a`  b', 'a` b') })).not.toBe(
      shapeOf(source, { '../input.d.ts': input }),
    );
  });
});
