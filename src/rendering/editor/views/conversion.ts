/**
 * Converting an existing card on the editor's pages (backlog item 822): the landing's line, the
 * review's candidates with their before and after, the choice for a picture several calendars
 * carry, and the one-press shortcut a calendar's or a shared space's page offers. Templates only,
 * as `people.ts` beside it: each takes what it shows and what to call. What a candidate is and
 * what it changes comes from `conversion.ts`; what an action does is the element's.
 */

import { mdiAccountOutline, mdiCheck } from '@mdi/js';
import { type TemplateResult, html, nothing } from 'lit';
import { repeat } from 'lit/directives/repeat.js';

import { type TextButton, textButton } from './calendars';
import { icon } from './icon';

/** One side of a preview: the chip, the lane and the color, as drawn. */
export interface PreviewSide {
  /** The chip's name. */
  readonly name: string;
  /** The chip's face, where it draws one. */
  readonly face?: TemplateResult;
  /** A color to paint, where the editor can paint it. */
  readonly paint?: string;
  /** The color in words. */
  readonly color: string;
  /** The lane's name, or how the lanes go. */
  readonly lane: string;
}

/** What a preview's rows and columns are called. */
export interface PreviewLabels {
  readonly now: string;
  readonly after: string;
  readonly chip: string;
  readonly lane: string;
  readonly color: string;
}

/**
 * A chip as the preview draws it: its face or a dot in its color, then its name.
 *
 * @param side - What it shows
 * @returns The chip
 */
function chip(side: PreviewSide): TemplateResult {
  return html`<span class="conversion-chip"
    >${
      side.face ??
      html`<span
        class="color-dot${side.paint === undefined ? ' crossed' : ''}"
        style=${side.paint === undefined ? '' : `--dot: ${side.paint}`}
        aria-hidden="true"
      ></span>`
    }<span>${side.name}</span></span
  >`;
}

/**
 * A color as the preview names it: a dot where it can be painted, then its words.
 *
 * @param side - What it shows
 * @returns The color
 */
function color(side: PreviewSide): TemplateResult {
  return html`<span class="conversion-chip"
    ><span
      class="color-dot${side.paint === undefined ? ' crossed' : ''}"
      style=${side.paint === undefined ? '' : `--dot: ${side.paint}`}
      aria-hidden="true"
    ></span
    ><span>${side.color}</span></span
  >`;
}

/**
 * A candidate's before and after: its chip, its lane and its color, now and once converted.
 *
 * @param labels - What the rows and columns are called
 * @param now - As it is drawn now
 * @param after - As it would be drawn
 * @returns The table
 */
export function preview(
  labels: PreviewLabels,
  now: PreviewSide,
  after: PreviewSide,
): TemplateResult {
  return html`<table class="conversion-preview">
    <thead>
      <tr>
        <td></td>
        <th scope="col">${labels.now}</th>
        <th scope="col">${labels.after}</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <th scope="row">${labels.chip}</th>
        <td>${chip(now)}</td>
        <td>${chip(after)}</td>
      </tr>
      <tr>
        <th scope="row">${labels.lane}</th>
        <td>${now.lane}</td>
        <td>${after.lane}</td>
      </tr>
      <tr>
        <th scope="row">${labels.color}</th>
        <td>${color(now)}</td>
        <td>${color(after)}</td>
      </tr>
    </tbody>
  </table>`;
}

/**
 * The landing's line, under the Calendars heading: how many calendars look like people, Review
 * and Not Now.
 *
 * @param text - "3 calendars look like people"
 * @param review - Review
 * @param decline - Not Now
 * @returns The line
 */
export function landingLine(text: string, review: TextButton, decline: TextButton): TemplateResult {
  return html`<div class="started-with conversion-line" data-conversion-line>
    ${icon(mdiAccountOutline)}<span>${text}</span> ${textButton(review)} ${textButton(decline)}
  </div>`;
}

/** One candidate the review lists. */
export interface CandidateModel {
  readonly key: string;
  /** "Make Anna a Person": the choice's words. */
  readonly title: string;
  readonly checked: boolean;
  readonly preview: TemplateResult;
  /** What it changes besides the face, one sentence each. */
  readonly changes: ReadonlyArray<string>;
  /** "Chores comes with it…", one sentence per list. */
  readonly comes: ReadonlyArray<string>;
  /** Picked or unpicked; absent where it is chosen with others (a shared picture). */
  readonly onToggle?: (checked: boolean) => void;
}

/**
 * A candidate: its choice, then its before and after, what else it changes and the lists that
 * come with it.
 *
 * @param model - What it shows
 * @returns The candidate
 */
function candidate(model: CandidateModel): TemplateResult {
  const head = model.onToggle
    ? html`<label class="chip-choice">
        <input
          type="checkbox"
          data-focus=${`conversion:${model.key}`}
          .checked=${model.checked}
          @change=${(event: Event) =>
            model.onToggle!((event.currentTarget as HTMLInputElement).checked)}
        />
        ${model.checked ? icon(mdiCheck) : nothing}<span>${model.title}</span>
      </label>`
    : html`<span class="cal-title">${model.title}</span>`;
  return html`<div class="conversion-candidate" data-candidate=${model.key}>
    ${head} ${model.preview}
    ${
      model.changes.length + model.comes.length === 0
        ? nothing
        : html`<ul class="conversion-changes">
            ${[...model.changes, ...model.comes].map((line) => html`<li>${line}</li>`)}
          </ul>`
    }
  </div>`;
}

/**
 * Candidates, one after another.
 *
 * @param models - The candidates
 * @returns The list
 */
export function candidates(models: ReadonlyArray<CandidateModel>): TemplateResult {
  return html`<div class="conversion-candidates">
    ${repeat(
      models,
      (model) => model.key,
      (model) => candidate(model),
    )}
  </div>`;
}

/** One way to convert the calendars a picture is on. */
export interface SharedOption {
  readonly value: string;
  readonly label: string;
}

/**
 * The choice for a picture several calendars carry: leave them, a person each, or one person,
 * then what the choice made would draw.
 *
 * @param name - The radios' name, unique on the page
 * @param legend - "Anna's picture is on Anna and Work."
 * @param options - The choices
 * @param value - The choice made
 * @param onPick - A choice was made
 * @param shown - What the choice made would draw, its candidates
 * @returns The group
 */
export function sharedChoice(
  name: string,
  legend: string,
  options: ReadonlyArray<SharedOption>,
  value: string,
  onPick: (value: string) => void,
  shown: ReadonlyArray<CandidateModel>,
): TemplateResult {
  return html`<fieldset class="field chips conversion-shared" data-shared=${name} tabindex="-1">
    <legend class="label">${legend}</legend>
    <div class="chip-choices">
      ${options.map(
        (option) =>
          html`<label class="chip-choice">
            <input
              type="radio"
              name=${name}
              value=${option.value}
              data-focus=${`${name}:${option.value}`}
              .checked=${option.value === value}
              @change=${() => onPick(option.value)}
            />
            ${option.value === value ? icon(mdiCheck) : nothing}<span>${option.label}</span>
          </label>`,
      )}
    </div>
    ${shown.length === 0 ? nothing : candidates(shown)}
  </fieldset>`;
}

/**
 * A one-press shortcut on a calendar's or a shared space's page: what it is, its before and
 * after, what else it changes, and its button.
 *
 * @param line - "This calendar shows Anna's picture."
 * @param model - The before and after, and what else changes
 * @param button - "Make Anna a Person"
 * @returns The block
 */
export function shortcut(
  line: string,
  model: Pick<CandidateModel, 'preview' | 'changes' | 'comes'>,
  button: TextButton,
): TemplateResult {
  return html`<div class="people-belongs conversion-shortcut" data-conversion-shortcut>
    <span class="cal-text">
      <span class="cal-summary">${line}</span>
      ${model.preview}
      ${
        model.changes.length + model.comes.length === 0
          ? nothing
          : html`<ul class="conversion-changes">
              ${[...model.changes, ...model.comes].map((each) => html`<li>${each}</li>`)}
            </ul>`
      }
    </span>
    ${textButton(button, ' link-button')}
  </div>`;
}
