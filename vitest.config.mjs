import { defineConfig } from 'vitest/config';

import { startGuard } from './scripts/vitest-guard.mjs';
import { resolveMaxWorkers } from './scripts/vitest-limits.mjs';
import CostSequencer from './scripts/vitest-sequencer.mjs';

// Every test process, this one and each fork, is killed once it holds more memory than any
// test here needs. See the module for how, and AGENTS.md for why.
startGuard();

/**
 * Test configuration for Calendar Card Pro.
 *
 * `vitest` and `happy-dom` are devDependencies. The bundle-size constraint in
 * AGENTS.md governs `dependencies` only — a test runner never enters
 * `dist/calendar-card-pro.js`. Rollup's only input is `src/calendar-card-pro.ts`,
 * so nothing under `tests/` can reach the bundle even accidentally.
 *
 * `happy-dom` rather than `jsdom`: it renders Lit correctly at roughly a fifth of
 * the install footprint, and swapping back is a one-word change to `environment`
 * below if a real gap ever appears.
 *
 * The suite is split into projects so that one file can opt out of the global UTC
 * pin. See the `dst-*` projects below for why that exception has to exist.
 */

export default defineConfig({
  test: {
    // Lit needs a DOM to render into. Pure-logic tests do not care either way, so
    // setting this once avoids per-file environment annotations later.
    environment: 'happy-dom',

    // Every editor and card language held from the start, as the built editor and card hold one
    // once its file has loaded, and the dialogs, as a page has them soon after a card drew; no id
    // written into what the editor saves; and whatever the resolver remembers frozen, so no code may
    // change it. See the modules.
    setupFiles: [
      'tests/setup/editor-languages.ts',
      'tests/setup/card-languages.ts',
      'tests/setup/card-id.ts',
      'tests/setup/dialogs.ts',
      'tests/setup/freeze-remembered.ts',
      'tests/setup/no-frames.ts',
    ],

    // Several worktrees often run the suite at once, so each run takes a share of the
    // machine beside the other runs testing on it. See the module for how.
    maxWorkers: resolveMaxWorkers(),

    // Longest file first, and on CI each test job's share dealt out by what each file costs
    // rather than by a hash of its name. See the module for why.
    sequence: { sequencer: CostSequencer },

    // A slow CI runner takes past Vitest's 5 s for tests that take a second or two here.
    testTimeout: process.env.CI ? 15_000 : 5_000,

    // Hooks have a limit of their own, 10 s, and the `beforeAll` of `font-size-nesting.test.ts`
    // draws its whole corpus, which a slow CI runner takes past that.
    hookTimeout: process.env.CI ? 30_000 : 10_000,

    // CI splits `npm test` across its test jobs, `1/4` to `4/4`, and has each write what it ran,
    // so that the job CI requires can check that the jobs ran every file between them
    // (`scripts/check-shards.mjs`). Both unset, as anywhere else, run and report as before. Set
    // here rather than as arguments so that each job runs `npm test` itself, the command every
    // gate list names.
    shard: process.env.VITEST_SHARD || undefined,
    ...(process.env.VITEST_REPORT && {
      reporters: ['default', 'json'],
      outputFile: { json: process.env.VITEST_REPORT },
    }),

    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: ['tests/**/*.test.ts'],
          exclude: ['tests/**/*.dst.test.ts'],

          // Time and zone are pinned globally rather than per-file. Anything that
          // renders a date depends on both, and a suite that passes in Europe and
          // fails in America is worse than no suite at all.
          env: {
            TZ: 'UTC',
          },
        },
      },

      // The UTC pin above is correct for everything that formats a date, but it also
      // hides an entire class of bug: UTC has no DST transitions, so date arithmetic
      // that silently assumes every day is 24 hours long is *always* correct here.
      // Two week-number functions were wrong for roughly one date in seven under real
      // zones while passing every UTC assertion. These projects run the `.dst.test.ts`
      // files under real zones instead.
      //
      // Both hemispheres are required, not belt-and-braces. The drift is negative north
      // of the equator and positive south of it, and the two functions round in opposite
      // directions, so each zone catches exactly the bug the other misses.
      //
      // A zone *behind* UTC is required for a separate reason. Berlin and Sydney are
      // both ahead of it, so an implementation that parsed a date-only string as UTC
      // midnight rather than local midnight still landed on the right local calendar day
      // in both of them. Planting exactly that failed twice under each of those zones
      // and seventeen times under New York. It is the failure mode that would render
      // every all-day event a day early for every user in the Americas, and neither
      // original zone can observe it.
      //
      // A zone whose clocks change at local midnight is required for a third reason.
      // There a transition day has no 00:00, so local midnight of that date is 01:00, and
      // with an offset that crosses from behind UTC to UTC itself, UTC midnight lands on
      // different local days at the two ends of an event. Azores (UTC-1, UTC+0 in summer)
      // is the only zone here like that. Splitting an all-day event read a one-day event as
      // two days there, a two-day one as one, and dropped the last day of an event running
      // past the spring change; Berlin, Sydney and New York, which change at 02:00 or
      // 03:00 local, passed all three. Planting each fails only this project.
      //
      // Zones with a stable, long-standing DST rule are chosen deliberately — the
      // assertions must not depend on a recent legislative change in the host's tz
      // database. Azores has followed the EU rule since 1996.
      ...['Europe/Berlin', 'Australia/Sydney', 'America/New_York', 'Atlantic/Azores'].map(
        (timeZone) => ({
          extends: true,
          test: {
            name: `dst-${timeZone.split('/')[1].toLowerCase()}`,
            include: ['tests/**/*.dst.test.ts', 'tests/**/*.zone.test.ts'],
            exclude: [
              'tests/list-repeated-evening.dst.test.ts',
              'tests/grid-move-midnight-change.dst.test.ts',
            ],
            env: {
              TZ: timeZone,
            },
          },
        }),
      ),
      // Unlike the four general DST projects, Santiago repeats 23:xx before midnight.
      // Only that transition can invert the List splitter's first timed segment, or let a late
      // grid drop end in the day's last, repeated hour.
      //
      // The `*.zone.test.ts` files run here too, and under `unit`: they read the card in a
      // time zone other than the browser's (backlog item 900), and each project's zone is one
      // more browser that zone can be read from. Santiago is the browser whose repeated
      // evening hour no other project has, and UTC the one with no change at all.
      {
        extends: true,
        test: {
          name: 'dst-santiago',
          include: [
            'tests/list-repeated-evening.dst.test.ts',
            'tests/grid-move-midnight-change.dst.test.ts',
            'tests/**/*.zone.test.ts',
          ],
          env: { TZ: 'America/Santiago' },
        },
      },
    ],
  },
});
