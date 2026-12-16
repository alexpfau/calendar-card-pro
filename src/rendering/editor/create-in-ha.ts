/**
 * Creating a to-do list or a calendar in Home Assistant from the editor (backlog item 821, RD3
 * §9): a Local To-do list or a Local Calendar, made through Home Assistant's own config flow, the
 * one its To-do and Calendar panels start, then found in the entity registry and handed back to
 * Add as if it had been picked.
 *
 * - The flow runs in two calls: start it for the integration, then send the name. Home Assistant
 *   answers with the entry it made, or aborts with `already_configured` where a list or calendar
 *   of that name exists; the abandoned flow is deleted on any other outcome.
 * - The new entity appears in the registry shortly after the entry: it is polled for, and a
 *   creation that outlasts the wait says so rather than failing.
 * - An icon, where given, is set on the registry entry afterward; a failure there leaves the list
 *   made and says the icon was not set.
 * - Every call needs an administrator, which the dialog checks first (`isAdmin`).
 *
 * DOM-free: it talks to Home Assistant only through the two calls `hass` offers, so tests drive it
 * with a fake.
 */

/** What can be made. */
export type CreateKind = 'list' | 'calendar';

/** The two calls of Home Assistant's frontend connection this needs. */
export interface CreateApi {
  callApi<T>(method: 'GET' | 'POST' | 'DELETE', path: string, body?: unknown): Promise<T>;
  callWS<T>(message: Record<string, unknown>): Promise<T>;
}

/** How a creation ended. */
export type CreateResult =
  | { readonly kind: 'created'; readonly entity: string; readonly iconFailed?: boolean }
  | { readonly kind: 'exists'; readonly entity?: string }
  | { readonly kind: 'slow' }
  | { readonly kind: 'failed'; readonly message: string };

/** The integration and the field each kind is made with. */
const FLOWS: Readonly<
  Record<
    CreateKind,
    {
      readonly handler: string;
      readonly domain: string;
      readonly data: (name: string) => Record<string, unknown>;
    }
  >
> = {
  list: { handler: 'local_todo', domain: 'todo', data: (name) => ({ todo_list_name: name }) },
  calendar: {
    handler: 'local_calendar',
    domain: 'calendar',
    data: (name) => ({ calendar_name: name, import: 'create_empty' }),
  },
};

interface FlowStep {
  readonly flow_id?: string;
  readonly type?: string;
  readonly reason?: string;
  readonly errors?: Record<string, string> | null;
  readonly result?: { readonly entry_id?: string } | string;
}

interface RegistryEntry {
  readonly entity_id: string;
  readonly config_entry_id?: string | null;
  readonly platform?: string;
  readonly name?: string | null;
  readonly original_name?: string | null;
}

/**
 * Whether the person editing may create lists and calendars: Home Assistant's config flows and its
 * entity registry are an administrator's.
 *
 * @param hass - Home Assistant
 * @returns True for an administrator
 */
export function isAdmin(
  hass: { readonly user?: { readonly is_admin?: boolean } } | undefined,
): boolean {
  return hass?.user?.is_admin === true;
}

/**
 * The entity id Home Assistant would most likely give a name: its slug, lower case ASCII, words
 * joined by `_`. Shown under the name while it is typed; the registry decides.
 *
 * @param kind - What is made
 * @param name - The name
 * @returns The likely entity id, or undefined for a name with nothing to slug
 */
export function likelyEntity(kind: CreateKind, name: string): string | undefined {
  const slug = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return slug === '' ? undefined : `${FLOWS[kind].domain}.${slug}`;
}

/** Waits a while. */
const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Makes a Local To-do list or a Local Calendar.
 *
 * @param api - Home Assistant's calls
 * @param kind - What to make
 * @param name - Its name, as typed
 * @param options - Its icon; how long to wait for the entity, and how often to look
 * @returns How it ended
 */
export async function create(
  api: CreateApi,
  kind: CreateKind,
  name: string,
  options: { readonly icon?: string; readonly waitMs?: number; readonly everyMs?: number } = {},
): Promise<CreateResult> {
  const flow = FLOWS[kind];
  const trimmed = name.trim();
  if (trimmed === '') return { kind: 'failed', message: '' };
  let flowId: string | undefined;
  let finished = false;
  try {
    const started = await api.callApi<FlowStep>('POST', 'config/config_entries/flow', {
      handler: flow.handler,
      show_advanced_options: false,
    });
    flowId = started.flow_id;
    if (started.type === 'abort') return aborted(api, kind, trimmed, started.reason);
    if (flowId === undefined) return { kind: 'failed', message: started.type ?? '' };
    const step = await api.callApi<FlowStep>(
      'POST',
      `config/config_entries/flow/${flowId}`,
      flow.data(trimmed),
    );
    if (step.type === 'abort') {
      finished = true;
      return aborted(api, kind, trimmed, step.reason);
    }
    if (step.type !== 'create_entry') {
      const errors = step.errors ? Object.values(step.errors).join(', ') : '';
      return { kind: 'failed', message: errors || (step.type ?? '') };
    }
    finished = true;
    const entry = typeof step.result === 'object' ? step.result?.entry_id : undefined;
    const entity = await waitForEntity(api, flow.domain, entry, options);
    if (entity === undefined) return { kind: 'slow' };
    if (options.icon !== undefined && options.icon !== '') {
      try {
        await api.callWS({
          type: 'config/entity_registry/update',
          entity_id: entity,
          icon: options.icon,
        });
      } catch {
        return { kind: 'created', entity, iconFailed: true };
      }
    }
    return { kind: 'created', entity };
  } catch (error) {
    return { kind: 'failed', message: messageOf(error) };
  } finally {
    // A flow left open holds a form in Home Assistant until it times out: close it.
    if (flowId !== undefined && !finished) {
      await api.callApi('DELETE', `config/config_entries/flow/${flowId}`).catch(() => undefined);
    }
  }
}

/** An abort, read: `already_configured` names the existing list or calendar where it can. */
async function aborted(
  api: CreateApi,
  kind: CreateKind,
  name: string,
  reason: string | undefined,
): Promise<CreateResult> {
  if (reason !== 'already_configured') return { kind: 'failed', message: reason ?? '' };
  return { kind: 'exists', entity: await existing(api, kind, name) };
}

/** The list or calendar Home Assistant already holds under a name. */
async function existing(
  api: CreateApi,
  kind: CreateKind,
  name: string,
): Promise<string | undefined> {
  const flow = FLOWS[kind];
  try {
    const entries = await api.callWS<RegistryEntry[]>({ type: 'config/entity_registry/list' });
    const folded = name.toLocaleLowerCase();
    const likely = likelyEntity(kind, name);
    const ours = entries.filter((entry) => entry.platform === flow.handler);
    return (
      ours.find((entry) => entry.entity_id === likely)?.entity_id ??
      ours.find((entry) => (entry.name ?? entry.original_name ?? '').toLocaleLowerCase() === folded)
        ?.entity_id
    );
  } catch {
    return undefined;
  }
}

/** The entity a new config entry made, polled for in the registry. */
async function waitForEntity(
  api: CreateApi,
  domain: string,
  entry: string | undefined,
  options: { readonly waitMs?: number; readonly everyMs?: number },
): Promise<string | undefined> {
  if (entry === undefined) return undefined;
  const until = Date.now() + (options.waitMs ?? 5000);
  const every = options.everyMs ?? 250;
  for (;;) {
    const entries = await api.callWS<RegistryEntry[]>({ type: 'config/entity_registry/list' });
    const found = entries.find(
      (each) => each.config_entry_id === entry && each.entity_id.startsWith(`${domain}.`),
    );
    if (found !== undefined) return found.entity_id;
    if (Date.now() >= until) return undefined;
    await pause(every);
  }
}

/** Home Assistant's words for a failed call. */
function messageOf(error: unknown): string {
  if (typeof error === 'object' && error !== null) {
    const body = (error as { body?: { message?: unknown }; message?: unknown }).body;
    if (typeof body?.message === 'string') return body.message;
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string') return message;
  }
  return typeof error === 'string' ? error : '';
}
