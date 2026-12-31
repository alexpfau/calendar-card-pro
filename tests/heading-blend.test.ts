import { describe, expect, it } from 'vitest';

import { blendHeading } from '../src/rendering/heading-blend';

const ink = (text: string): HTMLElement => {
  const heading = document.createElement('span');
  heading.textContent = text;
  return heading;
};

describe('the stationary heading handoff', () => {
  it('keeps matching visible text native', () => {
    expect(blendHeading(ink('February 2027'), ink(' February 2027 '))).toBeUndefined();
  });

  it('starts a reversal from both sampled opacities without moving either copy', () => {
    const february = ink('February 2027');
    const march = ink('March 2027');
    expect(blendHeading(march, february, [0.35, 0.65])).toEqual([
      { element: march, frames: [{ opacity: 0.35 }, { opacity: 0 }] },
      { element: february, frames: [{ opacity: 0.65 }, { opacity: 1 }] },
    ]);
  });
});
