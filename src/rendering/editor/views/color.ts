/**
 * The composed color control (D13): closed, a swatch of the color in use, its name and what is
 * chosen; open, the field's own rows, Home Assistant's named swatches and Custom, with the YAML
 * line under them. A template only: what each row means and writes is the element's
 * (`colors.ts`, `element.ts`).
 */

import {
  mdiCheck,
  mdiClose,
  mdiHomeAssistant,
  mdiMenuDown,
  mdiMenuUp,
  mdiPalette,
  mdiPlus,
} from '@mdi/js';
import { type TemplateResult, html, nothing } from 'lit';

import { icon } from './icon';

/** One row above the swatches. */
export interface ColorRow {
  readonly key: string;
  readonly label: string;
  readonly description?: string;
  readonly checked: boolean;
  /** The color its swatch shows; else Home Assistant's mark, for Follow Home Assistant. */
  readonly color?: string;
  readonly onPick: () => void;
}

/** One of Home Assistant's named colors. */
export interface ColorSwatch {
  readonly token: string;
  readonly name: string;
  readonly color: string;
  readonly checked: boolean;
  readonly onPick: () => void;
}

/**
 * The swatch after Home Assistant's (DESIGN A28): a color of the user's own. Where one is chosen it
 * draws it, checked; otherwise it is a plus. Either way pressing it opens the browser's own color
 * picker, starting at the color shown, and the color picked is written.
 */
export interface CustomSwatch {
  /** Its name, for the tip and the picker's label: "Custom color". */
  readonly name: string;
  /** The color it shows: the one chosen, where it is the user's own and the browser can draw it. */
  readonly color?: string;
  readonly checked: boolean;
  /** Where the picker starts, `#rrggbb`. */
  readonly hex: string;
  readonly onPick: (hex: string) => void;
}

/** The swatches pressed while their picker was open, whose press closed it (`customSwatch`). */
const closingPress = new WeakSet<Element>();

/** The pickers `:open` matched at the last frame, watched while they show (`watchPicker`). */
const seenOpen = new WeakSet<HTMLInputElement>();

/** The pickers a press or a key opened and nothing has closed since, where `:open` is unknown. */
const pickerOpened = new WeakSet<HTMLInputElement>();

/** How many frames a picker may take to show after the input's activation. */
const OPENING_FRAMES = 10;

/**
 * Whether `:open` matches a color input, or undefined where the browser does not know it.
 *
 * @param input - The swatch's color input
 * @returns True while its picker shows, by the browser's own account
 */
function matchesOpen(input: HTMLInputElement): boolean | undefined {
  try {
    return input.matches(':open');
  } catch {
    return undefined;
  }
}

/**
 * Follows a picker the input's activation opened, a frame at a time, for as long as it shows.
 * Chrome closes its picker as a press reaches the page, before the press's first event, so
 * `:open` no longer matches there: what the last frame saw is what tells a press that closed it.
 * A picker closed any other way, as Escape closes it, is seen closed one frame later. Where
 * `:open` is unknown, the picker counts as open until the input loses focus or a value or key
 * says it closed.
 *
 * @param input - The swatch's color input, just activated
 */
function watchPicker(input: HTMLInputElement): void {
  if (matchesOpen(input) === undefined) {
    pickerOpened.add(input);
    return;
  }
  let frames = 0;
  const look = () => {
    frames += 1;
    if (input.isConnected && matchesOpen(input) === true) seenOpen.add(input);
    else if (seenOpen.has(input) || frames > OPENING_FRAMES || !input.isConnected) {
      seenOpen.delete(input);
      return;
    }
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}

/**
 * Whether a color input's picker shows, or showed until the press now starting closed it.
 *
 * @param input - The swatch's color input
 * @returns True where a press on the swatch closes the picker
 */
function pickerShowing(input: HTMLInputElement): boolean {
  const open = matchesOpen(input);
  if (open !== undefined) return open || seenOpen.has(input);
  const root = input.getRootNode() as Document | ShadowRoot;
  return pickerOpened.has(input) && root.activeElement === input;
}

/**
 * Notes, as a press starts, whether it lands on the swatch while its picker shows. The browser
 * closes the picker at that press, and the label's click would then open it again at once.
 *
 * @param event - The label's `pointerdown`
 */
function notePress(event: PointerEvent): void {
  const label = event.currentTarget as HTMLLabelElement;
  const input = label.querySelector('input');
  if (input !== null && pickerShowing(input)) closingPress.add(label);
  else closingPress.delete(label);
}

/**
 * Keeps a press that closed the picker from opening it again: the label's click is not passed on
 * to the input, so pressing the swatch while its picker shows closes it, as a press anywhere
 * else does. Only the click of that press: one no pointer made (a script's) goes through.
 *
 * @param event - The label's `click`
 */
function closeOnly(event: MouseEvent): void {
  if (event.target instanceof HTMLInputElement) return;
  const label = event.currentTarget as HTMLLabelElement;
  if (closingPress.delete(label) && event.detail > 0) event.preventDefault();
}

/**
 * Escape while the picker shows is the picker's: the editor would otherwise also take it, and close
 * what holds the swatch or go Back. Where `:open` is unknown, Escape and Enter close the picker.
 *
 * @param event - The input's `keydown`
 */
function pickerKey(event: KeyboardEvent): void {
  const input = event.currentTarget as HTMLInputElement;
  if (event.key === 'Escape' && matchesOpen(input) === true) event.stopPropagation();
  if (event.key === 'Escape' || event.key === 'Enter') pickerOpened.delete(input);
}

/**
 * Forgets a picker opened where `:open` is unknown, once a value or the loss of focus closes it.
 *
 * @param event - The input's `blur` or `change`
 */
function pickerClosed(event: Event): void {
  pickerOpened.delete(event.currentTarget as HTMLInputElement);
}

/**
 * The swatch of a color of the user's own, opening the browser's color picker; pressed again while
 * the picker shows, it closes it.
 *
 * @param swatch - What it shows
 * @param focusKey - Its `data-focus`, where the caller keys focus by it
 * @returns The swatch
 */
export function customSwatch(swatch: CustomSwatch, focusKey?: string): TemplateResult {
  return html`<label
    class="color-swatch custom-swatch${swatch.color === undefined ? ' add' : ''}"
    data-swatch="custom"
    style=${swatch.color === undefined ? nothing : `--dot: ${swatch.color}`}
    @pointerdown=${notePress}
    @click=${closeOnly}
  >
    <input
      type="color"
      aria-label=${swatch.name}
      data-focus=${focusKey ?? nothing}
      .value=${swatch.hex}
      @click=${(event: Event) => watchPicker(event.currentTarget as HTMLInputElement)}
      @keydown=${pickerKey}
      @blur=${pickerClosed}
      @change=${(event: Event) => {
        pickerClosed(event);
        swatch.onPick((event.target as HTMLInputElement).value);
      }}
    />
    <span class="color-dot" aria-hidden="true">
      ${swatch.checked ? icon(mdiCheck) : swatch.color === undefined ? icon(mdiPlus) : nothing}
    </span>
    <span class="color-tip" aria-hidden="true">${swatch.name}</span>
  </label>`;
}

/** Everything the control shows. */
export interface ColorControlView {
  /** The radio group's name and the base of its ids, unique on the page. */
  readonly id: string;
  /** What Escape and Undo focus: the closed control's button. */
  readonly focusKey: string;
  /** The field's name: "Accent Color". */
  readonly name: string;
  /** The choice's name: "Pink". */
  readonly value: string;
  /** The button's accessible name: "Accent Color, Pink". */
  readonly accessibleName: string;
  /** The color its swatch shows; undefined for one the card cannot draw, shown crossed out. */
  readonly color?: string;
  readonly open: boolean;
  readonly onToggle: () => void;
  /** ✕ beside an entry's own color. */
  readonly remove?: { readonly label: string; readonly onRemove: () => void };
  readonly rows: ReadonlyArray<ColorRow>;
  readonly swatchesLabel: string;
  readonly swatches: ReadonlyArray<ColorSwatch>;
  /** The swatch of a color of the user's own, after Home Assistant's. */
  readonly customSwatch?: CustomSwatch;
  readonly custom: {
    readonly label: string;
    readonly description: string;
    readonly checked: boolean;
    readonly onPick: () => void;
  };
  /** Custom's text field, while Custom is chosen: the form, its live swatch and its flag. */
  readonly field?: {
    readonly form: TemplateResult;
    readonly color?: string;
    readonly invalid?: string;
    readonly kept?: string;
  };
  /** The field's helper, under the control. */
  readonly helper?: string;
  /** Its state words, under the helper. */
  readonly words?: string;
  /** The configuration as written: the line, or what stands for none, and the kept note. */
  readonly yaml: { readonly line?: string; readonly none: string };
}

/**
 * A round swatch, crossed out where there is no color to show.
 *
 * @param color - The CSS color, if any
 * @param extra - A class beside `color-dot`
 * @returns The swatch
 */
function dot(color: string | undefined, extra = ''): TemplateResult {
  return color === undefined
    ? html`<span class="color-dot crossed ${extra}" aria-hidden="true"></span>`
    : html`<span class="color-dot ${extra}" style="--dot: ${color}" aria-hidden="true"></span>`;
}

/**
 * The control.
 *
 * @param view - What it shows
 * @returns The control
 */
export function colorControl(view: ColorControlView): TemplateResult {
  const radio = (checked: boolean, onPick: () => void, label?: string) =>
    html`<input
      type="radio"
      name=${view.id}
      aria-label=${label ?? nothing}
      .checked=${checked}
      @change=${onPick}
    />`;
  return html`<div class="color-control${view.open ? ' open' : ''}">
    <div class="color-head">
      <button
        type="button"
        class="color-toggle"
        data-focus=${view.focusKey}
        aria-expanded=${view.open ? 'true' : 'false'}
        aria-label=${view.accessibleName}
        @click=${view.onToggle}
      >
        ${dot(view.color)}
        <span class="color-text">
          <span class="color-name">${view.name}</span>
          <span class="color-value">${view.value}</span>
        </span>
        ${icon(view.open ? mdiMenuUp : mdiMenuDown)}
      </button>
      ${
        view.remove
          ? html`<button
              type="button"
              class="icon-button"
              aria-label=${view.remove.label}
              @click=${view.remove.onRemove}
            >
              ${icon(mdiClose)}
            </button>`
          : nothing
      }
    </div>
    ${
      view.open
        ? html`<fieldset class="color-panel">
            <legend class="live-region">${view.name}</legend>
            ${view.rows.map(
              (row) =>
                html`<label class="color-row" data-color-row=${row.key}>
                  ${radio(row.checked, row.onPick)}
                  ${
                    row.color === undefined
                      ? html`<span class="color-mark">${icon(mdiHomeAssistant)}</span>`
                      : dot(row.color)
                  }
                  <span class="display-text">
                    <span class="color-row-label">${row.label}</span>
                    ${
                      row.description
                        ? html`<span class="display-description">${row.description}</span>`
                        : nothing
                    }
                  </span>
                  ${row.checked ? icon(mdiCheck, 'color-check') : nothing}
                </label>`,
            )}
            <fieldset class="color-swatches">
              <legend class="live-region">${view.swatchesLabel}</legend>
              ${view.swatches.map(
                (swatch) =>
                  html`<label
                    class="color-swatch"
                    data-swatch=${swatch.token}
                    style="--dot: ${swatch.color}"
                  >
                    ${radio(swatch.checked, swatch.onPick, swatch.name)}
                    <span class="color-dot" aria-hidden="true">
                      ${swatch.checked ? icon(mdiCheck) : nothing}
                    </span>
                    <span class="color-tip" aria-hidden="true">${swatch.name}</span>
                  </label>`,
              )}
              ${view.customSwatch ? customSwatch(view.customSwatch) : nothing}
            </fieldset>
            ${customColor(view)}
            <p class="color-yaml">
              <span class="color-yaml-label">YAML</span>
              ${
                view.yaml.line === undefined
                  ? html`<span>${view.yaml.none}</span>`
                  : html`<code>${view.yaml.line}</code>`
              }
            </p>
          </fieldset>`
        : nothing
    }
    ${view.helper ? html`<p class="hint">${view.helper}</p>` : nothing}
    ${view.words ? html`<p class="hint color-words">${view.words}</p>` : nothing}
  </div>`;
}

/** The Custom row and its open editor, shared with the always-visible profile palettes. */
export function customColor(
  view: Pick<ColorControlView, 'id' | 'custom' | 'field'>,
  focusKey?: string,
  profileDraftKey?: string,
): TemplateResult {
  // An already selected radio does not fire change when reopening its dismissed field.
  const reopen = profileDraftKey !== undefined && view.custom.checked && !view.field;
  return html`<label class="color-row" data-color-row="custom">
      <input
        type="radio"
        name=${view.id}
        data-focus=${focusKey ?? nothing}
        data-profile-custom-open=${(view.field && profileDraftKey) ?? nothing}
        .checked=${view.custom.checked}
        @change=${view.custom.onPick}
        @click=${reopen ? view.custom.onPick : nothing}
        @keydown=${
          reopen
            ? (event: KeyboardEvent) => {
                if (event.key !== ' ' && event.key !== 'Enter') return;
                event.preventDefault();
                view.custom.onPick();
              }
            : nothing
        }
      />
      <span class="color-mark">${icon(mdiPalette)}</span>
      <span class="display-text">
        <span class="color-row-label">${view.custom.label}</span>
        <span class="display-description">${view.custom.description}</span>
      </span>
      ${view.custom.checked ? icon(mdiCheck, 'color-check') : nothing}
    </label>
    ${
      view.field
        ? html`<div class="color-custom">
            ${dot(view.field.color, 'live')} ${view.field.form}
            ${
              view.field.invalid
                ? html`<div class="color-invalid" role="status">
                    <div>${view.field.invalid}</div>
                    ${
                      view.field.kept
                        ? html`<div class="hint color-kept">${view.field.kept}</div>`
                        : nothing
                    }
                  </div>`
                : nothing
            }
          </div>`
        : nothing
    }`;
}
