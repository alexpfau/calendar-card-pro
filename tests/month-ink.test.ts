/**
 * Month dims a date or a time once, and holds what it dims at 4.5:1 (RV3 20).
 *
 * Another month's dates stepped back to 45%, which read 3.0:1 on Home Assistant's default light
 * card and 3.7:1 on its dark one, and a narrow weekend's, already in the secondary text, stepped
 * back again to 2.0:1. A past event's time, already in the secondary text, took the past fade on
 * top of it, 2.7:1 and 3.1:1. Read from the stylesheet's text, as the other stylesheet tests are:
 * happy-dom composites no opacity.
 */
import { describe, expect, it } from 'vitest';

import { buildConfig } from './fixtures';
import { declarations } from './helpers/css-declarations';
import * as Config from '../src/config/config';
import * as ViewConfig from '../src/config/view';
import { ownTimeColor } from '../src/rendering/month';
import { cardStyles } from '../src/rendering/styles';

type Rgb = readonly [number, number, number];

const SHEET = declarations(cardStyles.cssText);

/** Home Assistant's default themes, as they draw in Chromium: text, secondary text, card. */
const THEMES: ReadonlyArray<{ name: string; text: Rgb; secondary: Rgb; card: Rgb }> = [
  { name: 'light', text: [20, 20, 20], secondary: [94, 94, 94], card: [255, 255, 255] },
  { name: 'dark', text: [225, 225, 225], secondary: [155, 155, 155], card: [28, 28, 28] },
];

const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const luminance = ([r, g, b]: Rgb) =>
  0.2126 * linear(r / 255) + 0.7152 * linear(g / 255) + 0.0722 * linear(b / 255);
const contrast = (a: Rgb, b: Rgb) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const over = (top: Rgb, alpha: number, under: Rgb): Rgb =>
  top.map((c, i) => c * alpha + under[i] * (1 - alpha)) as unknown as Rgb;

/** The one plain declaration of a property under a selector. */
function value(selector: string, property: string): string | undefined {
  const found = SHEET.filter(
    (d) => d.at.length === 0 && d.selectors.includes(selector) && d.property === property,
  );
  expect(found.length).toBeLessThanOrEqual(1);
  return found[0]?.value;
}

describe('Month’s dimmed dates and times (RV3 20)', () => {
  it('steps another month’s date back once, at 4.5:1 and below a weekend’s secondary ink', () => {
    const fades = [
      value('.month-day.other-month + .month-date', '--calendar-card-date-dim'),
      value('.month-narrow .month-day.other-month > .month-date', '--calendar-card-date-dim'),
    ].map(Number);
    expect(fades).toEqual([0.6, 0.6]);
    // The dim falls on the date's text, never on a selected day's tile over it (backlog item 1077).
    expect(value('.month-date .day-n', 'opacity')).toBe(
      'calc(var(--calendar-card-date-dim, 1) * var(--calendar-card-date-fade, 1))',
    );
    // Its marks are no text and keep their fade.
    expect(value('.month-narrow .month-day.other-month > .month-narrow-marks', 'opacity')).toBe(
      '0.45',
    );
    for (const { text, secondary, card } of THEMES)
      for (const fade of fades) {
        const ratio = contrast(over(text, fade, card), card);
        expect(ratio).toBeGreaterThanOrEqual(4.5);
        expect(ratio).toBeLessThan(contrast(secondary, card));
      }
  });

  it('fades a past time in the default ink less than its title, at 4.5:1 and still below it', () => {
    const fade = Config.DEFAULT_CONFIG.past_event_opacity / 100;
    // The weekend's default tint, a share of the text color over the card.
    const share = Number(
      /(\d+)%/.exec(ViewConfig.MONTH_DEFAULTS.weekend_background_color)?.[1] ?? NaN,
    );
    expect(share).toBe(4);
    const cases: ReadonlyArray<[string, (theme: (typeof THEMES)[number]) => Rgb]> = [
      ['.month-line.past-event > .month-line-time', ({ card }) => card],
      [
        '.month-line.past-event.on-tint > .month-line-time',
        ({ text, card }) => over(text, share / 100, card),
      ],
    ];
    for (const [selector, ground] of cases) {
      const opacity = value(selector, 'opacity');
      const divisor =
        /^min\(1, calc\(var\(--calendar-card-past-event-opacity, 0\.6\) \/ ([\d.]+)\)\)$/.exec(
          opacity ?? '',
        )?.[1];
      expect(divisor, `${selector}: ${opacity}`).toBeDefined();
      for (const theme of THEMES) {
        const under = ground(theme);
        const time = contrast(
          over(theme.secondary, Math.min(1, fade / Number(divisor)), under),
          under,
        );
        expect(time, `${selector} ${theme.name}`).toBeGreaterThanOrEqual(4.5);
        expect(time, `${selector} ${theme.name}`).toBeLessThan(
          contrast(over(theme.text, fade, under), under),
        );
      }
    }
    // The tinted share on a plain day would lift the time above its title: why the two differ.
    const tinted = Number(/\/ ([\d.]+)\)/.exec(value(cases[1][0], 'opacity')!)?.[1]);
    const [light] = THEMES;
    expect(contrast(over(light.secondary, fade / tinted, light.card), light.card)).toBeGreaterThan(
      contrast(over(light.text, fade, light.card), light.card),
    );
  });

  it('keeps today whole among another month’s days, its filled tile with it', () => {
    expect(value('.month-day.other-month.today + .month-date', '--calendar-card-date-dim')).toBe(
      '1',
    );
    expect(
      value('.month-narrow .month-day.other-month.today > .month-date', '--calendar-card-date-dim'),
    ).toBe('1');
  });

  it('fades a time in a color the card sets as the title, reading the fade on the time itself', () => {
    expect(ownTimeColor(buildConfig())).toBe(false);
    expect(ownTimeColor(buildConfig({ time_color: '#ff0000' }))).toBe(true);
    // The fade read where the time is, so a rule setting it on a line or its time reaches it.
    expect(value('.month-line.past-event.own-time-color > .month-line-time', 'opacity')).toBe(
      'var(--calendar-card-past-event-opacity, 0.6)',
    );
    expect(SHEET.filter((d) => d.property === '--calendar-card-past-time-opacity')).toEqual([]);
    expect(cardStyles.cssText).not.toContain('--calendar-card-past-time-opacity');
  });
});
