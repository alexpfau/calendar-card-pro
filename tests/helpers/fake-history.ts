/**
 * A page's history, as far as an opened day needs one: happy-dom's never steps. It keeps the two
 * things a browser does that matter here: a step arrives later, with a `popstate`, and an entry
 * added while one is being answered is what a browser's Back skips.
 */
import { vi } from 'vitest';

interface Entry {
  state: unknown;
  path: string;
}

export class FakeHistory {
  readonly entries: Entry[] = [{ state: null, path: '/before' }];
  index = 0;
  /** Entries added while a `popstate` was being answered, which none may be. */
  trapped = 0;
  /** What a frame on the page added of its own, which the page's own count shows. */
  frames = 0;
  /** What adding an entry throws, as Safari does past a hundred of them. */
  refuses = false;
  private _answering = false;

  get state(): unknown {
    return this.entries[this.index].state;
  }
  get length(): number {
    return this.entries.length + this.frames;
  }
  get path(): string {
    return this.entries[this.index].path;
  }

  pushState(state: unknown, _title: string, path = this.path): void {
    if (this.refuses) throw new Error('SecurityError');
    if (this._answering) this.trapped += 1;
    this.entries.splice(this.index + 1);
    this.entries.push({ state: structuredClone(state), path });
    this.index += 1;
  }

  replaceState(state: unknown, _title: string, path = this.path): void {
    this.entries[this.index] = { state: structuredClone(state), path };
  }

  go(steps: number): void {
    setTimeout(() => {
      const to = this.index + steps;
      if (to < 0 || to >= this.entries.length) return;
      this.index = to;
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
    get href() {
      return `http://localhost${fake.path}`;
    },
    search: '',
    hash: '',
  });
  vi.stubGlobal(
    'navigation',
    says
      ? {
          get currentEntry() {
            return { index: fake.index };
          },
          get canGoForward() {
            return fake.index < fake.entries.length - 1;
          },
        }
      : undefined,
  );
  return fake;
}
