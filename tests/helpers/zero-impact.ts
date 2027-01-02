/**
 * The recording harness behind `tests/todo-zero-impact.test.ts`: what a card does, written down
 * rather than counted, so a later change to the card can be compared with it line by line.
 *
 * A card without a to-do list must keep the same DOM and do exactly what it did before to-dos
 * existed. "The same" is checked against a record of two things, both taken from the real card
 * mounted in happy-dom:
 *
 * - **The DOM**, the whole document: `head`, `body` and every shadow root under them, written one
 *   node to a line by {@link serializeDocument}. Nothing is normalized but Lit's random marker ids:
 *   attributes keep their order and text is quoted exactly, whitespace included. The line per node
 *   is only how the record is laid out, so that a difference reads as a diff.
 * - **The activity** ({@link Activity}): which parts of `hass` were read and how often, what was
 *   sent over the connection and the REST API, which timers were scheduled and cleared and from
 *   where, which observers and global listeners were registered, which style sheets each shadow
 *   root adopted, and every storage call with its bytes.
 *
 * A caller is named by the innermost function in `src/` and its file, never by a line, so editing
 * code around a timer does not count as changing it; moving it into another function does.
 */

import { createHash } from 'node:crypto';
import { setImmediate as nodeImmediate } from 'node:timers';

import { vi } from 'vitest';

/** Everything a card did while it was recorded. */
export interface Activity {
  /** Each path read from `hass`, with how often: `states.calendar.anna.attributes.friendly_name`. */
  hassReads: Record<string, number>;
  /** Websocket messages, REST calls and service calls, in order. */
  messages: string[];
  /** Requests for code or data outside the card: `fetch`, `<script>`, `modulepreload`. */
  requests: string[];
  /** Timers scheduled and cleared, in order, each with its delay and caller. */
  timers: string[];
  /** Observers created and what each observed, in order. */
  observers: string[];
  /** Listeners added to and removed from `window` and `document`, and media queries asked. */
  listeners: string[];
  /** Every storage call, in order, with the bytes written. */
  storage: string[];
  /** What storage holds afterward, key by key, as bytes. */
  storageAfter: Record<string, string>;
}

/** The deepest path the `hass` recorder follows. */
const MAX_READ_DEPTH = 4;

/**
 * The innermost function in `src/` on the stack, named with its file and without a line.
 * Card startup and teardown delegated directly by the browser's lifecycle hooks keep the
 * hook's name in the trace; the same helpers called during `setConfig` remain distinct. What makes an
 * observer through `watchSizes`, as every one is made, is named rather than that.
 *
 * @returns `name @ src/file.ts`, or `(outside src)`
 */
export function callerInSrc(): string {
  const stack = new Error().stack?.split('\n') ?? [];
  for (let i = 2; i < stack.length; i++) {
    const line = stack[i];
    const match =
      /^\s*at (?:async )?(?:(.+?) \()?(?:file:\/\/)?([^()]*?\/src\/[^:()]+):\d+:\d+\)?$/.exec(line);
    if (match) {
      const file = match[2].slice(match[2].lastIndexOf('/src/') + 1);
      if (/^src\/(utils|todos)\/rests\.ts$/.test(file)) continue;
      if (file === 'src/calendar-card-pro.ts') {
        const hook =
          match[1] === 'CalendarCardPro._startCard'
            ? 'CalendarCardPro.connectedCallback'
            : match[1] === 'CalendarCardPro._stopCard'
              ? 'CalendarCardPro.disconnectedCallback'
              : undefined;
        if (hook && stack[i + 1]?.trimStart().startsWith(`at ${hook} (`)) {
          return `${hook} @ ${file}`;
        }
      }
      return `${match[1] ?? '(anonymous)'} @ ${file}`;
    }
  }
  return '(outside src)';
}

/** A short, stable description of an observed node. */
function describeNode(node: unknown): string {
  if (node === document) return '#document';
  if (node instanceof ShadowRoot) return `#shadow-root of ${describeNode(node.host)}`;
  if (node instanceof Element) {
    const classes = node.getAttribute('class')?.trim().split(/\s+/).join('.') ?? '';
    return `${node.localName}${classes ? `.${classes}` : ''}`;
  }
  if (node instanceof Node) return `${node.nodeName} in ${describeNode(node.parentNode)}`;
  return typeof node;
}

/**
 * Describes a value for the record: functions by name, objects as JSON, and a member set to
 * `undefined` kept as such, since an object holding the key differs from one without it.
 */
function describeValue(value: unknown): string {
  if (typeof value === 'function') return `ƒ ${value.name || '(anonymous)'}`;
  try {
    return (
      JSON.stringify(value, (_key, member: unknown) =>
        member === undefined
          ? '«undefined»'
          : typeof member === 'function'
            ? `ƒ ${(member as { name?: string }).name || '(anonymous)'}`
            : member,
      ) ?? String(value)
    );
  } catch {
    return String(value);
  }
}

/** The recorder one test installs, read through {@link Recorder.activity}. */
export class Recorder {
  readonly hassReads = new Map<string, number>();
  readonly messages: string[] = [];
  readonly requests: string[] = [];
  readonly timers: string[] = [];
  readonly observers: string[] = [];
  readonly listeners: string[] = [];
  readonly storageCalls: string[] = [];
  /**
   * Listeners added to elements, and `sessionStorage`'s calls: beside the activity rather than in
   * it, since the records were taken without them.
   */
  readonly elementListeners: string[] = [];
  readonly sessionCalls: string[] = [];
  private readonly timerIds = new Map<unknown, number>();
  private readonly restores: Array<() => void> = [];
  private readonly proxies = new WeakMap<object, object>();
  private storageMap = new Map<string, string>();
  private nextTimer = 0;
  private recording = true;

  /** Stops recording without removing the stand-ins, for a test's own setup steps. */
  pause(): void {
    this.recording = false;
  }

  /** Records again. */
  resume(): void {
    this.recording = true;
  }

  /**
   * Installs every stand-in. Call it after `vi.useFakeTimers()`, so the timers wrapped are the
   * fake ones.
   *
   * @param seed - What storage holds before the card is mounted, key by key
   */
  install(seed: Record<string, string> = {}): void {
    const previousLimit = Error.stackTraceLimit;
    Error.stackTraceLimit = 80;
    this.restores.push(() => (Error.stackTraceLimit = previousLimit));
    // happy-dom's `ShadowRoot.activeElement` throws while focus is in another shadow tree, where
    // a browser answers null.
    const activeElement = Object.getOwnPropertyDescriptor(ShadowRoot.prototype, 'activeElement')!;
    Object.defineProperty(ShadowRoot.prototype, 'activeElement', {
      ...activeElement,
      get(this: ShadowRoot) {
        try {
          return activeElement.get!.call(this);
        } catch {
          return null;
        }
      },
    });
    this.restores.push(() =>
      Object.defineProperty(ShadowRoot.prototype, 'activeElement', activeElement),
    );
    this.installTimers();
    this.installObservers();
    this.installElementListeners();
    this.installListeners();
    this.installRequests();
    this.installStorage(seed);
  }

  /** Removes every stand-in. */
  uninstall(): void {
    while (this.restores.length > 0) this.restores.pop()!();
    // Each timer it saw holds the card that started it, and what the page still wraps holds these.
    this.timerIds.clear();
  }

  /** The record so far. */
  activity(): Activity {
    return {
      hassReads: Object.fromEntries([...this.hassReads].sort(([a], [b]) => (a < b ? -1 : 1))),
      messages: [...this.messages],
      requests: [...this.requests],
      timers: [...this.timers],
      observers: [...this.observers],
      listeners: [...this.listeners],
      storage: [...this.storageCalls],
      storageAfter: Object.fromEntries([...this.storageMap].sort(([a], [b]) => (a < b ? -1 : 1))),
    };
  }

  /**
   * Wraps a `hass` so every read is recorded. One proxy per object, so the card sees the same
   * object each time it reads one, as it would without the recorder.
   *
   * @param hass - The `hass` to hand the card
   * @returns The recording `hass`
   */
  recordHass<T extends object>(hass: T): T {
    return this.wrap(hass, '', 0) as T;
  }

  private wrap(target: object, path: string, depth: number): object {
    const known = this.proxies.get(target);
    if (known) return known;
    const proxy = new Proxy(target, {
      get: (object, property, receiver) => {
        const value = Reflect.get(object, property, receiver);
        if (typeof property !== 'string') return value;
        const key = path ? `${path}.${property}` : property;
        if (this.recording) this.hassReads.set(key, (this.hassReads.get(key) ?? 0) + 1);
        if (value !== null && typeof value === 'object' && depth + 1 < MAX_READ_DEPTH) {
          return this.wrap(value, key, depth + 1);
        }
        return value;
      },
      has: (object, property) => {
        if (this.recording && typeof property === 'string') {
          const key = `${path ? `${path}.` : ''}?${property}`;
          this.hassReads.set(key, (this.hassReads.get(key) ?? 0) + 1);
        }
        return Reflect.has(object, property);
      },
      ownKeys: (object) => {
        if (this.recording) {
          const key = `${path ? `${path}.` : ''}*`;
          this.hassReads.set(key, (this.hassReads.get(key) ?? 0) + 1);
        }
        return Reflect.ownKeys(object);
      },
    });
    this.proxies.set(target, proxy);
    return proxy;
  }

  /** Records a message the card sent, if recording. */
  message(text: string): void {
    if (this.recording) this.messages.push(text);
  }

  private installTimers(): void {
    const scopes = [...new Set([globalThis, window])] as Array<Record<string, unknown>>;
    const schedulers = [
      'setTimeout',
      'setInterval',
      'requestAnimationFrame',
      'requestIdleCallback',
    ] as const;
    const clearers = [
      'clearTimeout',
      'clearInterval',
      'cancelAnimationFrame',
      'cancelIdleCallback',
    ] as const;
    const scheduled = (name: string, id: unknown, args: unknown[], caller: string) => {
      if (!this.recording || caller === '(outside src)') return;
      const index = this.nextTimer++;
      this.timerIds.set(id, index);
      const delay = name === 'setTimeout' || name === 'setInterval' ? (args[1] ?? 0) : '-';
      this.timers.push(`#${index} ${name}(${describeValue(delay)}) by ${caller}`);
    };
    const cleared = (name: string, id: unknown, caller: string) => {
      if (!this.recording || caller === '(outside src)' || id === undefined) return;
      const index = this.timerIds.get(id);
      if (index === undefined && id === null) return;
      this.timers.push(`${name}(${index === undefined ? 'unknown' : `#${index}`}) by ${caller}`);
    };
    for (const scope of scopes) {
      for (const name of schedulers) {
        const real = scope[name] as ((...args: unknown[]) => unknown) | undefined;
        if (typeof real !== 'function') continue;
        scope[name] = function (this: unknown, ...args: unknown[]) {
          const id = real.apply(this, args);
          scheduled(name, id, args, callerInSrc());
          return id;
        };
        this.restores.push(() => (scope[name] = real));
      }
      for (const name of clearers) {
        const real = scope[name] as ((...args: unknown[]) => unknown) | undefined;
        if (typeof real !== 'function') continue;
        scope[name] = function (this: unknown, ...args: unknown[]) {
          cleared(name, args[0], callerInSrc());
          return real.apply(this, args);
        };
        this.restores.push(() => (scope[name] = real));
      }
    }
  }

  private installObservers(): void {
    for (const name of ['ResizeObserver', 'MutationObserver', 'IntersectionObserver'] as const) {
      const scope = globalThis as unknown as Record<string, unknown>;
      const Real = scope[name] as (new (...args: unknown[]) => object) | undefined;
      const note = (text: string, caller: string) => {
        if (this.recording && caller !== '(outside src)')
          this.observers.push(`${text} by ${caller}`);
      };
      let count = 0;
      class Recording {
        static readonly instances: Recording[] = [];
        readonly index = count++;
        readonly observed: Element[] = [];
        readonly real: { observe?: (...a: unknown[]) => void; disconnect?: () => void } | null;

        constructor(readonly callback: (...args: unknown[]) => void) {
          note(`${name} #${this.index} created`, callerInSrc());
          Recording.instances.push(this);
          // A ResizeObserver is driven by the test; the others are the real ones, recorded.
          this.real = name === 'ResizeObserver' || !Real ? null : (new Real(callback) as never);
        }

        observe(target: Element, options?: unknown): void {
          this.observed.push(target);
          const shown = options === undefined ? '' : ` ${describeValue(options)}`;
          note(`${name} #${this.index} observe ${describeNode(target)}${shown}`, callerInSrc());
          this.real?.observe?.(target, options);
        }

        unobserve(target: Element): void {
          note(`${name} #${this.index} unobserve ${describeNode(target)}`, callerInSrc());
        }

        disconnect(): void {
          note(`${name} #${this.index} disconnect`, callerInSrc());
          this.real?.disconnect?.();
        }

        takeRecords(): unknown[] {
          return [];
        }
      }
      scope[name] = Recording;
      if (name === 'ResizeObserver') resizeObservers = Recording.instances as never;
      this.restores.push(() => {
        scope[name] = Real;
        if (name === 'ResizeObserver') resizeObservers = [];
        // One that outlives its test, as one a module keeps, would keep all its elements and their cards.
        for (const each of Recording.instances.splice(0)) each.observed.length = 0;
      });
    }
  }

  private installElementListeners(): void {
    // The class happy-dom's nodes inherit it from, which its global `EventTarget` is not.
    let target = Node.prototype as EventTarget;
    while (!Object.prototype.hasOwnProperty.call(target, 'addEventListener'))
      target = Object.getPrototypeOf(target);
    const add = target.addEventListener;
    const note = (on: EventTarget, type: string) => {
      if (!this.recording || on === window || on === document) return;
      const caller = callerInSrc();
      if (caller !== '(outside src)') {
        this.elementListeners.push(`${describeNode(on)} add ${type} by ${caller}`);
      }
    };
    target.addEventListener = function (this: EventTarget, ...args: Parameters<typeof add>) {
      note(this, args[0]);
      return add.apply(this, args);
    } as typeof add;
    this.restores.push(() => {
      target.addEventListener = add;
    });
  }

  private installListeners(): void {
    const note = (text: string, caller: string) => {
      if (this.recording && caller !== '(outside src)') this.listeners.push(`${text} by ${caller}`);
    };
    const shown = (options: unknown) => (options === undefined ? '' : ` ${describeValue(options)}`);
    for (const [label, target] of [
      ['window', window],
      ['document', document],
    ] as const) {
      const add = target.addEventListener;
      const remove = target.removeEventListener;
      target.addEventListener = function (
        this: EventTarget,
        type: string,
        listener: unknown,
        options?: unknown,
      ) {
        note(`${label} add ${type}${shown(options)}`, callerInSrc());
        return add.call(this, type, listener as EventListener, options as AddEventListenerOptions);
      } as typeof add;
      target.removeEventListener = function (
        this: EventTarget,
        type: string,
        listener: unknown,
        options?: unknown,
      ) {
        note(`${label} remove ${type}${shown(options)}`, callerInSrc());
        return remove.call(this, type, listener as EventListener, options as EventListenerOptions);
      } as typeof remove;
      this.restores.push(() => {
        target.addEventListener = add;
        target.removeEventListener = remove;
      });
    }
    const matchMedia = window.matchMedia;
    if (typeof matchMedia === 'function') {
      window.matchMedia = function (this: Window, query: string) {
        note(`matchMedia ${query}`, callerInSrc());
        return matchMedia.call(this, query);
      };
      this.restores.push(() => (window.matchMedia = matchMedia));
    }
  }

  private installRequests(): void {
    const fetchSpy = vi.fn(async (input: unknown) => {
      if (this.recording) this.requests.push(`fetch ${String(input)} by ${callerInSrc()}`);
      throw new Error('no network in tests');
    });
    vi.stubGlobal('fetch', fetchSpy);
    this.restores.push(() => vi.unstubAllGlobals());
  }

  private installStorage(seed: Record<string, string>): void {
    this.storageMap = new Map(Object.entries(seed));
    vi.stubGlobal('localStorage', this.recordedStorage(this.storageMap, this.storageCalls));
    vi.stubGlobal('sessionStorage', this.recordedStorage(new Map(), this.sessionCalls));
  }

  /** A storage over a map, every call written to a list. */
  private recordedStorage(map: Map<string, string>, calls: string[]): Storage {
    const note = (text: string) => {
      if (this.recording) calls.push(text);
    };
    return {
      getItem: (key: string) => {
        note(`getItem ${key}`);
        return map.get(key) ?? null;
      },
      setItem: (key: string, value: string) => {
        note(`setItem ${key} ${String(value)}`);
        map.set(key, String(value));
      },
      removeItem: (key: string) => {
        note(`removeItem ${key}`);
        map.delete(key);
      },
      clear: () => {
        note('clear');
        map.clear();
      },
      key: (index: number) => [...map.keys()][index] ?? null,
      get length() {
        return map.size;
      },
    } as Storage;
  }
}

/** The resize observers the card made, for {@link deliverWidth}. */
let resizeObservers: Array<{
  observed: Element[];
  callback: (entries: unknown[], observer: unknown) => void;
}> = [];

/**
 * Tells every resize observer watching `element` that it is `width` pixels wide, as the browser
 * would after a layout.
 *
 * @param element - The observed element
 * @param width - Its content width
 * @param height - Its content height
 * @returns How many observers were told
 */
export function deliverWidth(element: Element, width: number, height = 600): number {
  let told = 0;
  for (const observer of resizeObservers) {
    if (!observer.observed.includes(element)) continue;
    observer.callback(
      [
        {
          target: element,
          contentRect: { width, height, top: 0, left: 0, right: width, bottom: height },
          borderBoxSize: [{ inlineSize: width, blockSize: height }],
          contentBoxSize: [{ inlineSize: width, blockSize: height }],
        },
      ],
      observer,
    );
    told += 1;
  }
  return told;
}

/**
 * Lets everything queued run: microtasks, the macrotasks Node runs between them, and Lit's
 * updates, a few times over. Timers do not move; a test advances them itself.
 *
 * @param elements - Elements whose updates to await
 * @param rounds - How many times
 */
export async function settle(
  elements: ReadonlyArray<{ updateComplete?: Promise<unknown> } | null | undefined>,
  rounds = 4,
): Promise<void> {
  for (let round = 0; round < rounds; round += 1) {
    await new Promise((resolve) => nodeImmediate(resolve));
    for (const element of elements) await element?.updateComplete;
  }
}

/** Lit's marker comments carry a random number per render; it is the one thing masked. */
const LIT_MARKER = /lit\$\d+\$/g;

/** State a form control holds outside its attributes, written after the tag. */
const CONTROL_STATE: Readonly<Record<string, ReadonlyArray<string>>> = {
  input: ['checked', 'value', 'indeterminate'],
  select: ['value'],
  textarea: ['value'],
};

/**
 * The whole document, one node to a line, indented by depth: tags with their attributes in
 * order, text and comments quoted exactly, and each shadow root where it hangs. Lit's random
 * marker numbers are the only thing masked. A form control's state follows its tag.
 *
 * @param extra - Further properties to write, by tag: `ha-form` to its `schema` and `data`, say
 * @returns The record
 */
export function serializeDocument(
  extra: Readonly<Record<string, ReadonlyArray<string>>> = {},
): string {
  const lines = [...adoptedSheets(document).map((sheet) => `#adopted ${sheet}`)];
  lines.push(serializeNodes([document.head, document.body], extra));
  return lines.join('\n');
}

/**
 * Nodes as {@link serializeDocument} writes them, each from depth 0.
 *
 * @param nodes - The nodes
 * @param extra - Further properties to write, by tag
 * @returns The record
 */
export function serializeNodes(
  nodes: ReadonlyArray<Node>,
  extra: Readonly<Record<string, ReadonlyArray<string>>> = {},
): string {
  extra = { ...CONTROL_STATE, ...extra };
  const lines: string[] = [];
  const visit = (node: Node, depth: number) => {
    const pad = '  '.repeat(depth);
    if (node.nodeType === Node.TEXT_NODE) {
      lines.push(`${pad}#text ${JSON.stringify(node.textContent ?? '')}`);
      return;
    }
    if (node.nodeType === Node.COMMENT_NODE) {
      lines.push(
        `${pad}#comment ${JSON.stringify((node.textContent ?? '').replace(LIT_MARKER, 'lit$#$'))}`,
      );
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const element = node as Element;
    const attributes = [...element.attributes]
      .map((attribute) => ` ${attribute.name}=${JSON.stringify(attribute.value)}`)
      .join('');
    lines.push(`${pad}<${element.localName}${attributes}>`);
    for (const property of extra[element.localName] ?? []) {
      lines.push(
        `${pad}  @${property} ${describeValue((element as unknown as Record<string, unknown>)[property])}`,
      );
    }
    const shadow = (element as HTMLElement).shadowRoot;
    if (shadow) {
      lines.push(`${pad}  #shadow-root`);
      for (const sheet of adoptedSheets(shadow)) lines.push(`${pad}    #adopted ${sheet}`);
      for (const child of shadow.childNodes) visit(child, depth + 2);
    }
    const children =
      element.localName === 'template'
        ? (element as HTMLTemplateElement).content.childNodes
        : element.childNodes;
    for (const child of children) visit(child, depth + 1);
  };
  for (const node of nodes) visit(node, 0);
  return lines.join('\n');
}

/**
 * The style sheets a root adopted, each as its rules' length and a hash of their text.
 *
 * @param root - A shadow root or the document
 * @returns One line per sheet
 */
function adoptedSheets(root: DocumentOrShadowRoot): string[] {
  const sheets = (root as { adoptedStyleSheets?: CSSStyleSheet[] }).adoptedStyleSheets ?? [];
  return [...sheets].map((sheet) => {
    let text = '';
    try {
      text = [...sheet.cssRules].map((rule) => rule.cssText).join('\n');
    } catch {
      text = '(unreadable)';
    }
    return `${text.length} ${createHash('sha256').update(text).digest('hex').slice(0, 16)}`;
  });
}
