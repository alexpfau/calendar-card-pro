/**
 * Public entry point for the schema-driven editor build. The card reads the element and its
 * version (`adoptEditorComponent`), the report on a configuration that somebody asks for in the
 * browser's console (`_reportConfig`), and nothing else: every value exported here ships in the
 * editor file whether anything uses it or not, so the editor's other modules are imported from
 * where they live.
 */
export { CalendarCardProEditor } from './element';
export { reportConfig } from '../../config/v8/report';
export { EDITOR_VERSION } from './version';
