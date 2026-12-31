/**
 * Orders a Vitest run longest file first, and splits the suite across CI's test jobs by what each
 * file costs.
 *
 * Imported by `vitest.config.mjs` as `sequence.sequencer`. Vitest's own sequencer orders a run by
 * the durations it cached from the last run, and a file it has none for by its size, larger first,
 * with every project's files after the project before it; and it shards by a hash of each file's
 * path, an equal count of files to each shard. Both go wrong on CI, where every run starts without
 * a cache (run 46070756843, Nov 27, one job):
 *
 * - Size says little about cost. `editor-reachability.test.ts`, one 210 s test in a small file,
 *   reached a worker 736 s into a 946 s run and ended it; the four DST projects' files all went
 *   first, ahead of every heavy unit file.
 * - An equal count of files is not an equal amount of work. Dealt by hash, that run's files come
 *   to 721, 610, 589 and 351 s for four jobs, and the job with the most sets how long CI takes.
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
 * What a test file costs one worker, in seconds on CI's runner, for every file that took 10 s or
 * more there in either of two runs; a file in several projects costs this in each. Measured as the
 * `lint-build` summary measures it, from a file's start to its end, its import and setup included:
 * the lower of two `feature/v7.0` runs, 46565535255 and 46563684357 (Dec 1), each file's from the
 * job that ran it.
 *
 * Runners differ in speed, and the `editor-warm-up-corpus` files, which do the same work, say
 * by how much: one took 64 to 103 s across the jobs of three runs, by the runner it met. Those two
 * runs were picked because between them every job met a runner taking 79 to 82 s; the third,
 * 46566579826, had a 64 s runner, and the lower of it and either other would have weighed that
 * job's files a fifth light. Scaling every job of all three runs to an 80 s runner instead agrees
 * with this table within 10% for all but three files, each under 16 s. The corpus files take one
 * weight, their mean. Entries under 10 s are kept, since they are nearer what those files cost than
 * `DEFAULT_WEIGHT`; every other file averaged 0.7 s.
 *
 * The `editor-field-index-lift` files, split since, from the two attempts of 46822044696 (Dec 2),
 * scaled that way: both dealt them to the same jobs, and two of the four met a runner taking about
 * 100 s, so each file's time is scaled to an 80 s runner by its own job's corpus files before the
 * lower is taken. Only two reached 10 s in either attempt.
 *
 * `todo-dock-month` and its press sweep, split since into `todo-dock-month-press-<n>`, from
 * `feature/v7.2` runs 50218879269 and 50304625308 (Dec 18), scaled to an 80 s runner by their job's
 * corpus files: the file took 391 and 387 s, the press sweep 133 and 129 s of it. The rest is the
 * lower of the two, and each press file a quarter of the lower sweep.
 *
 * `todo-projection`, `todo-dock-fit` and `month-narrow` refreshed for backlog item 812: passing
 * shards from 49290206150, 49285956354 and 49154858003, normalized by their corpus files and
 * adjusted by the locally measured fixture savings.
 *
 * `todo-zero-impact`, its shards and the editor's file: the 226 s they took as one file in run
 * 51811837647, by the speed of that job's other files, split by each part's
 * tests there and locally.
 *
 * Every file that had moved by more than a third, or was missing over 10 s, on Dec 25, 2026: the
 * median of six runs, 51826955602 to 51835351505, each by the speed of its job's other files. The
 * files made faster with it, `v8-oracle`, `month-cache-key`, `font-size-nesting` and the corpus
 * files, by what they took locally before and after.
 *
 * `month-run`, split since into itself and `month-run-weeks`, and `weeks-run`: from run 51895741904,
 * each by the speed of its job's other files.
 *
 * `grid-overflow-strip-sweep-<n>`, split from `grid-overflow-strip`: the 97.6 s it took as one file
 * in run 52001491705, by the speed of that job's corpus files, less what stayed behind by what each
 * part takes locally, a quarter each.
 *
 * `editor-warm-up`, which left its walk over the corpus to the corpus files: the median of runs
 * 52218141221, 52217096975 and 52214362628, less that test, by the speed of its job's corpus files.
 *
 * `view-motion` and `view-motion-walk-<n>`, split from it: run 52223760153, each by the speed of its
 * job's corpus files.
 *
 * Every file missing over 10 s, or moved by more than a third, on Dec 29, 2026: the median of runs
 * 52489415877, 52502114285 and 52503540650, each by the speed of its job's other files.
 * `list-columns-card` and the `list-columns-walk-<n>` split from it share the 328 s it took there by what
 * each takes locally.
 *
 * `grid-slide` and `grid-slide.dst`: run 52646139120, as it came. `grid-slide-cards` as `grid-slide`, which it
 * takes as long as locally.
 *
 * A file missing here still runs: it counts as `DEFAULT_WEIGHT`. A stale entry costs only balance,
 * and `tests/vitest-sequencer.test.ts` fails on one naming a file that is gone. To refresh the
 * table, read the files from the summary of CI's `lint-build` job, which lists every one that took
 * 10 s or more, and pick two runs by their corpus files as above; each test job's full report is
 * its `shard-<n>` artifact, kept seven days (`gh run download <run> -p 'shard-*'`).
 */
export const WEIGHTS = {
  'tests/todo-dock-month.test.ts': 484,
  'tests/list-days-run.test.ts': 270,
  'tests/year-card.test.ts': 226,
  'tests/list-columns-card.test.ts': 210,
  'tests/editor-workspace.test.ts': 175,
  'tests/editor-one-mode.test.ts': 155,
  'tests/todo-view.test.ts': 140,
  'tests/day-press-table.test.ts': 140,
  'tests/todo-projection.test.ts': 135,
  'tests/list-run-card.test.ts': 131,
  'tests/todo-grid.test.ts': 125,
  'tests/todo-sidebar.test.ts': 120,
  'tests/editor-reachability-2.test.ts': 115,
  'tests/editor-reachability-3.test.ts': 115,
  'tests/month-run-weeks.test.ts': 112,
  'tests/mode-menu.test.ts': 108,
  'tests/editor-reachability-1.test.ts': 105,
  'tests/grid-slide.test.ts': 90,
  'tests/grid-slide-cards.test.ts': 90,
  'tests/todo-dock-fit.test.ts': 84,
  'tests/summary-run-card.test.ts': 77,
  'tests/todo-add-row.test.ts': 72,
  'tests/editor-routing.test.ts': 60,
  'tests/view-motion-walk-3.test.ts': 59,
  'tests/reading-place.test.ts': 58,
  'tests/month-run.test.ts': 57,
  'tests/editor-search-aliases.test.ts': 53,
  'tests/editor-warm-up-corpus-1.test.ts': 49,
  'tests/editor-warm-up-corpus-2.test.ts': 49,
  'tests/editor-warm-up-corpus-3.test.ts': 49,
  'tests/editor-warm-up-corpus-4.test.ts': 49,
  'tests/editor-warm-up-corpus-5.test.ts': 49,
  'tests/editor-warm-up-corpus-6.test.ts': 49,
  'tests/editor-warm-up-corpus-7.test.ts': 49,
  'tests/editor-warm-up-corpus-8.test.ts': 49,
  'tests/editor-warm-up-corpus-9.test.ts': 49,
  'tests/editor-warm-up-corpus-10.test.ts': 49,
  'tests/editor-warm-up-corpus-11.test.ts': 49,
  'tests/editor-card-actions.test.ts': 48,
  'tests/opened-month.test.ts': 47,
  'tests/list-columns-walk-1.test.ts': 46,
  'tests/list-columns-walk-2.test.ts': 46,
  'tests/list-columns-walk-3.test.ts': 46,
  'tests/list-columns-walk-4.test.ts': 46,
  'tests/todo-dock-month-press-1.test.ts': 44,
  'tests/todo-zero-impact-cards-1.test.ts': 43,
  'tests/opened-day-step.test.ts': 43,
  'tests/grid-next-day.dst.test.ts': 42,
  'tests/v8-oracle.test.ts': 40,
  'tests/tap-highlight.test.ts': 40,
  'tests/editor-full-size-sweep.test.ts': 40,
  'tests/editor-schema.test.ts': 39,
  'tests/editor-field-index-walk-1.test.ts': 38,
  'tests/editor-gates.test.ts': 38,
  'tests/editor-shown-set.test.ts': 38,
  'tests/todo-zero-impact-cards-2.test.ts': 37,
  'tests/editor-opens-v8.test.ts': 37,
  'tests/date-navigation.test.ts': 37,
  'tests/view-motion-walk-6.test.ts': 37,
  'tests/todo-motion.test.ts': 36,
  'tests/editor-field-index-walk-4.test.ts': 35,
  'tests/editor-form-wiring.test.ts': 35,
  'tests/opened-day.test.ts': 35,
  'tests/todo-list-switcher.test.ts': 35,
  'tests/todo-move-popover.test.ts': 35,
  'tests/view-motion-walk-4.test.ts': 34,
  'tests/editor-field-index-walk-2.test.ts': 34,
  'tests/editor-field-index-walk-3.test.ts': 34,
  'tests/todo-dock-month-press-2.test.ts': 33,
  'tests/todo-dock-month-press-3.test.ts': 33,
  'tests/todo-dock-month-press-4.test.ts': 33,
  'tests/todo-zero-impact-cards-3.test.ts': 33,
  'tests/editor-warm-up-corpus-12.test.ts': 32,
  'tests/editor-view-withholding.test.ts': 32,
  'tests/v8-card.test.ts': 32,
  'tests/view-motion-walk-2.test.ts': 32,
  'tests/compact-payloads-emitted.dst.test.ts': 31,
  'tests/view-motion-walk-1.test.ts': 31,
  'tests/editor-field-index-lift-3.test.ts': 31,
  'tests/view-motion-walk-5.test.ts': 30,
  'tests/only-filter.test.ts': 30,
  'tests/month-modes.test.ts': 30,
  'tests/grid-release.test.ts': 30,
  'tests/v7-oracle.test.ts': 29,
  'tests/allday-over.test.ts': 29,
  'tests/mode-menu-walk.test.ts': 29,
  'tests/editor-hass-read-set.test.ts': 28,
  'tests/todo-zero-impact.test.ts': 28,
  'tests/editor-field-index-lift-2.test.ts': 28,
  'tests/editor-audit.test.ts': 27,
  'tests/todo-overlay.test.ts': 26,
  'tests/todo-sidebar-drag.test.ts': 26,
  'tests/grid-slide.dst.test.ts': 26,
  'tests/compact-payloads-emitted.test.ts': 25,
  'tests/editor-serialization-state.test.ts': 25,
  'tests/todo-projection-goldens.test.ts': 25,
  'tests/editor-field-index-lift-1.test.ts': 25,
  'tests/editor-tap-highlight.test.ts': 25,
  'tests/summary.test.ts': 25,
  'tests/weeks-run.test.ts': 25,
  'tests/editor-field-index-lift-4.test.ts': 24,
  'tests/todo-search.test.ts': 24,
  'tests/editor-field-index-walk-5.test.ts': 23,
  'tests/todo-zero-impact-editor.test.ts': 23,
  'tests/month-cache-key.test.ts': 23,
  'tests/todo-drag.test.ts': 23,
  'tests/todo-zero-impact-cards-4.test.ts': 22,
  'tests/editor-write-owners.test.ts': 22,
  'tests/todo-add.test.ts': 22,
  'tests/toolbar-search.test.ts': 22,
  'tests/todo-checkbox-hover.test.ts': 22,
  'tests/month-narrow.test.ts': 21,
  'tests/editor-split-review.test.ts': 21,
  'tests/todo-assignee-surfaces.test.ts': 21,
  'tests/grid-move.test.ts': 21,
  'tests/editor-saves-v8.test.ts': 20,
  'tests/view-motion.test.ts': 18,
  'tests/grid-overflow-strip-sweep-1.test.ts': 18,
  'tests/grid-overflow-strip-sweep-2.test.ts': 18,
  'tests/grid-overflow-strip-sweep-3.test.ts': 18,
  'tests/grid-overflow-strip-sweep-4.test.ts': 18,
  'tests/hidden-profile-assignees.test.ts': 18,
  'tests/editor-pick-todos.test.ts': 17,
  'tests/todo-grid-preview.test.ts': 17,
  'tests/todo-labels.test.ts': 17,
  'tests/todo-view-sections.test.ts': 17,
  'tests/way-back-row.test.ts': 17,
  'tests/todo-seams.test.ts': 16,
  'tests/legend.test.ts': 16,
  'tests/layout-switch.dst.test.ts': 15,
  'tests/editor-field-index-lift-5.test.ts': 15,
  'tests/todo-edit-row.test.ts': 15,
  'tests/todo-lane-add.test.ts': 15,
  'tests/visibility-names.test.ts': 15,
  'tests/todo-dock-line.test.ts': 15,
  'tests/event-popover-series.test.ts': 15,
  'tests/editor-layout-pages.test.ts': 14,
  'tests/editor-warm-up.test.ts': 14,
  'tests/editor-split-review.dst.test.ts': 14,
  'tests/todo-inline-pills.test.ts': 14,
  'tests/todo-overdue-dot.test.ts': 14,
  'tests/todo-details-notes.test.ts': 14,
  'tests/editor-month-day-list.test.ts': 13,
  'tests/grid-draw-add.test.ts': 13,
  'tests/todo-zero-impact-search.test.ts': 13,
  'tests/view-switcher.test.ts': 13,
  'tests/editor-grid-badge-scope.test.ts': 12,
  'tests/grid-band-normalization.test.ts': 12,
  'tests/swipe-paging.test.ts': 12,
  'tests/zone-render.zone.test.ts': 12,
  'tests/editor-agenda-page.test.ts': 12,
  'tests/editor-hass-feeds.test.ts': 11,
  'tests/editor-keeps-authored-defaults.test.ts': 11,
  'tests/editor-quick-setup.test.ts': 11,
  'tests/event-details.test.ts': 11,
  'tests/split-membership.dst.test.ts': 11,
  'tests/editor-host.test.ts': 11,
  'tests/month-keyboard.test.ts': 11,
  'tests/todo-notes-line-card.test.ts': 11,
  'tests/v8-report.test.ts': 11,
  'tests/day-cards-fit.test.ts': 11,
  'tests/editor-layout-hints.test.ts': 11,
  'tests/year-calendar-options.test.ts': 11,
  'tests/editor-search-config-keys.test.ts': 10,
  'tests/editor-panel-search.test.ts': 10,
  'tests/editor-search-jump.test.ts': 10,
  'tests/view-days-to-show-host.test.ts': 10,
  'tests/choices-survive-edit.test.ts': 10,
  'tests/editor-preview-host.test.ts': 10,
  'tests/overlay.test.ts': 10,
  'tests/toolbar-buttons.test.ts': 10,
  'tests/editor-agenda-modes.test.ts': 10,
  'tests/event-popover.test.ts': 10,
  'tests/grid-room.test.ts': 10,
  'tests/idle-return.test.ts': 10,
  'tests/kit-shape.test.ts': 10,
  'tests/editor-misplaced-notice.test.ts': 9,
  'tests/editor-pages.test.ts': 9,
  'tests/editor-search-full.test.ts': 9,
  'tests/compact-payloads.test.ts': 8,
  'tests/null-config-sweep.test.ts': 7,
  'tests/editor-layout-lines.test.ts': 5,
  'tests/v8-migrate.test.ts': 4,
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
