/**
 * A field lifted into a form of its own writes what its panel's form writes, in the workspace this
 * file's name gives. The five files are identical, so that they run side by side
 * (`helpers/field-index-lift.ts` › `liftShard`); `editor-field-index.test.ts` checks that each has
 * its file and that together they lift in every workspace.
 */
import { liftShard } from './helpers/field-index-lift';

liftShard(import.meta.url);
