/**
 * What a card draws hundreds of is no layer of its own (backlog item 1090). Safari goes through every
 * layer on the page for each step of any scroll, and a position, a clip or an opacity makes one. Two
 * Planners had 2,310 days, each a layer and its weekday another, and every avatar was two.
 */

import { css } from 'lit';
import { describe, expect, it } from 'vitest';

import { type Declaration, declarations } from './helpers/css-declarations';
import { identityStyles } from '../src/rendering/identity-styles';
import { avatarStyles } from '../src/todos/avatar';
import { columnsStyles } from '../src/year/columns-styles';
import { yearStyles } from '../src/year/styles';

const MAKES_ONE =
  /^(position|overflow(-[xy])?|opacity|transform|filter|will-change|contain|isolation|clip-path|z-index)$/;

/** Only where nothing newer is there, or where the system's own colors need it. */
const isElsewhere = ({ at }: Declaration) =>
  at.some((each) => each.startsWith('@supports not') || each.includes('forced-colors'));

const makers = (sheet: string, element: RegExp) =>
  declarations(sheet)
    .filter((each) => !isElsewhere(each) && MAKES_ONE.test(each.property))
    .flatMap(({ selectors, property, value }) =>
      selectors
        .filter((selector) => element.test(selector))
        .map((selector) => `${selector} { ${property}: ${value} }`),
    );

describe('what a card draws hundreds of', () => {
  it("leaves a Planner's days, their weekdays and what tints them on the month's own layer", () => {
    expect(makers(yearStyles.cssText, /\.year-(day|day-head|weekday)(?![-\w])[^ >]*$/)).toEqual([]);
  });

  it('places a day of Month Columns only for the ring around it', () => {
    expect(makers(columnsStyles.cssText, /\.columns-day(?![-\w])(?!.*::after)[^ >]*$/)).toEqual([
      '.columns-day:focus-visible { position: relative }',
    ]);
  });

  it("has a trip's title stick in Month Columns only where the trip is a long one", () => {
    expect(makers(columnsStyles.cssText, /\.columns-label$/)).toEqual([
      '.columns-bar.along > .columns-label { position: sticky }',
    ]);
  });

  it('makes a layer of the icons on a day only where they are over, or stand across days', () => {
    expect(makers(yearStyles.cssText, /\.year-icons[^ >]*$/)).toEqual([
      '.year-items > .year-icons { position: absolute }',
      '.year-icons.over { opacity: 0.5 }',
    ]);
  });

  it('clips an avatar only where what it draws may reach past its circle', () => {
    const made = makers(avatarStyles(css).cssText, /\.ccp-avatar(?![-\w])[^ >:]*$/);
    expect(made).toEqual(
      ['picture', 'emoji', 'pair', 'measured'].map(
        (kind) => `.ccp-avatar.ccp-avatar-${kind} { overflow: hidden }`,
      ),
    );
  });

  it('draws a box over an avatar only where it has a ring, and places the avatar for it', () => {
    const drawn = (sheet: string) =>
      declarations(sheet).filter(
        (each) =>
          each.property === 'content' &&
          !isElsewhere(each) &&
          each.selectors.some((selector) => selector.endsWith('.ccp-avatar::after')),
      );
    expect(drawn(avatarStyles(css).cssText)).toEqual([]);
    expect(drawn(identityStyles.cssText).map(({ selectors }) => selectors)).toEqual([
      ['.legend-menu-face .ccp-avatar::after'],
    ]);
    expect(makers(identityStyles.cssText, /^\.legend-menu-face \.ccp-avatar$/)).toEqual([
      '.legend-menu-face .ccp-avatar { position: relative }',
      '.legend-menu-face .ccp-avatar { overflow: hidden }',
    ]);
  });

  it('places and clips every avatar where forced colors ring it', () => {
    const forced = declarations(avatarStyles(css).cssText)
      .filter(
        ({ at, selectors }) =>
          at.join().includes('forced-colors') && selectors[0] === '.ccp-avatar',
      )
      .map(({ property, value }) => `${property}: ${value}`);
    expect(forced).toEqual(expect.arrayContaining(['position: relative', 'overflow: hidden']));
  });
});

describe('the tint behind a weekend and today', () => {
  const MIX = 'color-mix(in srgb, var(--year-day-tint) var(--year-day-share), transparent)';
  const SHEETS = [
    ['Planner', yearStyles.cssText, '.year-day', '.year-planner'],
    ['Month Columns', columnsStyles.cssText, '.columns-day', '.columns-month'],
  ] as const;

  it.each(SHEETS)('is as strong in %s as the box it was', (_name, sheet, day, grid) => {
    const all = declarations(sheet);
    const of = (selector: string) =>
      all
        .filter(
          (each) => each.property.startsWith('--year-day-') && each.selectors.includes(selector),
        )
        .filter((each) => each.property !== '--year-day-over')
        .map(({ value }) => value);
    expect(of(`${day}.weekend`)).toEqual(['var(--primary-text-color)', '5%']);
    expect(of(`.year.dark ${day}.weekend`)).toEqual(['10%']);
    expect(of(`${grid} ${day}.today`)).toEqual([
      'var(--calendar-card-today-indicator-color)',
      '24%',
    ]);
  });

  it('lies over the wash of a pointer and of a press in the Planner', () => {
    const planner = declarations(yearStyles.cssText).filter(
      ({ property }) => property === 'background-image' || property === '--year-day-over',
    );
    const of = (selector: string) =>
      planner.filter(({ selectors }) => selectors.includes(selector)).map(({ value }) => value);
    expect(of('.year-day:is(.weekend, .today)')).toEqual([`linear-gradient( ${MIX} 0 0 )`]);
    for (const state of ['.year-day:hover', '.year-day[data-add-pressed]']) {
      expect(of(state)).toEqual([
        expect.stringMatching(/^var\(--year-day-over, none\), linear-gradient\(/),
      ]);
    }
  });

  it.each([
    ['Planner', yearStyles.cssText, '.year-day:where(.weekend, .today)'],
    ['Month Columns', columnsStyles.cssText, '.columns-day.today'],
  ])("is the day's own ground in %s", (_name, sheet, day) => {
    const grounds = declarations(sheet).filter(({ property }) => property === 'background-color');
    expect(
      grounds
        .find(({ selectors }) => selectors.includes(day))
        ?.value.replace(/\( | \)/g, (each) => each.trim()),
    ).toBe(MIX);
  });

  it.each(SHEETS)(
    'is the box it was in %s where a browser mixes no colors',
    (_name, sheet, day) => {
      const box = Object.fromEntries(
        declarations(sheet)
          .filter(({ at }) => at.some((each) => each.startsWith('@supports not')))
          .filter(({ selectors }) => selectors.includes(`${day}:is(.weekend, .today)::before`))
          .map(({ property, value }) => [property, value]),
      );
      expect(box).toMatchObject({
        position: 'absolute',
        inset: '0',
        background: 'var(--year-day-tint)',
        content: "''",
        opacity: 'var(--year-day-share)',
      });
    },
  );
});
