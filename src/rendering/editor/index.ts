/**
 * Public entry point for the schema-driven editor build. The card reads the element and its
 * version (`adoptEditorComponent`), and nothing else: every value exported here ships in the
 * editor file whether anything uses it or not, so the editor's other modules are imported from
 * where they live.
 */
export { CalendarCardProEditor } from './element';
export { EDITOR_VERSION } from './version';
