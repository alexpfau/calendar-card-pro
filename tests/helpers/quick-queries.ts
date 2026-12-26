/**
 * Looks elements up by a class or a data attribute from an index. A month with its list is 4,600 elements, the card looks for
 * some sixty things among them with every draw, and happy-dom, which forgets what it found with every
 * change to anything, takes about a millisecond for each. The index holds until an element comes, goes
 * or changes one of those, and whether one is meant is still happy-dom's to say, so what is found is the
 * same.
 */

const lastNames = new Map<string, readonly string[] | null>();

/** What each path of a selector ends in, a class or else a data attribute; null for any other. */
function lastNamesOf(selector: string): readonly string[] | null {
  let found = lastNames.get(selector);
  if (found === undefined) {
    const paths = selector.includes(':scope')
      ? ['']
      : selector.replace(/\([^()]*\)/g, '').split(',');
    const names = paths.map((path) => {
      const last = path
        .trim()
        .split(/[\s>+~]+(?![^[]*\])/)
        .pop()!;
      return (/^[\w-]*\.([\w-]+)/.exec(last) ?? /^\[(data-[\w-]+)/.exec(last))?.[1];
    });
    // What was left of brackets in brackets is no list.
    const known = names.every((name) => name !== undefined) && !/[()]/.test(paths.join());
    found = known ? (names as string[]) : null;
    lastNames.set(selector, found);
  }
  return found;
}

/** The own members of happy-dom this goes by. */
type Inner = Record<symbol, unknown>;
const symbolOf = (of: object, name: string): symbol => {
  for (let on: object | null = of; on; on = Object.getPrototypeOf(on) as object | null) {
    const found = Object.getOwnPropertySymbols(on).find(({ description }) => description === name);
    if (found) return found;
  }
  throw new Error(`happy-dom has no ${name} any more`);
};
/** Where a member is defined: happy-dom's own classes, which a page's stand before. */
const ownerOf = (of: object, name: PropertyKey): Inner =>
  (Object.prototype.hasOwnProperty.call(of, name)
    ? of
    : ownerOf(Object.getPrototypeOf(of) as object, name)) as Inner;

/**
 * Has every lookup in a shadow root go by that index.
 *
 * @returns Puts happy-dom's own back
 */
export function quickQueries(): () => void {
  const element = document.createElement('div');
  const root = element.attachShadow({ mode: 'open' });
  const inner = symbolOf(element, 'elementArray');
  const reports = symbolOf(element, 'reportMutation');

  let changes = 0;
  const indexes = new WeakMap<Node, { at: number; by: Map<string, Element[]> }>();
  const named = (of: Node, name: string): Element[] => {
    let index = indexes.get(of);
    if (index?.at !== changes) {
      const by = new Map<string, Element[]>();
      const walk = (parent: Node): void => {
        for (const child of (parent as unknown as Inner)[inner] as Element[]) {
          const data = child.getAttributeNames().filter((each) => each.startsWith('data-'));
          for (const each of [...(child.getAttribute('class')?.split(/\s+/) ?? []), ...data]) {
            const others = by.get(each);
            if (others) others.push(child);
            else by.set(each, [child]);
          }
          walk(child);
        }
      };
      walk(of);
      index = { at: changes, by };
      indexes.set(of, index);
    }
    return index.by.get(name) ?? [];
  };

  const undo: Array<() => void> = [];
  const replace = <T>(on: Inner, name: PropertyKey, by: (own: T) => T) => {
    const own = on[name as symbol] as T;
    on[name as symbol] = by(own);
    undo.push(() => (on[name as symbol] = own));
  };
  replace<(record: MutationRecord) => void>(
    ownerOf(element, reports),
    reports,
    (own) =>
      function (this: Node, record) {
        if (record.type === 'childList' || /^(class$|data-)/.test(record.attributeName ?? '')) {
          changes += 1;
        }
        own.call(this, record);
      },
  );
  type Find<T> = (this: Element | ShadowRoot, selector: string) => T;
  const candidates = (from: Element | ShadowRoot, selector: string): Element[] | null => {
    const names = lastNamesOf(selector);
    const top = names && from.getRootNode();
    if (!names || !(top instanceof ShadowRoot)) return null;
    const lists = names.map((name) => named(top, name)).filter(({ length }) => length > 0);
    // Several lists would have to be put in the document's order.
    if (lists.length > 1) return null;
    const all = lists[0] ?? [];
    return from === top ? all : all.filter((each) => each !== from && from.contains(each));
  };
  for (const on of [element, root]) {
    replace<Find<Element | null>>(
      ownerOf(on, 'querySelector'),
      'querySelector',
      (own) =>
        function (selector) {
          const all = candidates(this, selector);
          if (all === null) return own.call(this, selector);
          return all.find((each) => each.matches(selector)) ?? null;
        },
    );
    replace<Find<ArrayLike<Element>>>(
      ownerOf(on, 'querySelectorAll'),
      'querySelectorAll',
      (own) =>
        function (selector) {
          const all = candidates(this, selector);
          if (all === null) return own.call(this, selector);
          return all.filter((each) => each.matches(selector));
        },
    );
  }
  return () => undo.reverse().forEach((each) => each());
}
