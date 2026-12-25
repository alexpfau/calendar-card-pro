/**
 * Now & Next (backlog item 785): two lines above today's days saying what is on and what comes next,
 * for a glance across a room. What they say is `utils/now-next.ts`'s; how large they are is the
 * stylesheet's alone, from the card's width, so nothing drawn here is ever measured.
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

/** What the card knows of today, for the lines to say. */
export interface NowNextContent extends NowNext {
  readonly now: Date;
  /** The names of the calendars that could not be loaded, which take "free" away. */
  readonly failed: ReadonlyArray<string>;
  /** Whether a calendar has yet to answer, so nothing can be said of a free moment. */
  readonly waits: boolean;
}

/** How the card draws the lines. */
export interface NowNextOptions {
  /** The card's own configuration, no layout's, so a switch of layouts leaves the lines as they are. */
  readonly config: Types.Config;
  readonly language: string;
  readonly hass?: Types.Hass | null;
  /** Whether each event is a tap target of its own. */
  readonly eventsTappable: boolean;
  /** Opens today's panel from "+2 now". */
  more(button: HTMLElement): void;
}

/**
 * Whether the lines hold anything to press.
 *
 * @param content - What they say
 * @param eventsTappable - Whether each event is a tap target
 * @returns True where they do
 */
export function nowNextTakesPresses(
  { running, next }: NowNextContent,
  eventsTappable: boolean,
): boolean {
  return running.length > NAMED || (eventsTappable && (running.length > 0 || next !== undefined));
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
 * @param word - "Now" or "Next", which its name begins with
 * @param before - What the line says ahead of it: the day and the time it begins
 * @param after - What the line says after it: the time it runs until
 * @param options - How the card draws it
 * @returns The event, a button where events answer a tap
 */
function renderEvent(
  event: Types.CalendarEventData,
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

/** An event's key, so a press or focus on one never becomes another's as one ends. */
const keyOf = (event: Types.CalendarEventData) =>
  JSON.stringify([event._entityId, event.summary, wholeSpan(event)?.start]);

/** What Now says: the events in progress, that today is free or until when, or who is missing. */
function renderNow(
  { running, next, now, failed, waits }: NowNextContent,
  word: string,
  options: NowNextOptions,
): TemplateResult | undefined {
  const { config, language, hass } = options;
  const strings = Localize.getTranslations(language);
  const mark = TextDirection.languageMark(language, hass);
  const inOwnDirection = (text: string) => TextDirection.inLanguageDirection(text, mark);
  const until = (words: string, date: Date) =>
    inOwnDirection(
      words.replace('{time}', () => EventLine.clockReading(date, config, language, hass)),
    );
  if (running.length > 0) {
    const more = inOwnDirection(strings.moreNow.replace('{count}', String(running.length - NAMED)));
    const named = running.slice(0, NAMED);
    const line = (event: Types.CalendarEventData) =>
      renderEvent(event, word, [], until(strings.untilTime, wholeSpan(event)!.end), options);
    if (running.length <= NAMED) return html`${repeat(named, keyOf, line)}`;
    // The count stays beside the last one named, wherever the width puts that.
    return html`${repeat(named.slice(0, -1), keyOf, line)}
      <div class="now-next-last">
        ${repeat(named.slice(-1), keyOf, line)}<button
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
        </button>
      </div>`;
  }
  if (failed.length > 0) {
    const rest = failed.length - NAMED;
    const names = failed.slice(0, NAMED).join(', ');
    return aroundName(strings.calendarUnavailable, rest > 0 ? `${names} +${rest}` : names);
  }
  if (waits) return undefined;
  const from = next && wholeSpan(next)!.start;
  return html`<span class="now-next-text"
    >${from && Zone.sameDay(from, now) ? until(strings.freeUntil, from) : inOwnDirection(strings.freeToday)}</span
  >`;
}

/**
 * The lines above today's days.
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
  const { next, now } = content;
  const words = {
    now: getNowString(language),
    next: Localize.getTranslations(language).comingNext,
  };
  const on = renderNow(content, words.now, options);
  const from = next && wholeSpan(next)!.start;
  if (!on && !from) return nothing;
  const day = from && !Zone.sameDay(from, now) ? Paging.dayTime(from, '', language, now, '') : '';
  const mark = TextDirection.languageMark(language, hass);
  const { event_font_size: text } = config;
  return html`<div
    class="now-next"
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
          ? html`<dt class="now-next-now">${words.now}${DOT}</dt>
              <dd>${on}</dd>`
          : nothing
      }${
        from
          ? html`<dt>${words.next}${DOT}</dt>
              <dd>
                ${renderEvent(
                  next,
                  words.next,
                  [day, EventLine.clockReading(from, config, language, hass)]
                    .filter(Boolean)
                    .map((text) => TextDirection.inLanguageDirection(text, mark)),
                  undefined,
                  options,
                )}
              </dd>`
          : nothing
      }
    </dl>
  </div>`;
}
