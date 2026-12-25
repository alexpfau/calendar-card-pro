import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { pathToFileURL } from 'url';

import { afterEach, describe, expect, it } from 'vitest';

import { cardPrivateMembers } from '../rollup.config.mjs';

/**
 * The rule a production build renames the card's private members by (`cardPrivateMembers` in
 * `rollup.config.mjs`), over small source trees. The rule is what keeps a rename from reaching a
 * member that something reads by name, and the suite imports source, so nothing else here would
 * see it go wrong; `check:bundle` reads the built card for the same thing.
 */

const roots: string[] = [];

function tree(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'card-members-'));
  roots.push(root);
  for (const [path, text] of Object.entries(files)) {
    const file = join(root, 'src', path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
  }
  return join(root, 'src');
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe('cardPrivateMembers', () => {
  it('renames the undecorated private and protected members a class reaches through this', () => {
    const src = tree({
      'card.ts': `
        class Card extends Base {
          private _a = 1;
          protected _b(): void {}
          private get _c() { return this._a; }
          constructor(private readonly _d: number) { super(); }
          public _e = 2;
          _f = 3;
          protected render() { return super._g; }
          private plain = 0;
          protected abstract readonly _h: string;
        }
      `,
    });
    expect(cardPrivateMembers(src)).toEqual({ names: ['_a', '_b', '_c', '_d', '_h'], kept: [] });
  });

  it('keeps a name wherever src uses it in a way a rename cannot follow', () => {
    const src = tree({
      'a.ts': `
        class A {
          private _decorated = 0;
          private _typed = 0;
          private _keyed = 0;
          private _destructured = 0;
          private _foreign = 0;
          private _public = 0;
          private _fine = 0;
          m(other: A) {
            const { _destructured } = this;
            changed.has('_decorated');
            return other._foreign + _destructured + this._fine;
          }
        }
        interface Shape { _typed?: number }
        const literal = { _keyed: 1 };
      `,
      'b.ts': `class B { @state() private _decorated = 0; _public = 1; }`,
    });
    expect(cardPrivateMembers(src)).toEqual({
      names: ['_fine'],
      kept: ['_decorated', '_destructured', '_foreign', '_keyed', '_public', '_typed'],
    });
  });

  it('keeps what the card and Year call on each other, which are two files', () => {
    const files = (dir: string) => ({
      [`${dir}/view.ts`]: `
        export interface ViewHost { sourcesOf(): string }
        export class ViewController {
          private _drawn = 0;
          constructor(private readonly _host: ViewHost) {}
          drawAll() { this._drawn += this._host.sourcesOf().length; }
        }`,
      'card.ts': `
        class Card {
          private readonly _view = new ViewController(this._makeHost());
          private _makeHost(): ViewHost { return { sourcesOf: () => '' }; }
          public draw() { this._view.drawAll(); }
        }`,
    });
    const names = (dir: string) => cardPrivateMembers(tree(files(dir))).names;
    expect(names('rendering')).toEqual(expect.arrayContaining(['drawAll', 'sourcesOf', '_drawn']));
    expect(names('year').filter((name) => !name.startsWith('_'))).toEqual([]);
    expect(names('year')).toContain('_drawn');
  });

  it('renames what the card and a controller call on each other, where nothing else uses the name', () => {
    const files = {
      'controller.ts': `
        export interface MonthHost { config(): Config; pageShown(): string; onlyHere(): void }
        export class MonthController {
          constructor(private readonly _host: MonthHost) {}
          narrow = false;
          selected: Day | null = null;
          render() {}
          sync(): boolean { return this.narrow && this._host.pageShown() === this._host.config().day; }
        }
      `,
      'card.ts': `
        class Card {
          public config = {};
          private readonly _month = new MonthController(this._makeHost());
          private _makeHost(): MonthHost & OtherHost {
            return { config: () => this.config, pageShown: () => this._page, onlyHere: () => {} };
          }
          update() { if (this._month.sync()) this._month.selected = null; }
        }
      `,
      'other.ts': `
        export interface OtherHost { pages(): number }
        export class OtherController { constructor(private readonly _host: OtherHost) {} }
      `,
    };
    const plain = (more: Record<string, string> = {}) =>
      cardPrivateMembers(tree({ ...files, ...more })).names.filter((name) => !name.startsWith('_'));
    // `config` is the card's public member, too.
    const all = ['narrow', 'onlyHere', 'pageShown', 'pages', 'render', 'selected', 'sync'];
    expect(plain()).toEqual(all);

    // Any other use of a name, anywhere in src, keeps it.
    const without = (...names: string[]) => all.filter((name) => !names.includes(name));
    expect(plain({ 'x.ts': 'const w = other.narrow;' })).toEqual(without('narrow'));
    expect(plain({ 'x.ts': `const s = 'selected';` })).toEqual(without('selected'));
    expect(plain({ 'x.ts': 'const { sync } = month;' })).toEqual(without('sync'));
    expect(plain({ 'x.ts': 'const o = { pageShown: 1 };' })).toEqual(without('pageShown'));
    expect(plain({ 'x.ts': 'interface Kit { pages: number }' })).toEqual(without('pages'));
    expect(plain({ 'x.ts': 'class Dialog extends Base { protected render() {} }' })).toEqual(
      without('render'),
    );
    // A host's names only off its own controller's host, and only a literal made to be one.
    expect(plain({ 'x.ts': 'class X { _host: any; f() { this._host.onlyHere(); } }' })).toEqual(
      without('onlyHere'),
    );
    expect(plain({ 'x.ts': 'class X { make(): Kit { return { onlyHere: () => {} }; } }' })).toEqual(
      without('onlyHere'),
    );
  });

  it('rejects a quoted card-only private name at the start of a dev build', () => {
    const src = tree({
      'entry.js': 'export const entry = true;',
      'calendar-card-pro.ts': `
        export class Card {
          private _move = null;
          updated(changed: Map<string, unknown>) { changed.has('_move'); }
        }
      `,
      'rendering/editor/element.ts': 'class Editor { private _move = null; }',
    });
    const cwd = dirname(src);
    writeFileSync(join(cwd, 'package.json'), '{"version":"0.0.0"}');
    const config = pathToFileURL(join(process.cwd(), 'rollup.config.mjs')).href;
    const result = spawnSync(
      process.execPath,
      [
        '--input-type=module',
        '--eval',
        `
          const { default: [card] } = await import(${JSON.stringify(config)});
          const { rollup } = await import(${JSON.stringify(import.meta.resolve('rollup'))});
          const plugins = card.plugins.filter((plugin) => plugin.name === 'refuse-card-member-reads');
          await (await rollup({ input: 'src/entry.js', plugins })).close();
        `,
      ],
      { cwd, env: { ...process.env, NODE_ENV: 'development' }, encoding: 'utf8' },
    );
    expect(result.error).toBeUndefined();
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(
      /calendar-card-pro\.ts quotes _move, which the card build renames/,
    );
  });

  it("leaves the editor's members to the editor build", () => {
    const src = tree({
      'card.ts': `class Card { private _card = 0; private _both = 0; }`,
      'rendering/editor/element.ts': `class Editor { private _editor = 0; private _both = 0; }`,
    });
    expect(cardPrivateMembers(src).names).toEqual(['_both', '_card']);
  });

  it('only adds plain to-do names that are safe to rename in the to-do bundle', () => {
    const src = tree({
      'todos/ops.ts': `
        class Ops {
          private pending = 0;
          private ambiguous = false;
          private foreign = 0;
          constructor(private ledger: Ledger) {}
          run(): number { return this.pending + this.ledger.count; }
        }
        class Surface extends LitElement {
          protected render() {}
        }
      `,
      'card.ts': `
        class Card { private cardOnly = 0; }
        const someState = 'ambiguous';
        const kit = { foreign: 1 };
      `,
    });
    expect(cardPrivateMembers(src).names).toEqual([]);
    expect(cardPrivateMembers(src, true)).toEqual({
      names: ['ledger', 'pending'],
      kept: ['ambiguous', 'foreign'],
    });
  });

  it('allows a renamed name in a type, where it is erased', () => {
    const src = tree({
      'card.ts': `
        class Card { private _a = 0; }
        type A = NonNullable<Card['_a']>;
        let key: '_a' | '_b';
      `,
    });
    expect(cardPrivateMembers(src).names).toEqual(['_a']);
  });

  it('refuses to start when a renamed name is read by its string', () => {
    const src = tree({
      'card.ts': `class Card { private _a = 0; protected updated(changed: Map<string, unknown>) { changed.has('_a'); } }`,
    });
    expect(() => cardPrivateMembers(src)).toThrow(
      /card\.ts quotes _a, which the card build renames/,
    );
  });

  it('refuses to start when a template binds a renamed name as a property', () => {
    const src = tree({
      'card.ts':
        'class Card { private _a = 0; render() { return html`<x-y\n  ._a=${1}></x-y>`; } }',
    });
    expect(() => cardPrivateMembers(src)).toThrow(/card\.ts binds \._a in a template/);
  });

  it('refuses to bind a renamed plain to-do member in a template', () => {
    const src = tree({
      'todos/render.ts':
        'class Ops { private pending = 0; } const view = html`<x-y .pending=${1}></x-y>`;',
    });
    expect(() => cardPrivateMembers(src, true)).toThrow(/render\.ts binds \.pending in a template/);
  });
});
