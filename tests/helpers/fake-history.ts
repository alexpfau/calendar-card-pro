/**
 * A page's history, as far as an opened day needs one: happy-dom's never steps. It keeps what a
 * browser does that matters here: a step arrives later, with a `popstate`; an entry added while one
 * is being answered is what a browser's Back skips; and a frame on the page adds steps to the same
 * history, which the page's own count shows and nothing else does.
 */
import { vi } from 'vitest';

interface Entry {
  /** What the browser calls it, whatever is written into it. */
  readonly key: string;
  state: unknown;
  path: string;
  search: string;
}

export class FakeHistory {
  /** Every step, a frame's too: that one is the page's own entry again. */
  entries: Entry[] = [{ key: 'first', state: null, path: '/before', search: '' }];
  index = 0;
  /** Entries added while a `popstate` was being answered, which none may be. */
  trapped = 0;
  /** What adding an entry throws, as Safari does past a hundred of them. */
  refuses = false;
  /** How many more writes it takes before it refuses the rest, Safari's limit counting both kinds. */
  takes = Infinity;
  /** How many the browser keeps. */
  keeps = Infinity;
  /** Whether the length is the old one for a moment after an entry was added, as WebKit's may be. */
  countsLate = false;
  private _counted?: number;
  private _named = 0;
  private _answering = false;

  /** The page's own entries, as the Navigation API lists them. */
  get own(): Entry[] {
    return [...new Set(this.entries)];
  }
  get state(): unknown {
    return this.entries[this.index].state;
  }
  get length(): number {
    return this._counted ?? this.entries.length;
  }
  get path(): string {
    return this.entries[this.index].path;
  }
  get search(): string {
    return this.entries[this.index].search;
  }

  private _add(entry: Entry): void {
    if (this.countsLate) {
      this._counted ??= this.entries.length;
      setTimeout(() => (this._counted = undefined), 7);
    }
    this.entries.splice(this.index + 1);
    this.entries.push(entry);
    this.index += 1;
    if (this.entries.length <= this.keeps) return;
    this.entries.shift();
    this.index -= 1;
  }

  private _count(): void {
    if (this.refuses || this.takes <= 0) throw new Error('SecurityError');
    this.takes -= 1;
  }

  /** A frame on the page goes on, by a link in it. */
  frameGoesOn(): void {
    this._add(this.entries[this.index]);
  }

  private _at(url: string | undefined): Pick<Entry, 'path' | 'search'> {
    if (url === undefined) return { path: this.path, search: this.search };
    const [path, search] = url.split('?');
    return { path: path || this.path, search: search ? `?${search}` : '' };
  }

  pushState(state: unknown, _title: string, url?: string): void {
    this._count();
    if (this._answering) this.trapped += 1;
    const key = `entry ${(this._named += 1)}`;
    this._add({ key, state: structuredClone(state), ...this._at(url) });
  }

  replaceState(state: unknown, _title: string, url?: string): void {
    this._count();
    Object.assign(this.entries[this.index], { state: structuredClone(state), ...this._at(url) });
  }

  go(steps: number): void {
    setTimeout(() => {
      const to = this.index + steps;
      if (to < 0 || to >= this.entries.length) return;
      const from = this.entries[this.index];
      this.index = to;
      // The page hears nothing of a step that was a frame's.
      if (this.entries[to] === from) return;
      this._answering = true;
      window.dispatchEvent(new PopStateEvent('popstate', { state: this.state }));
      this._answering = false;
    }, 5);
  }
  back(): void {
    this.go(-1);
  }
  forward(): void {
    this.go(1);
  }
}

/**
 * Puts a history in the page's place, on a dashboard come to from the page before it. Undone by
 * `vi.unstubAllGlobals()`.
 *
 * @param state - What the dashboard's entry says
 * @param says - Whether the browser says where in its history the page is (the Navigation API)
 * @returns The history
 */
export function fakeHistory(state: unknown = { from: '/before' }, says = true): FakeHistory {
  const fake = new FakeHistory();
  fake.pushState(state, '', '/home');
  vi.stubGlobal('history', fake);
  vi.stubGlobal('location', {
    get pathname() {
      return fake.path;
    },
    get search() {
      return fake.search;
    },
    get href() {
      return `http://localhost${fake.path}${fake.search}`;
    },
    hash: '',
  });
  vi.stubGlobal(
    'navigation',
    says
      ? {
          get currentEntry() {
            const entry = fake.entries[fake.index];
            return { index: fake.own.indexOf(entry), key: entry.key };
          },
          entries: () =>
            fake.own.map(({ path, search }) => ({ url: `http://localhost${path}${search}` })),
        }
      : undefined,
  );
  return fake;
}
