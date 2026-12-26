/**
 * The line saying that a list could not be loaded, with the button that asks for it again (backlog
 * item 942): in the To-dos view and the sidebar what the card says of a calendar, in its words, with
 * its Retry after the name (`rendering/render.ts` › `renderFetchErrorNotice`), whose class the button
 * takes, so it looks the same and the card finds focus a place where it goes with its line.
 */

import type { TemplateResult } from 'lit';

import type { ListModel } from './model';
import type { Session } from './session';

/**
 * A failed list's line. It stays while the list is asked for again, its button dimmed, so focus
 * stays on it; the words are a status drawn anew each time the list fails, so a screen reader is told
 * a Retry ended in the same failure.
 *
 * @param session - The surface's session
 * @param list - The list
 * @param className - The classes of the line the surface draws a list's state in
 * @returns The line
 */
export function loadFailure(session: Session, list: ListModel, className: string): TemplateResult {
  const { html, nothing, repeat } = session.kit.lit;
  const { loadFailed, retry } = session.t();
  const busy = list.retrying === true;
  return html`<div class=${`${className} todo-load-error`}>
    <span class="todo-load-error-text" role="status"
      >${repeat(
        [list.failures ?? 0],
        (each) => each,
        () => html`${loadFailed} ${list.name}`,
      )}</span
    >
    <button
      type="button"
      class=${`toolbar-button fetch-error-retry${busy ? ' unavailable' : ''}`}
      aria-label=${session.inDirection(`${retry}, ${list.name}`)}
      aria-disabled=${busy ? 'true' : nothing}
      @click=${(ev: Event) => {
        ev.stopPropagation();
        session.consumer.retry(list.id);
      }}
    >
      ${retry}
    </button>
  </div>`;
}
