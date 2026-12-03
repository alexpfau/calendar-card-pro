/**
 * The field index against the editor it draws, in the workspace this file's name gives: the field
 * names in each corpus state, and each field's label and helper as the form drawing it resolves
 * them. The five files are identical, so that they run side by side
 * (`helpers/field-index-walk.ts` › `walkShard`); `editor-field-index.test.ts` checks that each has
 * its file and that together they draw every workspace.
 */
import { walkShard } from './helpers/field-index-walk';

walkShard(import.meta.url);
