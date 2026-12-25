/**
 * The bar at the top of a layout's topics that says which mode an edit is for: "Editing: All of Month
 * · Full Month · Weeks · Day List". It stays in view while the page scrolls, and is filled while one
 * mode is edited by itself (`modes.ts`). Templates only, as `overview.ts`.
 */

import { type TemplateResult, html, nothing } from 'lit';

/** One choice of the bar. */
export interface ModeChoice {
  /** The mode's name in the YAML; `all` for every mode. */
  readonly key: string;
  /** "Day List", or "Day List (2)" where it has values of its own on this page. */
  readonly label: string;
  /** Its accessible name where the label says it too shortly. */
  readonly name?: string;
  readonly chosen: boolean;
  readonly onPick: () => void;
}

/** The bar. */
export interface ModeBar {
  /** "Editing:", drawn before the choices. */
  readonly lead: string;
  /** The group's accessible name. */
  readonly name: string;
  readonly choices: ReadonlyArray<ModeChoice>;
  /** Whether one mode is edited by itself, which fills the bar. */
  readonly one: boolean;
}

/**
 * The bar. A press keeps focus on its choice, since the bar stays drawn as the mode changes.
 *
 * @param bar - What it shows
 * @returns The bar
 */
export function modeBar(bar: ModeBar): TemplateResult {
  return html`<div class="mode-slot">
    <div class="mode-bar${bar.one ? ' one' : ''}" role="group" aria-label=${bar.name}>
      <span class="mode-lead" aria-hidden="true">${bar.lead}</span>
      ${bar.choices.map(
        (choice) =>
          html`<button
            type="button"
            class="mode-choice"
            data-focus="mode:${choice.key}"
            aria-pressed=${String(choice.chosen)}
            aria-label=${choice.name ?? nothing}
            @click=${choice.onPick}
          >
            ${choice.label}
          </button>`,
      )}
    </div>
  </div>`;
}

/**
 * The line under the bar, saying what a change here reaches, and for one mode the switch that hides
 * what it takes from its layout.
 *
 * @param text - The line
 * @param only - The switch, for one mode
 * @returns The line
 */
export function modeLine(
  text: string,
  only?: { readonly label: string; readonly on: boolean; readonly onToggle: () => void },
): TemplateResult {
  return html`<div class="mode-line">
    <p class="page-line"><span>${text}</span></p>
    ${
      only === undefined
        ? nothing
        : html`<label class="mode-only">
            <input
              type="checkbox"
              data-focus="mode-only"
              .checked=${only.on}
              @change=${only.onToggle}
            />
            <span>${only.label}</span>
          </label>`
    }
  </div>`;
}

/**
 * Where a mode's page has nothing to show with only what differs asked for.
 *
 * @param text - What it says
 * @returns The line
 */
export const nothingApart = (text: string): TemplateResult =>
  html`<p class="page-line mode-none"><span>${text}</span></p>`;
