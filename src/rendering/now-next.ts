/**
 * Now & Next (backlog item 785): above today's days, what is on and what comes next, for a glance
 * across a room. What they say is `utils/now-next.ts`'s; how large they are is the
 * stylesheet's alone, from the card's width. `now-next-controller.ts` has what a draw changes: the
 * focus, and how many a low card names.
 */

import { TemplateResult, html, nothing } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import { styleMap } from 'lit/directives/style-map.js';

import * as Activation from './activation';
import * as EventLine from './event-line';
import { eventNames } from './grid-accessibility';
import * as Leaves from './leaves';
import * as Presentation from './presentation';
import { stopCardGesture } from './toolbar';
import * as Config from '../config/config';
import type * as Types from '../config/types';
import * as ViewConfig from '../config/view';
import { getNowString } from '../translations/dayjs';
import * as Localize from '../translations/localize';
import * as EntityColors from '../utils/entity-colors';
import { type NowNext, wholeSpan } from '../utils/now-next';
import * as Paging from '../utils/paging';
import * as TextDirection from '../utils/text-direction';
import * as Zone from '../utils/zone';

/** How many events in progress, and calendars that are missing, are named; the rest are counted. */
const NAMED = 2;

/** The room two events in progress need to stand side by side, in the lines' size: alone, and with "+2 now". */
export const SIDE_BY_SIDE: readonly [number, number] = [23.6, 27.6];

/** What the card knows of today, for the lines to say. */
export interface NowNextContent extends NowNext {
  readonly now: Date;
  /** The names of the calendars that could not be loaded, said where nothing seems to be on. */
  readonly failed: ReadonlyArray<string>;
}

/** How the card draws the lines. */
export interface NowNextOptions {
  /** The card's own configuration, no layout's, so a switch of layouts leaves the lines as they are. */
  readonly config: Types.Config;
  readonly language: string;
  readonly hass?: Types.Hass | null;
  /** Whether each event is a tap target of its own. */
  readonly eventsTappable: boolean;
  /** Whether one event in progress is named and the others counted, on a card too low for two. */
  readonly namesOne: boolean;
  /** Opens today's panel from "+2 now". */
  more(button: HTMLElement): void;
}

/**
 * Whether the lines hold anything to press.
 *
 * @param content - What they say
 * @param eventsTappable - Whether each event is a tap target
 * @param namesOne - Whether one event in progress is named and the others counted
 * @returns True where they do
 */
export function nowNextTakesPresses(
  { running, next }: NowNextContent,
  eventsTappable: boolean,
  namesOne: boolean,
): boolean {
  return (
    running.length > (namesOne ? 1 : NAMED) ||
    (eventsTappable && (running.length > 0 || next !== undefined))
  );
}

/** What sets two parts of a line apart. */
const DOT = html`<span class="now-next-dot"></span>`;

/** A color of the card's text, or the one it ships with where each event's own calendar decides it. */
const inkOf = (config: Types.Config, key: 'event_color' | 'time_color') =>
  EntityColors.isAccentTextSentinel(config[key]) ? Config.DEFAULT_CONFIG[key] : config[key];

/** Words around a name, the one part of them the line may cut: "{name} unavailable". */
function aroundName(words: string, name: string): TemplateResult {
  const [before, after] = words.split('{name}');
  return html`<span class="now-next-text"
    ><span class="now-next-words">${before}</span><span class="now-next-title">${name}</span
    ><span class="now-next-words">${after}</span></span
  >`;
}

/**
 * One event of a line: whose it is, its title, and its time before it or after.
 *
 * @param event - The event
 * @param key - Which event it is (`keysOf`)
 * @param word - "Now" or "Next", which its name begins with
 * @param before - What the line says ahead of it: the day and the time it begins
 * @param after - What the line says after it: the time it runs until
 * @param options - How the card draws it
 * @returns The event, a button where events answer a tap
 */
function renderEvent(
  event: Types.CalendarEventData,
  key: string,
  word: string,
  before: ReadonlyArray<string>,
  after: string | undefined,
  { config, language, hass, eventsTappable }: NowNextOptions,
): TemplateResult {
  const presentation = Presentation.buildEventPresentation(event, config, language, hass);
  const tap = Activation.eventTapTarget(event, presentation.entityAccentColor, eventsTappable);
  const names = Presentation.lineNames(event, presentation);
  const { labels, titleColor } = EventLine.lineLabels(
    event,
    presentation,
    hass,
    names !== undefined || tap !== undefined,
  );
  const said =
    tap &&
    EventLine.spokenLine(
      [
        word,
        ...before,
        event.summary,
        after,
        ...eventNames(event, presentation.contentParts, config, hass),
      ],
      language,
    );
  return html`<div
    class=${tap ? 'event now-next-event event-interactive' : 'event now-next-event'}
    data-now-next=${tap ? key : nothing}
    style=${styleMap({
      '--calendar-card-event-accent-bar-color': presentation.entityAccentColor,
      ...presentation.accentTextProperties,
    })}
    role=${tap ? 'button' : nothing}
    tabindex=${tap ? '0' : nothing}
    aria-label=${said ?? nothing}
    .calendarCardEventTap=${tap}
    .calendarCardDaySlot=${Activation.COVERED}
  >
    ${before.map((part) => html`<span class="now-next-time">${part}${DOT}</span>`)}<span
      class="now-next-what"
      >${Leaves.withHiddenLabelNames(
        tap ? undefined : names,
        labels === nothing ? nothing : html`<span class="now-next-label">${labels}</span>`,
      )}<span
        class="now-next-title"
        dir="auto"
        style=${titleColor ? styleMap({ color: titleColor }) : nothing}
        >${event.summary ?? ''}</span
      ></span
    >${after === undefined ? nothing : html`<span class="now-next-time">${DOT}${after}</span>`}
  </div>`;
}

/**
 * Which event each is, so a press or the focus on one never becomes another's as it ends: its
 * calendar's own id for it, or its title, and when it begins and ends. Two alike are told apart by
 * which comes first.
 */
function keysOf(): (event: Types.CalendarEventData) => string {
  const alike = new Map<string, number>();
  return (event) => {
    const { uid, recurrence_id } = event._source ?? event;
    const span = wholeSpan(event);
    const key = JSON.stringify([
      event._entityId,
      uid ?? event.summary,
      recurrence_id,
      span?.start,
      span?.end,
    ]);
    const nth = alike.get(key) ?? 0;
    alike.set(key, nth + 1);
    return `${key}${nth}`;
  };
}

/** What Now says: the events in progress. */
function renderNow(
  { running, now }: NowNextContent,
  word: string,
  options: NowNextOptions,
): TemplateResult {
  const { config, language, hass } = options;
  const strings = Localize.getTranslations(language);
  const mark = TextDirection.languageMark(language, hass);
  const inOwnDirection = (text: string) => TextDirection.inLanguageDirection(text, mark);
  const until = (date: Date) =>
    inOwnDirection(
      strings.untilTime.replace('{time}', () =>
        EventLine.clockReading(date, config, language, hass),
      ),
    );
  const named = running.slice(0, options.namesOne ? 1 : NAMED);
  const left = running.length - named.length;
  const more = inOwnDirection(strings.moreNow.replace('{count}', String(left)));
  const keyOf = keysOf();
  const keys = named.map(keyOf);
  // One list whatever the count, so each event keeps its element as others come and go. The count
  // stays beside the last one named, wherever the width puts that.
  return html`${repeat(
    named,
    (_event, at) => keys[at],
    (event, at) => {
      const counted = left > 0 && at === named.length - 1;
      return html`<div class=${counted ? 'now-next-item now-next-last' : 'now-next-item'}>
        ${renderEvent(event, keys[at], word, [], until(wholeSpan(event)!.end), options)}${
          counted
            ? html`<button
                class="summary-more"
                type="button"
                aria-label=${`${more}${strings.separator}${Leaves.dayName(now, language)}`}
                @pointerdown=${stopCardGesture}
                @click=${(ev: MouseEvent) => {
                  stopCardGesture(ev);
                  options.more(ev.currentTarget as HTMLElement);
                }}
                .calendarCardDaySlot=${Activation.COVERED}
              >
                ${more}
              </button>`
            : nothing
        }
      </div>`;
    },
  )}`;
}

/** Which calendars are missing: two of them by name, and how many more. */
function renderMissing(failed: ReadonlyArray<string>, language: string): TemplateResult {
  const rest = failed.length - NAMED;
  const names = failed.slice(0, NAMED).join(', ');
  const words = Localize.getTranslations(language).calendarUnavailable;
  return html`<div class="now-next-failed">
    ${aroundName(words, rest > 0 ? `${names} +${rest}` : names)}
  </div>`;
}

/**
 * The lines above today's days: Now while something is on, and Next while something is to come. With
 * nothing on, Next stands alone, and names after its event the calendars that could not be loaded,
 * as one of them may hold what is on.
 *
 * @param content - What is on, what comes next and which calendars are missing
 * @param options - How the card draws them
 * @returns The lines, or `nothing` where there is nothing to say
 */
export function renderNowNext(
  content: NowNextContent,
  options: NowNextOptions,
): TemplateResult | typeof nothing {
  const { config, language, hass } = options;
  const { running, next, now, failed } = content;
  const on = running.length > 0;
  const from = next && wholeSpan(next)!.start;
  if (!on && !from) return nothing;
  const strings = Localize.getTranslations(language);
  const words = { now: getNowString(language), next: on ? strings.comingNext : strings.upNext };
  const missing = !on && failed.length > 0 ? renderMissing(failed, language) : nothing;
  const day = from && !Zone.sameDay(from, now) ? Paging.dayTime(from, '', language, now, '') : '';
  const mark = TextDirection.languageMark(language, hass);
  const { event_font_size: text } = config;
  // Each word as wide as the longer of the two, so what follows both starts in one line.
  const line = (name: string, word: string, other: string, said: TemplateResult) =>
    html`<div class="now-next-line">
      <dt class=${name || nothing}>
        <span class="now-next-word" data-other=${on && from ? other : ''}>${word}</span>${DOT}
      </dt>
      <dd>${said}</dd>
    </div>`;
  const nextUp = (event: Types.CalendarEventData) =>
    renderEvent(
      event,
      keysOf()(event),
      words.next,
      [day, EventLine.clockReading(from!, config, language, hass)]
        .filter(Boolean)
        .map((text) => TextDirection.inLanguageDirection(text, mark)),
      undefined,
      options,
    );
  return html`<div
    class=${missing === nothing ? 'now-next' : 'now-next now-next-missing'}
    style=${styleMap({
      '--now-next-size': ViewConfig.scaleFontSize(text, 1.5),
      '--now-next-least': ViewConfig.scaleFontSize(text, 1.2),
      '--calendar-card-color-event': inkOf(config, 'event_color'),
      '--calendar-card-color-time': inkOf(config, 'time_color'),
    })}
  >
    <dl>
      ${
        on
          ? line('now-next-now', words.now, words.next, renderNow(content, words.now, options))
          : nothing
      }${
        from
          ? line('', words.next, words.now, html`${repeat([next], keysOf(), nextUp)}${missing}`)
          : nothing
      }
    </dl>
  </div>`;
}
