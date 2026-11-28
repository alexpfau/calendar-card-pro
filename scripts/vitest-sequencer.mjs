/**
 * Orders a Vitest run longest file first, and splits the suite across CI's test jobs by what each
 * file costs.
 *
 * Imported by `vitest.config.mjs` as `sequence.sequencer`. Vitest's own sequencer orders a run by
 * the durations it cached from the last run, and a file it has none for by its size, larger first,
 * with every project's files after the project before it; and it shards by a hash of each file's
 * path, an equal count of files to each shard. Both go wrong on CI, where every run starts without
 * a cache, and both were measured there:
 *
 * - Size says little about cost. `editor-reachability.test.ts`, one 210 s test in a small file,
 *   reached a worker 736 s into a 946 s run and ended it; the four DST projects' files all went
 *   first, ahead of every heavy unit file.
 * - An equal count of files is not an equal amount of work. Four jobs by hash would have held 721,
 *   610, 589 and 351 s of it, and the job with the most sets how long CI takes.
 *
 * So:
 *
 * - `shard` deals the files out by `WEIGHTS`, the costliest first, each to the job holding the
 *   least so far. Every job deals the same files the same way, so between them the jobs take each
 *   file once, whatever the table says; the table decides only how evenly. It reads no cache,
 *   which could differ from one job to the next.
 * - `sort` runs failed files first, as Vitest does, then the longest first: by Vitest's cached
 *   duration where this machine has one, else by `WEIGHTS`, across projects, so that no heavy file
 *   waits behind lighter ones.
 */

import { relative, sep } from 'node:path';

/**
 * What a test file costs one worker, in seconds on CI's runner, for every file that takes 10 s or
 * more there; a file in several projects costs this in each. Measured on run 46076475433 (Nov 27)
 * as the `lint-build` summary measures it, from a file's start to its end, its import and setup
 * included.
 *
 * A file missing here still runs: it counts as `DEFAULT_WEIGHT`. A stale entry costs only balance,
 * and `tests/vitest-sequencer.test.ts` fails on one naming a file that is gone. To refresh the
 * table, read the costliest files from the summary of CI's `lint-build` job.
 */
export const WEIGHTS = {
  'tests/editor-field-index.test.ts': 204,
  'tests/editor-warm-up-corpus-1.test.ts': 178,
  'tests/editor-warm-up-corpus-3.test.ts': 170,
  'tests/editor-workspace.test.ts': 161,
  'tests/editor-warm-up-corpus-2.test.ts': 142,
  'tests/editor-reachability-1.test.ts': 138,
  'tests/editor-warm-up-corpus-5.test.ts': 137,
  'tests/editor-warm-up-corpus-6.test.ts': 137,
  'tests/editor-warm-up-corpus-4.test.ts': 133,
  'tests/editor-reachability-3.test.ts': 110,
  'tests/editor-reachability-2.test.ts': 109,
  'tests/editor-routing.test.ts': 95,
  'tests/editor-grid-reconciliation.test.ts': 77,
  'tests/editor-config-migration.test.ts': 57,
  'tests/editor-form-wiring.test.ts': 53,
  'tests/compact-payloads-emitted.dst.test.ts': 48,
  'tests/editor-schema.test.ts': 37,
  'tests/editor-view-withholding.test.ts': 37,
  'tests/editor-serialization-state.test.ts': 34,
  'tests/editor-search-config-keys.test.ts': 33,
  'tests/editor-search-aliases.test.ts': 32,
  'tests/editor-card-actions.test.ts': 31,
  'tests/editor-hass-read-set.test.ts': 28,
  'tests/compact-payloads-emitted.test.ts': 26,
  'tests/month-cache-key.test.ts': 26,
  'tests/editor-split-review.dst.test.ts': 24,
  'tests/editor-warm-up.test.ts': 24,
  'tests/editor-panel-search.test.ts': 23,
  'tests/font-size-nesting.test.ts': 23,
  'tests/editor-visibility.test.ts': 19,
  'tests/grid-draw-add.test.ts': 19,
  'tests/split-membership.dst.test.ts': 18,
  'tests/editor-audit.test.ts': 17,
  'tests/editor-quick-setup.test.ts': 17,
  'tests/editor-shown-set.test.ts': 17,
  'tests/editor-write-owners.test.ts': 17,
  'tests/editor-search-jump.test.ts': 16,
  'tests/editor-split-review.test.ts': 16,
  'tests/month-narrow.test.ts': 16,
  'tests/editor-gates.test.ts': 15,
  'tests/editor-grid-badge-scope.test.ts': 15,
  'tests/layout-switch.dst.test.ts': 15,
  'tests/editor-month-day-list.test.ts': 14,
  'tests/null-config-sweep.test.ts': 14,
  'tests/editor-keeps-authored-defaults.test.ts': 13,
  'tests/editor-hass-feeds.test.ts': 12,
  'tests/event-details.test.ts': 12,
  'tests/editor-host.test.ts': 11,
  'tests/editor-misplaced-notice.test.ts': 11,
  'tests/editor-search-full.test.ts': 11,
  'tests/editor-pages.test.ts': 10,
  'tests/editor-show-in-legend.test.ts': 10,
};

/** What any other file costs, in seconds: about the mean of the rest on that run. */
export const DEFAULT_WEIGHT = 1;

/**
 * What a file costs, by its path from the repository's root.
 *
 * @param {string} file - Path, with `/` between its parts
 * @returns {number} Seconds
 */
export function weightOf(file) {
  return Object.hasOwn(WEIGHTS, file) ? WEIGHTS[file] : DEFAULT_WEIGHT;
}

/**
 * Deals items out to `count` shards, the costliest first, each to the shard holding the least so
 * far (the lowest-numbered of those that tie). Equal costs go in the order of their keys, so the
 * same items give the same shards in any order they come in.
 *
 * @template T
 * @param {ReadonlyArray<{ key: string, weight: number, item: T }>} items - What to deal out
 * @param {number} count - How many shards
 * @returns {T[][]} The shards' items, shard 1 first
 */
export function partition(items, count) {
  const shards = Array.from({ length: count }, () => ({ load: 0, items: [] }));
  const ordered = [...items].sort(
    (a, b) => b.weight - a.weight || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0),
  );
  for (const { weight, item } of ordered) {
    let least = shards[0];
    for (const shard of shards) if (shard.load < least.load) least = shard;
    least.load += weight;
    least.items.push(item);
  }
  return shards.map((shard) => shard.items);
}

/**
 * Vitest's sequencer interface: `shard` for a run given `--shard` (or `shard` in its config), then
 * `sort` for what the run holds.
 */
export default class CostSequencer {
  /**
   * @param {import('vitest/node').Vitest} ctx - The run
   */
  constructor(ctx) {
    this.ctx = ctx;
  }

  /**
   * A spec's file, from the repository's root.
   *
   * @param {import('vitest/node').TestSpecification} spec - The spec
   * @returns {string} Its path, with `/` between its parts
   */
  fileOf(spec) {
    return relative(this.ctx.config.root, spec.moduleId).split(sep).join('/');
  }

  /**
   * This job's share of the specs (`partition`).
   *
   * @param {import('vitest/node').TestSpecification[]} files - Every spec the run holds
   * @returns {import('vitest/node').TestSpecification[]} This shard's
   */
  async shard(files) {
    const { index, count } = this.ctx.config.shard;
    const items = files.map((spec) => {
      const file = this.fileOf(spec);
      return { key: `${spec.project.name} ${file}`, weight: weightOf(file), item: spec };
    });
    return partition(items, count)[index - 1];
  }

  /**
   * The specs in the order they start: a group Vitest runs earlier first, then failed files,
   * then the longest first.
   *
   * @param {import('vitest/node').TestSpecification[]} files - The specs
   * @returns {import('vitest/node').TestSpecification[]} The same, ordered
   */
  async sort(files) {
    const order = files.map((spec) => {
      const file = this.fileOf(spec);
      const cached = this.ctx.cache.getTestSpecificationResult(spec);
      return {
        spec,
        group: spec.project.config.sequence.groupOrder,
        failed: cached?.failed === true,
        // Both in seconds; a cached duration is this machine's own, so it wins.
        cost: cached?.duration !== undefined ? cached.duration / 1000 : weightOf(file),
        key: `${spec.project.name} ${file}`,
      };
    });
    order.sort(
      (a, b) =>
        a.group - b.group ||
        Number(b.failed) - Number(a.failed) ||
        b.cost - a.cost ||
        (a.key < b.key ? -1 : a.key > b.key ? 1 : 0),
    );
    return order.map(({ spec }) => spec);
  }
}
