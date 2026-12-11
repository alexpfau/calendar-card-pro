import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import type { CSSResult } from 'lit';
import { describe, expect, it } from 'vitest';

import { declarations } from './helpers/css-declarations';
import { DayPanel } from '../src/rendering/day-panel';
import { cardStyles } from '../src/rendering/styles';

/**
 * Safari 16.4 and 16.5 crash the page's whole process on a color-mix() of currentColor that has
 * to be resolved while styles are built, which is what happens to one in `color` (WebKit bug
 * 256171) and in a box-shadow, a text-shadow, a gradient or a drop-shadow (WebKit bug 257255);
 * 16.6 fixed both. A background-color keeps the mix and resolves it where it is used, and is
 * safe. In the Home Assistant app the whole dashboard goes down with "Connection lost".
 *
 * The card wrote two such mixes, the washes a tinted event took under the pointer and when
 * pressed, and column and grid drew them as an inset box-shadow, so a tap on a tinted grid event
 * crashed those Safari versions. Measured in a WebKit build from between the two commits: the
 * box-shadow and color forms crash the page, the background-color form does not. Since a tinted
 * event washes in its calendar's color (backlog item 732) the card writes none.
 *
 * Pinned in two halves. The card writes no currentColor mix in `src/`, so a new one fails here,
 * and should it ever need one, it has to be the value of a custom property and every declaration
 * reading that property a background-color, or behind content-visibility, which Safari first
 * enabled by default in 18.0.
 *
 * That covers the colors the card writes, not ones a user or a theme supplies, and those cannot
 * be covered here. The card mixes a user's color into a `color` as well as a shadow or a
 * gradient: in the same WebKit build an `accent_color` of currentColor crashed a press on a grid
 * or column event through the ripple color, a `today_indicator_color` of plain currentColor
 * crashed the page on load through the today tile's ink, and so did a theme's `--primary-color`
 * of currentColor. Safari 16.6 fixed both bugs and added nothing a `@supports` can test, so any
 * fence around 16.4 and 16.5 also takes in 16.6 and 16.7, the last update of every device that
 * stops at iOS 16, and would draw each of those mixes plainly there. That is a larger cost than
 * a crash on two versions that every device running them can update past.
 */

const CURRENT_MIX = /color-mix\((?:[^()]|\([^()]*\))*?\bcurrentcolor\b(?:[^()]|\([^()]*\))*\)/gi;
const SAFE_PROPERTIES = new Set(['background-color']);
const GATE = '@supports (content-visibility: auto)';

/** Every `.ts` file under `dir`. */
function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return path.endsWith('.ts') ? [path] : [];
  });
}

/** The source with block comments removed, and line comments where a line opens with one. */
function code(path: string): string {
  return readFileSync(path, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
}

const ROOT = join(process.cwd(), 'src');

/** A reading of a custom property, however the var() is wrapped. */
const reading = (name: string): RegExp => new RegExp(`var\\(\\s*${name}(?![\\w-])`, 'g');

/**
 * Every currentColor mix in `src/`, with the custom property it is written to, read from the
 * text just before it: `'--name'] =` in a style object, or `--name:` in a stylesheet.
 */
function currentColorMixes(): Array<{ where: string; property: string | null }> {
  return sourceFiles(ROOT).flatMap((path) => {
    const text = code(path);
    return [...text.matchAll(CURRENT_MIX)].map((m) => {
      const before = text.slice(Math.max(0, (m.index ?? 0) - 120), m.index);
      const name = /(--[a-z0-9-]+)['"]?\]?\s*[:=]\s*['"`]?\s*$/i.exec(before);
      return { where: relative(ROOT, path), property: name ? name[1] : null };
    });
  });
}

describe('color-mix() of currentColor on Safari 16.4 and 16.5 (WebKit 256171, 257255)', () => {
  const mixes = currentColorMixes();
  const properties = [...new Set(mixes.map(({ property }) => property))].sort();
  // The card's stylesheet, and the Day Panel's own, which marks the row whose details are open in
  // its hover wash (backlog item 604).
  const panelStyles = DayPanel.styles as CSSResult[];
  const sheets = `${cardStyles.cssText}\n${panelStyles[panelStyles.length - 1].cssText}`;
  const readers = declarations(sheets).filter((d) =>
    properties.some((name) => name !== null && reading(name).test(d.value)),
  );

  it('writes none', () => {
    expect(mixes).toEqual([]);
  });

  it('reads them outside content-visibility only in a background-color', () => {
    const unsafe = readers
      .filter((d) => !SAFE_PROPERTIES.has(d.property) && !d.at.includes(GATE))
      .map((d) => `${d.selectors.join(', ')} { ${d.property} }`);
    expect(unsafe).toEqual([]);
  });

  it('reads them nowhere but the card stylesheet and the Day Panel’s, which the checks above read', () => {
    const uses = (text: string): number =>
      properties.reduce((n, name) => n + (name ? [...text.matchAll(reading(name))].length : 0), 0);
    const inSource = sourceFiles(ROOT).reduce((n, path) => n + uses(code(path)), 0);
    expect(inSource).toBe(readers.length);
  });
});
