// @vitest-environment node
// Node, not the DOM: the gate's module starts with a shebang, which the DOM transform cannot parse.
import { describe, expect, it } from 'vitest';

import { sizeAllowance } from '../scripts/check-bundle.mjs';

/**
 * The installation page quotes each file's size as "about" so many kilobytes, and
 * `check:bundle` holds it to 5% of the build rather than to the exact kilobyte. An exact
 * figure changed with nearly every pull request and conflicted on every parallel merge
 * (backlog item 450).
 */
describe('the installation page size allowance', () => {
  it('lets a figure sit within 5% of the build', () => {
    expect(sizeAllowance(860, 0)).toBe(43);
    expect(sizeAllowance(245, 1)).toBe(12);
    expect(sizeAllowance(456, 0)).toBe(22);
  });

  it('keeps each claim’s floor where 5% does not reach a kilobyte', () => {
    expect(sizeAllowance(19, 1)).toBe(1);
    expect(sizeAllowance(19, 0)).toBe(0);
  });
});
