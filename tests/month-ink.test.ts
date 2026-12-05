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
import { pastTimeProperties } from '../src/rendering/month';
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
      value('.month-day.other-month + .month-date', 'opacity'),
      value('.month-narrow .month-day.other-month > .month-date', 'opacity'),
    ].map(Number);
    expect(fades).toEqual([0.6, 0.6]);
    // Its marks are no text and keep their fade.
    expect(value('.month-narrow .month-day.other-month > *', 'opacity')).toBe('0.45');
    for (const { text, secondary, card } of THEMES)
      for (const fade of fades) {
        const ratio = contrast(over(text, fade, card), card);
        expect(ratio).toBeGreaterThanOrEqual(4.5);
        expect(ratio).toBeLessThan(contrast(secondary, card));
      }
  });

  it('fades a past time in the default ink less than its title, at 4.5:1 and still below it', () => {
    const opacity = value('.month-line.past-event > .month-line-time', 'opacity');
    expect(opacity).toBe(
      'var( --calendar-card-past-time-opacity, min(1, calc(var(--calendar-card-past-event-opacity, 0.6) / 0.7)) )',
    );
    const divisor = Number(/\/ ([\d.]+)\)/.exec(opacity ?? '')?.[1]);
    const fade = Config.DEFAULT_CONFIG.past_event_opacity / 100;
    for (const { text, secondary, card } of THEMES) {
      const time = contrast(over(secondary, Math.min(1, fade / divisor), card), card);
      expect(time).toBeGreaterThanOrEqual(4.5);
      expect(time).toBeLessThan(contrast(over(text, fade, card), card));
    }
  });

  it('keeps today’s filled tile whole among another month’s days', () => {
    expect(
      value('.month-day.other-month.today + .month-date:has(> .day.today-tile)', 'opacity'),
    ).toBe('1');
    expect(
      value(
        '.month-narrow .month-day.other-month.today > .month-date:has(> .day.today-tile)',
        'opacity',
      ),
    ).toBe('1');
  });

  it('fades a time in a color the card sets as the title, by writing that on the wide month', () => {
    const written = (time_color?: string) =>
      pastTimeProperties(buildConfig(time_color ? { time_color } : {}))[
        '--calendar-card-past-time-opacity'
      ];
    expect(written()).toBeUndefined();
    expect(written('#ff0000')).toBe('var(--calendar-card-past-event-opacity)');
  });
});
