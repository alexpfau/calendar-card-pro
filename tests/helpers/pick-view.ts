/** Picking a view on a card as someone does: on the switcher, and Agenda's modes in the menu. */
import type * as Types from '../../src/config/types';
import { LAYOUT_OF } from '../../src/config/v8/modes';

type Card = HTMLElement & { readonly updateComplete: Promise<unknown> };

/**
 * A card whose Agenda is List alone, which so leaves nothing to choose beside the date and draws no
 * mode button: for a case about something else in the heading row.
 */
export const LIST_ALONE = {
  agenda: { modes: ['list'] },
  // An opened day would offer its lanes.
  time_grid: { lanes_switch: false },
} as Partial<Types.Config>;

/** The switcher's entry a view is drawn under, or To-do's. */
export const entryOf = (view: Types.SwitcherEntry): string =>
  view === 'todos' ? view : LAYOUT_OF[view].layout;

/**
 * Brings a view on screen: its layout, in whichever form the switcher draws it, and for List and Day
 * Cards their row in the mode menu, where Agenda was left in the other or is on screen already.
 *
 * @param card - The card
 * @param view - The view
 */
export async function pickView(card: Card, view: Types.SwitcherEntry): Promise<void> {
  const find = (selector: string) => card.shadowRoot!.querySelector<HTMLElement>(selector);
  const entry = entryOf(view);
  const mode = view === 'todos' ? undefined : LAYOUT_OF[view].mode;
  const segment = find(`.view-switcher-segment[data-view="${entry}"]`);
  const pill = find('.view-switcher-pill');
  const drawn = segment
    ? segment.getAttribute('aria-pressed') === 'true'
    : pill?.dataset.view === entry;
  // A card of Agenda alone draws no switcher: its modes are the menu's.
  if (mode === undefined || (!drawn && (segment || pill))) {
    if (!segment) {
      pill!.click();
      await card.updateComplete;
    }
    (segment ?? find(`.layout-menu-row[data-view="${entry}"]`))!.click();
    await card.updateComplete;
  }
  if (mode === undefined) return;
  find(`.mode-menu [data-mode="${mode}"][aria-checked="false"]`)?.click();
  await card.updateComplete;
}
