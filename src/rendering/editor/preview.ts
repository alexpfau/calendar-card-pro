/**
 * A preview transaction: what the card beside the editor shows of a change before it is made.
 * Quick Setup previews its story this way, and Split This Calendar its two parts.
 *
 * 🚨 A preview is drawn and never sent. It is handed to the card in Home Assistant's dialog alone
 * (`views/scope-preview.ts`), so Home Assistant's configuration, and with it the code editor's
 * YAML, Save and a stack's Copy, holds only what is applied. A preview sent through
 * `config-changed` could not be taken back once the user left the visual editor: Home Assistant
 * ignores the event there (`hui-element-editor.ts` › `_handleUIConfigChanged`,
 * `if (!this.GUImode) return`), and in a stack it has by then handed the preview on to editors this
 * one cannot reach (backlog items 874 and 914).
 *
 * Where the card cannot be told for certain (`views/pick.ts` › `findEditedCard`), nothing draws the
 * preview, and the run goes on all the same: its steps say what will change, and Apply writes it.
 *
 * DOM-free.
 */

import { equalConfigs } from './value';

/** One run of a preview, from opening to applying or canceling it. */
export interface PreviewSession {
  /** The configuration as the YAML held it when the preview opened. */
  readonly opening: Readonly<Record<string, unknown>>;
  /** The preview the card draws, while one differs from `opening`. */
  readonly drawn?: Record<string, unknown>;
}

/**
 * Whether a configuration Home Assistant sent is the one a run opened on: nothing changed, as when
 * the code editor's YAML is saved with only a comment edited.
 *
 * @param session - The run, if one is open
 * @param raw - The configuration Home Assistant sent
 * @returns True where nothing changed under the run
 */
export function unchangedUnder(
  session: PreviewSession | undefined,
  raw: Readonly<Record<string, unknown>>,
): boolean {
  return session !== undefined && equalConfigs(raw, session.opening);
}

/**
 * What the card shows while a run is open.
 *
 * @param session - The run
 * @returns The configuration
 */
export function shownBy(session: PreviewSession): Readonly<Record<string, unknown>> {
  return session.drawn ?? session.opening;
}

/**
 * The session with another preview, where it differs from the one shown now.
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
  // Back to what it opened on, the card draws the configuration as written again.
  return { ...session, drawn: equalConfigs(preview, session.opening) ? undefined : preview };
}
