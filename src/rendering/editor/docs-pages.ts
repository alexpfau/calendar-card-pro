/**
 * Where each editor page is explained on the documentation site (backlog item 307). The helpers
 * under the settings say only what is not obvious; the page's foot links here for the rest.
 *
 * Paths are site-relative with their anchor, and the link joins them to `DOCS_SITE`, so the
 * editor always opens an absolute address. `tests/editor-docs-links.test.ts` resolves every one
 * against the pages and headings in `docs/`, so a renamed heading fails there rather than
 * shipping a link into the void.
 */

import type { PageId } from './pages';
import { DOCS_SITE } from './stories';

/** A page of the editor that has a foot: a section page, a calendar entry, or one under More. */
export type DocsPage = PageId | 'entry' | 'audit' | 'notices' | 'profile';

/** Each page's documentation, as a path and anchor on the site. */
export const PAGE_DOCS: Readonly<Record<DocsPage, string>> = {
  opening: '/features/editor#how-a-layout-opens',
  which_events: '/features/filtering#event-filtering',
  card_header: '/features/header-toolbar',
  events_weather_language: '/features/editor#events-weather-language',
  day_header: '/features/layout-appearance#date-column-customization',
  events: '/features/event-content',
  size_spacing: '/features/layout-appearance#spacing-alignment',
  weather: '/features/weather',
  taps_refresh: '/features/actions',
  full_size: '/features/actions#opening-the-card-full-size',
  start: '/features/editor#where-the-card-opens',
  year: '/features/year-view',
  todos: '/features/todos',
  entry: '/features/core-settings#entity-configuration',
  audit: '/features/editor#stored-settings',
  notices: '/features/editor#options-the-card-ignores',
  profile: '/features/people',
};

/** The settings whose help leaves its exceptions to the site, by field, as a path and anchor there. */
export const SETTING_DOCS: Readonly<Record<string, string>> = {
  'layout:scroll': '/features/layout-appearance#scrolling-on',
  'layout:height_mode': '/features/layout-appearance#without-a-height',
  'card:todos.sidebar': '/features/todos#the-sidebar',
  'calendar:private': '/features/core-settings#private-for-everyone-but-you',
};

/**
 * The absolute address of what a setting's help leaves to the site.
 *
 * @param id - The setting's field
 * @returns Its address, undefined for a help that says it all
 */
export function settingDocsUrl(id: string): string | undefined {
  const path = SETTING_DOCS[id];
  return path === undefined ? undefined : `${DOCS_SITE}${path}`;
}

/**
 * The absolute address of a page's documentation.
 *
 * @param page - The page
 * @returns Its address on the documentation site
 */
export function docsUrl(page: DocsPage): string {
  return `${DOCS_SITE}${PAGE_DOCS[page]}`;
}
