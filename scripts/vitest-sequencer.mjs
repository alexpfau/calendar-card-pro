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
 * the lower of two runs on `feature/v8.0`, 52977070835 and 52995062542 (Dec 31), each file's from
 * the job that ran it, a file in several projects by its mean over them in each run.
 *
 * Runners differ in speed, and the `editor-warm-up-corpus` files, which do the same work, say by how
 * much: over six runs that day one took 36 to 72 s, by the runner it met. Those two runs were picked
 * because between them every job met a fast runner, 0.78 to 0.85 of the median job's time. Fitting a
 * speed to each of the 24 jobs of all six runs, and taking each file's median, agrees with this
 * table within 15% for all but seven files, each of 17 s or less. Entries under 10 s are kept, since
 * they are nearer what those files cost than `DEFAULT_WEIGHT`; every other file averaged 1 s.
 *
 * `dates-said`, written since: what it takes locally, by how much longer `list-days-run` takes there.
 *
 * A file missing here still runs: it counts as `DEFAULT_WEIGHT`. A stale entry costs only balance,
 * and `tests/vitest-sequencer.test.ts` fails on one naming a file that is gone. To refresh the
 * table, read the files from the summary of CI's `lint-build` job, which lists every one that took
 * 10 s or more, and pick two runs by their corpus files as above; each test job's full report is
 * its `shard-<n>` artifact, kept seven days (`gh run download <run> -p 'shard-*'`).
 */
export const WEIGHTS = {
  'tests/todo-dock-month.test.ts': 601,
  'tests/list-days-run.test.ts': 285,
  'tests/year-card.test.ts': 281,
  'tests/list-run-card.test.ts': 264,
  'tests/editor-workspace.test.ts': 256,
  'tests/editor-one-mode.test.ts': 222,
  'tests/grid-slide-cards.test.ts': 214,
  'tests/list-columns-card.test.ts': 214,
  'tests/month-run-weeks.test.ts': 204,
  'tests/todo-view.test.ts': 198,
  'tests/todo-projection.test.ts': 197,
  'tests/grid-whole-day.dst.test.ts': 194,
  'tests/day-press-table.test.ts': 175,
  'tests/mode-menu.test.ts': 163,
  'tests/todo-grid.test.ts': 158,
  'tests/todo-dock-fit.test.ts': 156,
  'tests/todo-sidebar.test.ts': 156,
  'tests/grid-slide.test.ts': 148,
  'tests/todo-add-row.test.ts': 140,
  'tests/editor-reachability-1.test.ts': 139,
  'tests/editor-reachability-2.test.ts': 137,
  'tests/summary-run-card.test.ts': 136,
  'tests/editor-reachability-3.test.ts': 128,
  'tests/grid-release.test.ts': 98,
  'tests/opened-month.test.ts': 88,
  'tests/todo-dock-return.test.ts': 85,
  'tests/todo-list-switcher.test.ts': 84,
  'tests/dates-said.test.ts': 80,
  'tests/grid-swipe.test.ts': 72,
  'tests/grid-swipe-fast.test.ts': 120,
  'tests/editor-search-aliases.test.ts': 70,
  'tests/month-run.test.ts': 69,
  'tests/reading-place.test.ts': 69,
  'tests/view-motion-walk-3.test.ts': 69,
  'tests/opened-day.test.ts': 68,
  'tests/todo-motion.test.ts': 67,
  'tests/date-navigation.test.ts': 66,
  'tests/grid-next-day.dst.test.ts': 65,
  'tests/todo-dock-month-press-2.test.ts': 61,
  'tests/todo-dock-month-press-3.test.ts': 61,
  'tests/editor-routing.test.ts': 60,
  'tests/todo-dock-month-press-1.test.ts': 60,
  'tests/todo-dock-month-press-4.test.ts': 59,
  'tests/month-modes.test.ts': 57,
  'tests/week-slide.test.ts': 200,
  'tests/editor-gates.test.ts': 54,
  'tests/mode-menu-walk.test.ts': 52,
  'tests/tap-highlight.test.ts': 52,
  'tests/editor-card-actions.test.ts': 51,
  'tests/editor-field-index-walk-3.test.ts': 51,
  'tests/editor-opens-v8.test.ts': 51,
  'tests/editor-warm-up-corpus-1.test.ts': 51,
  'tests/todo-zero-impact-cards-1.test.ts': 51,
  'tests/month-cache-key.test.ts': 50,
  'tests/todo-move-popover.test.ts': 50,
  'tests/editor-field-index-walk-2.test.ts': 49,
  'tests/editor-schema.test.ts': 49,
  'tests/editor-view-withholding.test.ts': 49,
  'tests/editor-warm-up-corpus-2.test.ts': 49,
  'tests/view-motion-walk-4.test.ts': 49,
  'tests/summary.test.ts': 48,
  'tests/view-motion-walk-1.test.ts': 48,
  'tests/editor-full-size-sweep.test.ts': 47,
  'tests/editor-warm-up-corpus-6.test.ts': 46,
  'tests/todo-zero-impact-cards-2.test.ts': 46,
  'tests/v7-oracle.test.ts': 46,
  'tests/editor-field-index-walk-4.test.ts': 45,
  'tests/editor-shown-set.test.ts': 45,
  'tests/editor-warm-up-corpus-4.test.ts': 45,
  'tests/v8-oracle.test.ts': 45,
  'tests/editor-form-wiring.test.ts': 44,
  'tests/editor-warm-up-corpus-5.test.ts': 44,
  'tests/editor-warm-up-corpus-9.test.ts': 44,
  'tests/editor-warm-up-corpus-12.test.ts': 44,
  'tests/todo-overlay.test.ts': 44,
  'tests/todo-search.test.ts': 44,
  'tests/todo-zero-impact-cards-3.test.ts': 44,
  'tests/editor-field-index-lift-2.test.ts': 43,
  'tests/editor-warm-up-corpus-11.test.ts': 43,
  'tests/v8-card.test.ts': 43,
  'tests/week-row.test.ts': 43,
  'tests/editor-warm-up-corpus-8.test.ts': 42,
  'tests/list-columns-walk-1.test.ts': 42,
  'tests/compact-payloads-emitted.dst.test.ts': 41,
  'tests/only-filter.test.ts': 41,
  'tests/view-motion-walk-2.test.ts': 40,
  'tests/view-motion-walk-6.test.ts': 40,
  'tests/editor-warm-up-corpus-7.test.ts': 39,
  'tests/allday-over.test.ts': 38,
  'tests/editor-serialization-state.test.ts': 38,
  'tests/editor-warm-up-corpus-3.test.ts': 38,
  'tests/weeks-run.test.ts': 37,
  'tests/editor-field-index-lift-3.test.ts': 36,
  'tests/editor-warm-up-corpus-10.test.ts': 36,
  'tests/list-columns-walk-2.test.ts': 36,
  'tests/editor-field-index-walk-1.test.ts': 35,
  'tests/month-narrow.test.ts': 35,
  'tests/todo-add.test.ts': 35,
  'tests/todo-sidebar-drag.test.ts': 35,
  'tests/todo-zero-impact.test.ts': 35,
  'tests/view-motion-walk-5.test.ts': 34,
  'tests/editor-field-index-walk-5.test.ts': 32,
  'tests/list-columns-walk-4.test.ts': 32,
  'tests/todo-assignee-surfaces.test.ts': 32,
  'tests/todo-drag.test.ts': 32,
  'tests/todo-seams.test.ts': 32,
  'tests/todo-zero-impact-cards-4.test.ts': 32,
  'tests/editor-field-index-lift-4.test.ts': 31,
  'tests/list-columns-walk-3.test.ts': 31,
  'tests/way-back-row.test.ts': 31,
  'tests/month-out-of-year.test.ts': 30,
  'tests/toolbar-search.test.ts': 30,
  'tests/week-slide.dst.test.ts': 30,
  'tests/editor-audit.test.ts': 29,
  'tests/editor-field-index-lift-1.test.ts': 29,
  'tests/todo-lane-add.test.ts': 29,
  'tests/todo-projection-goldens.test.ts': 29,
  'tests/editor-hass-read-set.test.ts': 28,
  'tests/layout-switch.dst.test.ts': 28,
  'tests/todo-checkbox-hover.test.ts': 28,
  'tests/todo-dock-line.test.ts': 28,
  'tests/todo-edit-row.test.ts': 28,
  'tests/grid-move.test.ts': 27,
  'tests/hidden-profile-assignees.test.ts': 27,
  'tests/editor-split-review.test.ts': 26,
  'tests/editor-tap-highlight.test.ts': 26,
  'tests/grid-slide.dst.test.ts': 26,
  'tests/editor-pick-todos.test.ts': 25,
  'tests/view-motion.test.ts': 25,
  'tests/todo-grid-preview.test.ts': 24,
  'tests/todo-view-sections.test.ts': 24,
  'tests/view-switcher.test.ts': 24,
  'tests/editor-write-owners.test.ts': 23,
  'tests/todo-labels.test.ts': 23,
  'tests/editor-month-day-list.test.ts': 22,
  'tests/editor-split-review.dst.test.ts': 22,
  'tests/grid-overflow-strip-sweep-1.test.ts': 22,
  'tests/grid-draw-add.test.ts': 21,
  'tests/grid-whole-day.test.ts': 21,
  'tests/todo-details-notes.test.ts': 21,
  'tests/todo-overdue-dot.test.ts': 21,
  'tests/todo-zero-impact-editor.test.ts': 21,
  'tests/editor-field-index-lift-5.test.ts': 20,
  'tests/editor-saves-v8.test.ts': 20,
  'tests/grid-overflow-strip-sweep-3.test.ts': 20,
  'tests/grid-overflow-strip-sweep-4.test.ts': 20,
  'tests/todo-inline-pills.test.ts': 20,
  'tests/visibility-names.test.ts': 20,
  'tests/zone-render.zone.test.ts': 20,
  'tests/editor-layout-pages.test.ts': 19,
  'tests/grid-overflow-strip-sweep-2.test.ts': 19,
  'tests/month-keyboard.test.ts': 19,
  'tests/swipe-paging.test.ts': 19,
  'tests/compact-payloads-emitted.test.ts': 18,
  'tests/editor-agenda-page.test.ts': 18,
  'tests/overlay.test.ts': 18,
  'tests/choices-survive-edit.test.ts': 17,
  'tests/editor-hass-feeds.test.ts': 17,
  'tests/editor-quick-setup.test.ts': 17,
  'tests/event-popover-series.test.ts': 17,
  'tests/grid-room.test.ts': 17,
  'tests/legend.test.ts': 17,
  'tests/month-seams.test.ts': 17,
  'tests/now-next.test.ts': 16,
  'tests/view-days-to-show-host.test.ts': 16,
  'tests/event-popover.test.ts': 15,
  'tests/idle-return.test.ts': 15,
  'tests/editor-search-config-keys.test.ts': 14,
  'tests/editor-warm-up.test.ts': 14,
  'tests/event-details.test.ts': 14,
  'tests/summary-run.dst.test.ts': 14,
  'tests/todo-profile-groups.test.ts': 14,
  'tests/year-calendar-options.test.ts': 14,
  'tests/default-height.test.ts': 13,
  'tests/editor-agenda-modes.test.ts': 13,
  'tests/editor-grid-badge-scope.test.ts': 13,
  'tests/editor-layout-hints.test.ts': 13,
  'tests/editor-preview-host.test.ts': 13,
  'tests/family-hub-two-days.test.ts': 13,
  'tests/filter-from-two.test.ts': 13,
  'tests/keyboard-routes.test.ts': 13,
  'tests/midnight-window.test.ts': 13,
  'tests/progressive-load.test.ts': 13,
  'tests/split-membership.dst.test.ts': 13,
  'tests/todo-column-entry.test.ts': 13,
  'tests/todo-notes-line-card.test.ts': 13,
  'tests/toolbar-buttons.test.ts': 13,
  'tests/day-cards-fit.test.ts': 12,
  'tests/editor-history.test.ts': 12,
  'tests/grid-band-normalization.test.ts': 12,
  'tests/live-updates.test.ts': 12,
  'tests/script-color-mix.test.ts': 12,
  'tests/editor-grid-modes.test.ts': 11,
  'tests/editor-panel-search.test.ts': 11,
  'tests/editor-pick.test.ts': 11,
  'tests/kit-shape.test.ts': 11,
  'tests/todo-hide-when-empty.test.ts': 11,
  'tests/whose-it-is.test.ts': 11,
  'tests/check-i18n-rules.test.ts': 10,
  'tests/editor-misplaced-notice.test.ts': 10,
  'tests/editor-search-jump.test.ts': 10,
  'tests/filter-people.test.ts': 10,
  'tests/todo-visibility.test.ts': 10,
  'tests/card-template-whitespace.test.ts': 9,
  'tests/draws-per-frame.test.ts': 9,
  'tests/editor-column-list.test.ts': 9,
  'tests/editor-folded-values.test.ts': 9,
  'tests/editor-keeps-authored-defaults.test.ts': 9,
  'tests/editor-language-files.test.ts': 9,
  'tests/editor-mode-bar.test.ts': 9,
  'tests/editor-year-page.test.ts': 9,
  'tests/what-is-said.test.ts': 9,
  'tests/day-tap-add.test.ts': 8,
  'tests/editor-full-size.test.ts': 8,
  'tests/editor-layout-lines.test.ts': 8,
  'tests/editor-reset-card-line.test.ts': 8,
  'tests/editor-search-full.test.ts': 8,
  'tests/editor-todo-lists.test.ts': 8,
  'tests/todo-first-paint.test.ts': 8,
  'tests/todo-zero-impact-search.test.ts': 8,
  'tests/editor-host.test.ts': 7,
  'tests/editor-pages.test.ts': 7,
  'tests/hass-relevance.test.ts': 7,
  'tests/null-config-sweep.test.ts': 7,
  'tests/v8-migrate.test.ts': 7,
  'tests/v8-report.test.ts': 5,
  'tests/compact-payloads.test.ts': 4,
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
