// @vitest-environment node
// Node, not the DOM: the gate's module starts with a shebang, which the DOM transform cannot parse.
import { describe, expect, it } from 'vitest';

import { SIZE_CLAIMS, checkSizeClaims, sizeAllowance } from '../scripts/check-bundle.mjs';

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

/**
 * The "% smaller" figures in the release notes and What's New, measured against a build as
 * they are while a release is being prepared (`published: null`). The real table and the
 * real pages are read; only the build's size is made up, as a share smaller than v3.6.0.
 */
describe('the published size reductions, while a release is prepared', () => {
  const preparing = (smaller: Record<string, number>) => ({
    ...SIZE_CLAIMS,
    // Any file that exists: the made-up `measure` below never reads it.
    file: '../package.json',
    published: null,
    claims: SIZE_CLAIMS.claims.map((claim) => ({
      ...claim,
      measure: () => claim.against(SIZE_CLAIMS.baseline) * (1 - smaller[claim.what] / 100),
    })),
  });

  it('passes the figures the pages state', () => {
    expect(checkSizeClaims(preparing({ compressed: 41, 'on disk': 45 }))).toEqual([]);
  });

  it('allows each claim its own tolerance and no more', () => {
    const failures = checkSizeClaims(preparing({ compressed: 42, 'on disk': 46 }));
    expect(failures).toHaveLength(1);
    expect(failures[0]).toContain('this build measures 46%');
  });

  it('fails every site whose figure the build does not bear out', () => {
    const failures = checkSizeClaims(preparing({ compressed: 50, 'on disk': 50 }));
    expect(failures).toHaveLength(5);
    expect(failures.every((message) => message.includes('this build measures 50%'))).toBe(true);
  });

  it('refuses a claim without a numeric tolerance rather than passing everything', () => {
    const table = preparing({ compressed: 50, 'on disk': 50 });
    const [first, ...rest] = table.claims;
    const untolerant: Partial<typeof first> = { ...first };
    delete untolerant.tolerance;
    expect(() => checkSizeClaims({ ...table, claims: [untolerant, ...rest] })).toThrow(
      /no numeric tolerance/,
    );
  });
});
