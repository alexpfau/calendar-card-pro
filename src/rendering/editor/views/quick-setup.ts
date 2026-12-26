/**
 * Quick Setup's templates: the examples as one card of rows, each with its icon and a link to its
 * Example Story, the lists of answers, and the review's cards. Templates only, as `split.ts`: each takes what it shows and what to call. The
 * header, progress bar, notes and actions are the step-by-step tasks' shared ones (`wizard.ts`).
 */

import {
  mdiAccountGroup,
  mdiCakeVariant,
  mdiCalendarMultiple,
  mdiChevronDown,
  mdiFormatListBulleted,
  mdiFullscreen,
  mdiHomeHeart,
  mdiOpenInNew,
  mdiTimelineClockOutline,
  mdiWrenchClock,
} from '@mdi/js';
import { type TemplateResult, html, nothing } from 'lit';
import { live } from 'lit/directives/live.js';
import { repeat } from 'lit/directives/repeat.js';
import { styleMap } from 'lit/directives/style-map.js';

import { renderPicture } from '../../picture';
import type { StoryId } from '../stories';
import { icon } from './icon';

/** Each example's icon, kept here so the paths stay in the editor's bundle. */
const STORY_ICONS: Readonly<Record<StoryId, string>> = {
  simple_agenda: mdiFormatListBulleted,
  family_hub: mdiHomeHeart,
  team_and_todos: mdiAccountGroup,
  year_on_the_wall: mdiCalendarMultiple,
  small_card_big_picture: mdiFullscreen,
  now_and_next: mdiTimelineClockOutline,
  birthdays_and_holidays: mdiCakeVariant,
  house_log: mdiWrenchClock,
};

/** One example as its row draws it. */
export interface StoryChoice {
  readonly id: StoryId;
  readonly name: string;
  /** What it is best for: "What is on now and what comes next". */
  readonly bestFor: string;
  /** Where it fits: "A small tile on a phone". */
  readonly space: string;
  /** Its Example Story on the docs site. */
  readonly href: string;
  /** The link's name: "Read about Now & Next". */
  readonly readName: string;
  readonly picked: boolean;
  readonly onPick: () => void;
}

/**
 * The examples, one row each in one card: a radio mark, the example's icon, its name and its two
 * lines, then ↗ to its Example Story. Each row's choice is a toggle button, pressed when picked,
 * and the link is a stop of its own beside it.
 *
 * @param stories - The examples, in order
 * @returns The card
 */
export function storyOptions(stories: ReadonlyArray<StoryChoice>): TemplateResult {
  return html`<div class="wizard-options quick-setup-stories">
    ${stories.map(
      (story) =>
        html`<div class="wizard-option story-option${story.picked ? ' checked' : ''}">
          <button
            type="button"
            class="story-tile"
            data-story=${story.id}
            aria-pressed=${story.picked ? 'true' : 'false'}
            @click=${story.onPick}
          >
            <span class="story-radio" aria-hidden="true"></span>
            <span class="story-icon" aria-hidden="true">${icon(STORY_ICONS[story.id])}</span>
            <span class="story-text">
              <span class="story-name">${story.name}</span>
              <span class="story-detail">${story.bestFor}</span>
              <span class="story-detail">${story.space}</span>
            </span>
          </button>
          <a
            class="icon-button story-link"
            href=${story.href}
            target="_blank"
            rel="noopener noreferrer"
            title=${story.readName}
            >${icon(mdiOpenInNew)}<span class="visually-hidden">${story.readName}</span></a
          >
        </div>`,
    )}
  </div>`;
}

/**
 * The calendars an example colors, each with its swatch: "● Anna ● Ben", on the calendars step and
 * in the review, so the colors are seen before Apply rather than found after it. People and shared
 * spaces stand one under the other, each with what it holds.
 *
 * @param items - Each one's name, its color, and what it holds where that is said
 * @returns The list
 */
export function swatches(
  items: ReadonlyArray<{
    readonly name: string;
    readonly color: string;
    readonly holds?: string;
  }>,
): TemplateResult {
  const isListed = items.some(({ holds }) => holds !== undefined);
  return html`<ul class="quick-setup-swatches${isListed ? ' listed' : ''}">
    ${items.map(
      ({ name, color, holds }) =>
        html`<li>
          <span class="cal-dot" aria-hidden="true" style=${styleMap({ '--cal-dot': color })}></span
          >${holds === undefined ? name : html`<span>${name}: ${holds}</span>`}
        </li>`,
    )}
  </ul>`;
}

/** Someone who uses the card, as their row draws them. */
export interface MemberRow {
  readonly key: number;
  readonly name: string;
  readonly avatar: TemplateResult;
  /** Their calendars and lists, or that they have none. */
  readonly line: unknown;
  readonly editName: string;
  readonly open: boolean;
  /** What is asked about them, while the row is open. */
  readonly body?: TemplateResult;
  readonly onToggle: () => void;
}

/**
 * Who uses the card, a row each in one card, opened one at a time.
 *
 * @param rows - The rows, in order
 * @returns The card
 */
export function memberRows(rows: ReadonlyArray<MemberRow>): TemplateResult {
  return html`<div class="wizard-options quick-setup-people">
    ${repeat(
      rows,
      (row) => row.key,
      (row) =>
        html`<div class="wizard-option member${row.open ? ' open' : ''}" data-member=${row.key}>
          <button
            type="button"
            class="story-tile member-row"
            data-focus=${`quick-setup-member:${row.key}`}
            aria-expanded=${row.open ? 'true' : 'false'}
            aria-label=${row.editName}
            @click=${row.onToggle}
          >
            ${row.avatar}
            <span class="story-text">
              <span class="story-name">${row.name}</span>
              <span class="story-detail profile-children">${row.line}</span>
            </span>
            ${icon(mdiChevronDown, 'member-chevron')}
          </button>
          ${row.body === undefined ? nothing : html`<div class="member-body">${row.body}</div>`}
        </div>`,
    )}
  </div>`;
}

/** One part of a step, under a heading of its own. */
export interface StepPart {
  readonly id: string;
  readonly title: string;
  readonly note?: string;
  readonly body: unknown;
}

/**
 * A part of a step: its heading, its line and what it asks.
 *
 * @param part - What it shows
 * @returns The part
 */
export function stepPart(part: StepPart): TemplateResult {
  return html`<section class="quick-setup-part" aria-labelledby=${`quick-setup-${part.id}`}>
    <h3 class="quick-setup-heading" id=${`quick-setup-${part.id}`}>${part.title}</h3>
    ${part.note === undefined ? nothing : html`<p class="hint">${part.note}</p>`} ${part.body}
  </section>`;
}

/** One answer of a list. */
export interface Answer {
  readonly value: string;
  readonly label: string;
  readonly line?: string;
  readonly image?: string;
}

/**
 * A question answered by one of a few: native radios as rows of one card, each with its picture where
 * it has one, its name and its line.
 *
 * @param name - The radios' name
 * @param legend - The question, read as the group's name
 * @param answers - The answers, in order
 * @param value - The one given
 * @param onPick - Another was picked
 * @returns The list
 */
export function answerList(
  name: string,
  legend: string,
  answers: ReadonlyArray<Answer>,
  value: string,
  onPick: (value: string) => void,
): TemplateResult {
  return html`<div class="wizard-options" role="radiogroup" aria-label=${legend}>
    ${answers.map(
      (answer) =>
        html`<div class="wizard-option answer${answer.value === value ? ' checked' : ''}">
          <label class="answer-row">
            <input
              type="radio"
              name=${`quick-setup-${name}`}
              value=${answer.value}
              data-focus=${`quick-setup-${name}:${answer.value}`}
              .checked=${live(answer.value === value)}
              @change=${() => onPick(answer.value)}
            />
            ${
              answer.image === undefined
                ? nothing
                : renderPicture(answer.image, { className: 'display-image', alt: '' })
            }
            <span class="story-text">
              <span class="story-name">${answer.label}</span>
              ${answer.line === undefined ? nothing : html`<span class="story-detail">${answer.line}</span>`}
            </span>
          </label>
        </div>`,
    )}
  </div>`;
}

/** Some of the review's rows, under the place where they are changed later. */
export interface ReviewGroup {
  /** "Whole Card › Card & Header"; none for what no page holds. */
  readonly place?: string;
  readonly rows: ReadonlyArray<readonly [term: string, value: unknown]>;
}

/**
 * The review's rows, each group under its place.
 *
 * @param groups - The groups, in order
 * @returns The groups
 */
export function reviewGroups(groups: ReadonlyArray<ReviewGroup>): TemplateResult {
  return html`<div class="quick-setup-groups">
    ${groups.map(
      ({ place, rows }) =>
        html`<section class="quick-setup-group">
          ${place === undefined ? nothing : html`<h3 class="quick-setup-place">${place}</h3>`}
          <dl class="quick-setup-review">
            ${rows.map(
              ([term, value]) =>
                html`<div>
                  <dt>${term}</dt>
                  <dd>${value}</dd>
                </div>`,
            )}
          </dl>
        </section>`,
    )}
  </div>`;
}

/**
 * A part of the review folded to one line until it is opened.
 *
 * @param id - Its name for tests and focus
 * @param title - The line
 * @param body - What it holds
 * @returns The part
 */
export function foldedPart(id: string, title: string, body: unknown): TemplateResult {
  return html`<details class="quick-setup-folded wizard-card" data-quick-setup-folded=${id}>
    <summary class="quick-setup-fold">${title}${icon(mdiChevronDown)}</summary>
    ${body}
  </details>`;
}

/**
 * The card as YAML, to read and to copy.
 *
 * @param text - The YAML
 * @param name - What it is, for assistive technology
 * @returns The block, which the keyboard can scroll
 */
export function yamlBlock(text: string, name: string): TemplateResult {
  // A break inside the block would be drawn, so the template stays on one line.
  // prettier-ignore
  return html`<pre class="quick-setup-yaml" tabindex="0" role="region" aria-label=${name}>${text}</pre>`;
}
