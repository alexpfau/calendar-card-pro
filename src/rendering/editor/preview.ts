/**
 * A preview transaction: what the card beside the editor shows of a change before it is made, and
 * the configuration to put back when it is not. Quick Setup previews its story this way, and Split
 * This Calendar its two parts.
 *
 * 🚨 Two channels (`onCard`), and the first is the rule. The run takes the card's once the card is
 * found, as it opens or at any preview before one was sent to Home Assistant, and keeps it.
 *
 * - **On the card.** Where the editor finds the card's preview beside it, in Home Assistant's card
 *   dialog, the preview is handed to that card alone (`views/scope-preview.ts`) and nothing is
 *   sent to Home Assistant. Its configuration, and so the code editor's YAML and Save, hold only
 *   what is applied. A preview sent through `config-changed` could not be taken back once the user
 *   switched to the code editor: Home Assistant ignores the event outside its visual editor
 *   (`hui-element-editor.ts` › `_handleUIConfigChanged`, `if (!this.GUImode) return`), so the YAML
 *   kept the preview and Save stored it.
 * - **Through Home Assistant.** Where no preview is found beside the editor, as in a stack or grid
 *   card's editor, whose preview draws every card of the stack, each preview is a real write, and
 *   that limitation stays there. Every preview is then rebuilt from `opening`, never from a
 *   configuration Home Assistant echoed back, and `previews` holds every one sent, so that an echo
 *   of an earlier preview arriving after a later one is still known for what it is. Cancel sends
 *   `opening` back, with the authorship it was opened with. Switching that editor to its code
 *   editor takes the editor away before Home Assistant would take anything from it, so the run is
 *   canceled as it goes and `opening` is sent to the element that held it, which still takes it in
 *   a stack's editor (`element.ts` › `_send`), so the YAML holds the card as it was.
 *
 * DOM-free.
 */

import { equalConfigs } from './value';

/** One run of a preview, from opening to applying or canceling it. */
export interface PreviewSession {
  /** The configuration as the YAML held it when the preview opened. */
  readonly opening: Readonly<Record<string, unknown>>;
  readonly openingAuthoredRootKeys: ReadonlySet<string>;
  /** Whether the card beside the editor draws the previews, which Home Assistant then never sees. */
  readonly onCard: boolean;
  /** Every preview sent to Home Assistant, in order; none while `onCard`. */
  readonly previews: ReadonlyArray<Record<string, unknown>>;
  /** The preview the card draws, while `onCard` and one differs from `opening`. */
  readonly drawn?: Record<string, unknown>;
}

/**
 * Whether a configuration Home Assistant sent is the echo of one of a session's previews. Home
 * Assistant answers each write with its editor's current value, read after an await
 * (`_updateConfigElement` in its `hui-element-editor`), so echoes carry the newest preview;
 * recognizing every one costs nothing and holds for a host that echoes in send order.
 *
 * @param session - The run, if one is open
 * @param raw - The configuration Home Assistant sent
 * @returns True for an echo of a preview
 */
export function isPreviewEcho(
  session: PreviewSession | undefined,
  raw: Readonly<Record<string, unknown>>,
): boolean {
  return session !== undefined && session.previews.some((preview) => equalConfigs(raw, preview));
}

/**
 * Whether a configuration Home Assistant sent is the one a run that draws its previews on the card
 * opened on: nothing changed, as when the code editor's YAML is saved with only a comment edited.
 *
 * @param session - The run, if one is open
 * @param raw - The configuration Home Assistant sent
 * @returns True where nothing changed under the run
 */
export function unchangedUnder(
  session: PreviewSession | undefined,
  raw: Readonly<Record<string, unknown>>,
): boolean {
  return session?.onCard === true && equalConfigs(raw, session.opening);
}

/**
 * Whether a configuration Home Assistant sent changed it under a run that draws its previews on
 * the card, which sends Home Assistant nothing: anything but what the run opened on.
 *
 * @param session - The run, if one is open
 * @param raw - The configuration Home Assistant sent
 * @returns True where the run has nothing left to apply over
 */
export function changedUnder(
  session: PreviewSession | undefined,
  raw: Readonly<Record<string, unknown>>,
): boolean {
  return session?.onCard === true && !unchangedUnder(session, raw);
}

/**
 * What Home Assistant holds while a run is open: its last preview sent, or the configuration it
 * opened on.
 *
 * @param session - The run
 * @returns The configuration
 */
export function heldByHost(session: PreviewSession): Readonly<Record<string, unknown>> {
  return session.previews[session.previews.length - 1] ?? session.opening;
}

/**
 * What the card shows while a run is open.
 *
 * @param session - The run
 * @returns The configuration
 */
export function shownBy(session: PreviewSession): Readonly<Record<string, unknown>> {
  return session.onCard ? (session.drawn ?? session.opening) : heldByHost(session);
}

/**
 * The session on the card's channel where the card is found now and nothing was sent to Home
 * Assistant yet: a preview the card can draw is never written, even where the card was not yet
 * drawn as the run opened. Once on the card, a run stays there; once a preview was sent, it keeps
 * sending, so Cancel and Apply have one channel to undo.
 *
 * @param session - The run
 * @param found - Whether the card's preview is found beside the editor now
 * @returns The session, the same one where its channel stays
 */
export function withChannel<S extends PreviewSession>(session: S, found: boolean): S {
  return session.onCard || session.previews.length > 0 || !found
    ? session
    : { ...session, onCard: true };
}

/**
 * The session with one more preview, where it differs from the one shown now: drawn on the card,
 * or one more to send Home Assistant.
 *
 * @param session - The run
 * @param preview - The configuration to show
 * @returns The session, the same one where the preview is what is shown already
 */
export function withPreview<S extends PreviewSession>(
  session: S,
  preview: Record<string, unknown>,
): S {
  if (equalConfigs(preview, shownBy(session))) return session;
  if (!session.onCard) return { ...session, previews: [...session.previews, preview] };
  // Back to what it opened on, the card draws the configuration as written again.
  return equalConfigs(preview, session.opening)
    ? { ...session, drawn: undefined }
    : { ...session, drawn: preview };
}
