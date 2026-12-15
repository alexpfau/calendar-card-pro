import { isEntityColorSentinel } from './entity-colors';
import * as Logger from './logger';
import { RESUBSCRIBE_DEBOUNCE_MS, isTemplate, subscribeToTemplate } from './templates';
import type * as Types from '../config/types';

type Connection = NonNullable<Types.Hass['connection']>;
type Changed = (valueChanged: boolean) => void;

interface TemplateValue {
  value?: string;
  error?: string;
}

interface Entry extends TemplateValue {
  readonly listeners: Set<Changed>;
  timer?: ReturnType<typeof setTimeout>;
  unsubscribe?: Promise<(() => void) | undefined>;
}

export const TEMPLATABLE_ENTITY_OPTIONS = [
  'accent_color',
  'label_icon_color',
] as const satisfies readonly (keyof Types.EntityConfig)[];

/** Template strings a card needs, including links inherited by a full-size overlay. */
export function collect(
  config: Types.Config,
  lists?: ReadonlyArray<Types.ResolvedTodoList>,
): ReadonlySet<string> {
  const wanted = new Set<string>();
  if (isTemplate(config.title)) wanted.add(config.title);
  for (const entity of config.entities) {
    if (typeof entity === 'string') continue;
    for (const key of TEMPLATABLE_ENTITY_OPTIONS) {
      const value = entity[key];
      if (isTemplate(value)) wanted.add(value);
    }
  }
  // An identity's, which a chip, a lane or a list draws even with no calendar under it, and the
  // entries' own as written, which a calendar's chip still draws in once its first entry is under
  // an identity.
  const projection = config._identities;
  for (const identity of projection?.identities ?? []) {
    for (const value of [identity.color, identity.label_icon_color]) {
      if (isTemplate(value)) wanted.add(value);
    }
  }
  for (const entity of projection?.entities ?? []) {
    for (const key of TEMPLATABLE_ENTITY_OPTIONS) {
      const value = entity[key];
      if (isTemplate(value)) wanted.add(value);
    }
  }
  for (const { linked, look } of lists ?? []) {
    for (const key of TEMPLATABLE_ENTITY_OPTIONS) {
      for (const value of [linked?.[key], look?.[key]]) if (isTemplate(value)) wanted.add(value);
    }
  }
  return wanted;
}

/** One store per websocket on the page. It never keeps a Home Assistant state snapshot. */
const stores = new WeakMap<Connection, TemplateStore>();

function storeOf(connection: Connection): TemplateStore {
  let store = stores.get(connection);
  if (!store) {
    store = new TemplateStore(connection);
    stores.set(connection, store);
  }
  return store;
}

/** The last good result and the current error, if any. */
export function valueOf(
  template: string,
  hass?: Types.Hass | null,
): Readonly<TemplateValue> | undefined {
  const connection = hass?.connection;
  return connection && stores.get(connection)?.valueOf(template);
}

/** Literal calendar colors pass unchanged; a template can only supply a CSS color. */
export function colorOf(value?: string, hass?: Types.Hass | null): string | undefined {
  if (!isTemplate(value)) return value;
  const result = valueOf(value, hass)?.value?.trim();
  if (!result || isEntityColorSentinel(result) || result === 'accent') return undefined;
  return typeof globalThis.CSS?.supports !== 'function' || CSS.supports('color', result)
    ? result
    : undefined;
}

class TemplateStore {
  private readonly entries = new Map<string, Entry>();
  private epoch = 0;

  constructor(private readonly connection: Connection) {
    connection.addEventListener?.('ready', this.ready);
  }

  valueOf(template: string): Readonly<TemplateValue> | undefined {
    return this.entries.get(template);
  }

  acquire(template: string, changed: Changed, debounce: boolean): void {
    let entry = this.entries.get(template);
    if (!entry) {
      entry = { listeners: new Set() };
      this.entries.set(template, entry);
    }
    entry.listeners.add(changed);
    if (!entry.unsubscribe && entry.timer === undefined) {
      if (debounce) {
        const pending = entry;
        pending.timer = setTimeout(() => this.start(template, pending), RESUBSCRIBE_DEBOUNCE_MS);
      } else {
        this.start(template, entry);
      }
    } else if (!debounce && entry.timer !== undefined) {
      this.start(template, entry);
    }
  }

  release(template: string, changed: Changed): void {
    const entry = this.entries.get(template);
    if (!entry) return;
    entry.listeners.delete(changed);
    if (entry.listeners.size > 0) return;
    this.entries.delete(template);
    if (entry.timer !== undefined) clearTimeout(entry.timer);
    const epoch = this.epoch;
    void entry.unsubscribe
      ?.then((unsubscribe) => {
        if (epoch === this.epoch && this.connection.connected !== false) return unsubscribe?.();
      })
      .catch((error: unknown) => Logger.warn('Failed to unsubscribe from template', error));
  }

  private readonly ready = (): void => {
    this.epoch++;
    // The client must not resubscribe these automatically: an unsubscribe would then need the
    // new server id, which the old handle can still lack. Ready opens a fresh request instead.
    for (const [template, entry] of this.entries) {
      if (entry.timer === undefined) this.start(template, entry);
    }
  };

  private start(template: string, entry: Entry): void {
    if (entry.timer !== undefined) clearTimeout(entry.timer);
    entry.timer = undefined;
    if (this.connection.connected === false) return;
    const epoch = this.epoch;
    const live = () => epoch === this.epoch && this.entries.get(template) === entry;
    const notify = (valueChanged: boolean) => {
      for (const listener of entry.listeners) listener(valueChanged);
    };
    entry.unsubscribe = subscribeToTemplate(
      { connection: this.connection },
      template,
      {
        onResult: (value) => {
          if (!live()) return;
          const valueChanged = value !== entry.value;
          if (!valueChanged && entry.error === undefined) return;
          entry.value = value;
          entry.error = undefined;
          notify(valueChanged);
        },
        onError: (error) => {
          if (!live() || entry.error === error) return;
          const firstAnswer = entry.value === undefined && entry.error === undefined;
          entry.error = error;
          notify(firstAnswer);
        },
      },
      { resubscribe: false },
    );
  }
}

/** Tracks the distinct template strings held by one attached card. */
export class TemplateValues {
  private store?: TemplateStore;
  private wanted: ReadonlySet<string> = new Set();
  private hasConnected = false;

  constructor(private readonly changed: Changed) {}

  /** Reconcile the card's strings without reopening subscriptions that are still in use. */
  sync(hass: Types.Hass | undefined, wanted: ReadonlySet<string>, immediate?: string): boolean {
    if (wanted.size === 0 && this.wanted.size === 0) return false;
    const connection = hass?.connection;
    const store =
      wanted.size > 0 && connection && typeof connection.subscribeMessage === 'function'
        ? storeOf(connection)
        : undefined;
    if (
      store === this.store &&
      (wanted === this.wanted ||
        (wanted.size === this.wanted.size && [...wanted].every((each) => this.wanted.has(each))))
    )
      return false;
    if (store !== this.store) this.release();
    else
      for (const template of this.wanted) {
        if (!wanted.has(template)) store?.release(template, this.changed);
      }
    for (const template of wanted) {
      if (!this.wanted.has(template)) {
        store?.acquire(template, this.changed, this.hasConnected && template !== immediate);
      }
    }
    this.hasConnected ||= Boolean(store && wanted.size);
    this.store = store;
    this.wanted = wanted;
    return true;
  }

  /** Release every string when the card leaves the page. */
  stop(): void {
    this.release();
    this.hasConnected = false;
  }

  private release(): void {
    for (const template of this.wanted) this.store?.release(template, this.changed);
    this.wanted = new Set();
    this.store = undefined;
  }
}
