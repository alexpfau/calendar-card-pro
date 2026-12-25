/**
 * Gives Home Assistant's action editor a name for the card's own actions.
 *
 * `hui-action-editor` builds every option's label as
 * `hass.localize('ui.panel.lovelace.editor.action-editor.actions.' + action)`. That table
 * is Home Assistant's, and there is no label override on the component or on the selector,
 * so an action HA has never heard of renders as its own raw key — a lowercase `expand`
 * sitting among Toggle, Navigate and Assist, identical in all eleven editor languages.
 *
 * Wrapping that `localize` lets the card answer for its own actions and delegate everything
 * else untouched, so the dropdown reads in the same language as the rest of the panel. It
 * reaches the action editor one of two ways, and the editor covers both:
 *
 * - Up to Home Assistant 2026.12, off the `hass` object the editor hands to `<ha-form>`
 *   ({@link withCardActionLabels}).
 * - From 2027.1, out of a Lit context the action editor asks for itself, which the `hass` a
 *   form is handed never reaches ({@link LocalizerRelay}).
 *
 * No Lit here and nothing drawn, deliberately: this is plain data-in, data-out so the tests
 * and `check:i18n` can call it directly rather than scraping a rendered editor.
 */

import { lookup } from './localize';
import { LABELED_ACTIONS, cardActionLabelKey } from './schemas/actions';
import type * as Types from '../../config/types';

/** Prefix Home Assistant builds an action dropdown's option labels from. */
export const HA_ACTION_LABEL_PREFIX = 'ui.panel.lovelace.editor.action-editor.actions.';

/**
 * Cached wrappers, keyed by the `hass` they wrap and then by language.
 *
 * Identity matters to the components downstream: `ha-form` and everything under it gate
 * work on `changedProperties.has('hass')`, so handing them a freshly built object on every
 * render would make every form update on every unrelated state change. Home Assistant
 * replaces `hass` wholesale rather than mutating it, so caching on its identity is both
 * safe and enough. A `WeakMap` keeps a retired `hass` collectable.
 */
const wrapped = new WeakMap<object, Map<string, Types.Hass>>();

/**
 * Resolves one card action's label, falling back to nothing when no string defines it.
 *
 * @param language - Effective editor language
 * @param action - Card-specific action value
 * @returns The translated label, or `undefined` to let Home Assistant answer
 */
function cardActionLabel(language: string, action: string): string | undefined {
  return lookup(language, cardActionLabelKey(action));
}

/**
 * Wraps `hass` so the card's own actions, and the event's own `details`, get a translated
 * label in HA's action dropdown.
 *
 * Returns the original object unchanged when there is nothing to add — no `hass`, no
 * `localize` to delegate to — so callers need no special case and Home Assistant keeps
 * its own raw-key fallback.
 *
 * @param hass - The `hass` object Home Assistant handed the editor
 * @param language - Effective editor language
 * @returns A `hass` that answers for card actions, or the original
 */
export function withCardActionLabels(
  hass: Types.Hass | undefined,
  language: string,
): Types.Hass | undefined {
  if (!hass || typeof hass.localize !== 'function') return hass;

  const byLanguage = wrapped.get(hass) ?? new Map<string, Types.Hass>();
  const cached = byLanguage.get(language);
  if (cached) return cached;

  const base = hass.localize.bind(hass);
  const labels = new Map<string, string>();
  for (const action of LABELED_ACTIONS) {
    const label = cardActionLabel(language, action);
    if (label !== undefined) labels.set(`${HA_ACTION_LABEL_PREFIX}${action}`, label);
  }

  // Nothing to answer for: hand back the original rather than an identical copy, so the
  // components downstream see no change at all.
  if (labels.size === 0) return hass;

  const next: Types.Hass = {
    ...hass,
    localize: (key: string, ...args: ReadonlyArray<unknown>) =>
      labels.get(key) ?? base(key, ...args),
  };

  byLanguage.set(language, next);
  wrapped.set(hass, byLanguage);
  return next;
}

/** The key Home Assistant hands its localizer out under (`internationalizationContext`). */
export const LOCALIZER_CONTEXT = 'hassInternationalization';

type ContextCallback = (value: unknown, unsubscribe?: () => void) => void;

/** What a subscribed element was last handed, kept so another language can be handed on. */
interface Delivery {
  value: unknown;
  language: string;
  readonly upstream: () => void;
  readonly unsubscribe: () => void;
}

/**
 * Every callback a relay sent on, whichever editor's. Home Assistant sends the ones it holds
 * through the editor again when an element between gains a provider, and one editor may stand
 * below another: a callback wrapped once is let through, since Home Assistant tells subscriptions
 * apart by callback and would take a second wrapping for a new one, without end.
 */
const relayed = new WeakSet<ContextCallback>();

/**
 * Names the card's actions for the elements below the editor that ask Home Assistant for its
 * localizer through Lit's context protocol, as its action editor does from 2027.1.
 *
 * The request goes on up to Home Assistant, which answers it and keeps it answered; only the
 * callback it carries is replaced, by one that wraps the answer on its way down. So nothing here
 * stands in for Home Assistant: every other context passes untouched, an answer that holds no
 * `localize` is handed on as it came, and should Home Assistant rename the key, its dropdowns
 * show the raw action again and nothing else changes.
 */
export class LocalizerRelay {
  /** The callback sent on for each one received, so an element asking again is known. */
  private readonly _sent = new WeakMap<ContextCallback, ContextCallback>();

  private readonly _held = new Map<ContextCallback, Delivery>();

  private _answered = false;

  /**
   * @param _language - Reads the language the editor draws in
   */
  constructor(private readonly _language: () => string) {}

  /**
   * Has the answer to a localizer request pass through here; leaves any other request alone.
   *
   * @param event - A `context-request` from below the editor
   */
  relay(event: Event): void {
    const request = event as Event & { context?: unknown; callback?: unknown };
    if (request.context !== LOCALIZER_CONTEXT || typeof request.callback !== 'function') return;

    const asked = request.callback as ContextCallback;
    if (relayed.has(asked)) return;
    let sent = this._sent.get(asked);
    if (!sent) {
      sent = (value, unsubscribe) => this._deliver(asked, value, unsubscribe);
      this._sent.set(asked, sent);
      relayed.add(sent);
    }
    // Not an assignment, which would throw on a request whose callback cannot be replaced.
    Reflect.set(request, 'callback', sent);
  }

  /**
   * Whether Home Assistant answers a request for its localizer from an element. Remembered once it
   * has, and asked again until then.
   *
   * @param from - The element
   * @returns True once an answer held a `localize`
   */
  answersFor(from: EventTarget): boolean {
    if (!this._answered) {
      from.dispatchEvent(
        Object.assign(new Event('context-request', { bubbles: true, composed: true }), {
          context: LOCALIZER_CONTEXT,
          contextTarget: from,
          callback: (value: { localize?: unknown } | null | undefined) => {
            this._answered = typeof value?.localize === 'function';
          },
          subscribe: false,
        }),
      );
    }
    return this._answered;
  }

  /** Hands every subscribed element the names again where the editor's language has changed. */
  refresh(): void {
    const language = this._language();
    // The map itself rather than a copy, so an element that leaves meanwhile is passed over.
    for (const [asked, held] of this._held) {
      if (held.language !== language) this._deliver(asked, held.value, held.upstream);
    }
  }

  private _deliver(asked: ContextCallback, value: unknown, upstream?: () => void): void {
    const language = this._language();
    const named =
      typeof value === 'object' && value !== null
        ? withCardActionLabels(value as Types.Hass, language)
        : value;
    if (!upstream) {
      asked(named);
      return;
    }

    let held = this._held.get(asked);
    if (held?.upstream === upstream) {
      held.value = value;
      held.language = language;
    } else {
      // One `unsubscribe` for as long as Home Assistant's own stays the same: an element handed a
      // different one takes it for another provider's and ends the subscription it had.
      const next: Delivery = {
        value,
        language,
        upstream,
        unsubscribe: () => {
          if (this._held.get(asked) === next) this._held.delete(asked);
          upstream();
        },
      };
      held = next;
      this._held.set(asked, next);
    }
    asked(named, held.unsubscribe);
  }
}
