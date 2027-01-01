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

  it('makes a layer of the icons on a day only where they are over, or stand across days', () => {
    expect(makers(yearStyles.cssText, /\.year-icons[^ >]*$/)).toEqual([
      '.year-items > .year-icons { position: absolute }',
      '.year-icons.over { opacity: 0.5 }',
    ]);
  });

  it('clips an avatar only where a picture or an emoji reaches past its circle', () => {
    const made = makers(avatarStyles(css).cssText, /\.ccp-avatar(?![-\w])[^ >:]*$/);
    expect(made).toEqual([
      '.ccp-avatar.ccp-avatar-picture { overflow: hidden }',
      '.ccp-avatar.ccp-avatar-emoji { overflow: hidden }',
    ]);
  });

  it('draws a box over an avatar only where it has a ring', () => {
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
  });
});
