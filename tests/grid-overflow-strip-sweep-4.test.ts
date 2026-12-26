/**
 * The width sweep of `grid-overflow-strip.test.ts`, for the cards this file's name gives. The four
 * files are identical, so that they run side by side (`helpers/overflow-strip-day.ts` ›
 * `sweepShard`); `grid-overflow-strip.test.ts` checks that each has its file and that together they
 * draw every card once.
 */
import { sweepShard } from './helpers/overflow-strip-day';

sweepShard(import.meta.url);
