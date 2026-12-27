import { execSync } from 'node:child_process';
import { defineConfig, type HeadConfig, type MarkdownOptions, type UserConfig } from 'vitepress';

const REPO = 'https://github.com/alexpfau/calendar-card-pro';

/**
 * Set only by `.github/workflows/docs-preview.yml`. The production build on Workers Builds
 * never sets it, so everything keyed on it is inert for the site published from `main`. The
 * preview host already sends `X-Robots-Tag: noindex`; the meta tag keeps a page marked if it
 * is ever served without that header, and the title label keeps anyone from mistaking the
 * preview for the released docs.
 */
const PREVIEW = process.env.DOCS_PREVIEW === '1';
const PREVIEW_HEAD: HeadConfig[] = PREVIEW
  ? [['meta', { name: 'robots', content: 'noindex, nofollow' }]]
  : [];

/**
 * The docs reference their images as raw.githubusercontent.com URLs on `main`, so a preview
 * of unreleased docs would show only the images `main` already has: new ones 404 and changed
 * ones show their released version. Preview builds point those URLs at the commit being
 * built instead. The commit SHA rather than the branch name, so a preview keeps showing the
 * images that match its text after the branch moves on.
 *
 * Two hooks, because VitePress splits a page in two before rendering it. `preConfig`
 * rewrites the Markdown source before parsing, which reaches the prerendered HTML and the
 * page's client chunk alike; `transformPageData` rewrites the frontmatter, which VitePress
 * strips off first, so the home page's hero image would otherwise stay on `main`. Both are
 * added only in a preview build, which leaves the resolved production config exactly as it
 * was. The `og:image` in `head` is left alone: it never renders on the page.
 */
const RAW_MAIN = 'https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/';
const RAW_BUILT = PREVIEW
  ? RAW_MAIN.replace(/main\/$/, `${execSync('git rev-parse HEAD', { encoding: 'utf8' }).trim()}/`)
  : RAW_MAIN;

/** Point every raw `main` URL in a string, or in the strings of a plain value, at RAW_BUILT. */
function fromBuiltCommit<T>(value: T): T {
  if (typeof value === 'string') return value.replaceAll(RAW_MAIN, RAW_BUILT) as T;
  if (Array.isArray(value)) return value.map(fromBuiltCommit) as T;
  if (
    value !== null &&
    typeof value === 'object' &&
    Object.getPrototypeOf(value) === Object.prototype
  ) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fromBuiltCommit(v)])) as T;
  }
  return value;
}

const PREVIEW_MARKDOWN: MarkdownOptions = PREVIEW
  ? {
      preConfig(md) {
        md.core.ruler.before('normalize', 'preview_images_from_built_commit', (state) => {
          state.src = fromBuiltCommit(state.src);
        });
      },
    }
  : {};

const PREVIEW_PAGE_DATA: Pick<UserConfig, 'transformPageData'> = PREVIEW
  ? {
      transformPageData(pageData) {
        pageData.frontmatter = fromBuiltCommit(pageData.frontmatter);
      },
    }
  : {};

/**
 * Strip emoji and keycap section numbers so they never reach a URL.
 *
 * VitePress keeps emoji in heading slugs, which produces fragments like
 * `#📅-calendar-events-display`. GitHub strips them, so removing them here
 * keeps anchors ASCII, copy-pasteable, and identical to the anchors the README
 * has always used.
 */
function stripDecorations(str: string): string {
  return str
    .replace(/[0-9]\uFE0F?\u20E3/gu, '') // keycap section numbers, e.g. 4️⃣
    .replace(/\p{Extended_Pictographic}/gu, '') // emoji
    .replace(/[\uFE0E\uFE0F]/gu, ''); // stray variation selectors
}

/** VitePress's default slugify, applied after decorations are removed. */
function slugify(str: string): string {
  return stripDecorations(str)
    .normalize('NFKD')
    .replace(/[\u0300-\u036F]/g, '')
    .replace(/[\u2000-\u206F\u2E00-\u2E7F\\'!"#$%&()*+,./:;<=>?@[\]^`{|}~]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/^(\d)/, '_$1')
    .toLowerCase();
}

/**
 * The Example Stories, in sidebar order. One complete card per page, each for a place in a
 * home or a small business. Family Hub and Hallway Agenda keep the /guide/ URLs they were published under as
 * walkthroughs, because the release notes and the README link to them, and the newer stories
 * sit beside them; the overview keeps /reference/examples for the same reason. Because the
 * URLs share no prefix, the top nav's highlight for the group is built from this list rather
 * than from a path pattern, so a story added here is highlighted without a second edit.
 */
const EXAMPLE_STORIES = [
  { text: 'Overview', link: '/reference/examples' },
  { text: 'Small Card, Big Picture', link: '/guide/small-card-big-picture' },
  { text: 'Family Hub', link: '/guide/family-calendar' },
  { text: 'Compact Phone Agenda', link: '/guide/now-and-next' },
  { text: 'Hallway Agenda', link: '/guide/one-calendar-many-purposes' },
  { text: 'Chores & Shopping', link: '/guide/chores-and-shopping' },
  { text: 'Coffee Shop', link: '/guide/coffee-shop' },
  { text: 'Birthdays & Holidays', link: '/guide/birthdays-and-holidays' },
  { text: 'Year on the Wall', link: '/guide/year-on-the-wall' },
  { text: 'Bin Day', link: '/guide/bin-day' },
  { text: 'House Log', link: '/guide/house-log' },
];
const EXAMPLE_STORIES_MATCH = `^(${EXAMPLE_STORIES.map((story) => story.link).join('|')})$`;

/** The Layouts group, in sidebar order: the chooser, then each layout's page. */
const LAYOUTS = [
  { text: 'Choose a Layout', link: '/features/layouts' },
  { text: 'Agenda', link: '/features/agenda' },
  { text: 'List', link: '/features/list-view' },
  { text: 'Column List', link: '/features/column-list' },
  { text: 'Day Cards', link: '/features/column-view' },
  { text: 'Summary', link: '/features/summary-view' },
  { text: 'Grid', link: '/features/grid-view' },
  { text: 'Month', link: '/features/month-view' },
  { text: 'Year', link: '/features/year-view' },
];
const LAYOUTS_MATCH = `^(${LAYOUTS.map((page) => page.link).join('|')})$`;

/**
 * Pages local search leaves out: the architecture pages and the release archive. They are for
 * contributors and history, and ranked first for everyday words such as "month" and "language",
 * above the pages a reader was looking for. What's New stays searchable. Matched on the page's
 * source path, as VitePress hands it to `_render`.
 */
const UNSEARCHED = /^(architecture(-[a-z]+)?|RELEASE_NOTES)\.md$/;

export default defineConfig({
  ...PREVIEW_PAGE_DATA,
  title: PREVIEW ? 'Calendar Card Pro (Preview)' : 'Calendar Card Pro',
  description:
    'A sleek, fast and highly customizable calendar card for Home Assistant. Display upcoming events beautifully.',
  lang: 'en-US',
  cleanUrls: true,
  lastUpdated: true,

  // Fail the build on broken internal links. This is the main reason the site
  // is worth having: the README's anchors could only ever be checked by hand.
  ignoreDeadLinks: false,

  // Internal engineering docs live in the repo for contributors but must not deploy to
  // the public site: they are working notes, not user documentation, and a published one
  // was reachable and indexable while describing an unbuilt feature as though it existed.
  srcExclude: ['development/**'],

  markdown: {
    ...PREVIEW_MARKDOWN,
    anchor: { slugify },

    // Home Assistant templates ({{ ... }}) appear throughout these docs and Vue
    // would otherwise try to evaluate them as expressions. Fenced blocks are
    // already v-pre'd by VitePress; this extends the same treatment to inline
    // code so `{{` can be written in prose without escaping.
    config(md) {
      // Vue drops a line break between two elements, which would glue a bold lead-in to a link.
      md.renderer.rules.softbreak = () => ' ';
      const defaultRender =
        md.renderer.rules.code_inline ??
        ((tokens, idx, _o, _e, self) => self.renderToken(tokens, idx, _o));
      md.renderer.rules.code_inline = (tokens, idx, options, env, self) => {
        tokens[idx].attrSet('v-pre', '');
        return defaultRender(tokens, idx, options, env, self);
      };
    },
  },

  head: [
    ...PREVIEW_HEAD,
    // Favicon order matters. Browsers pick the best-matching <link rel="icon">
    // and, on a tie, the last one — so SVG-capable browsers take the SVG below.
    // The ICO must use a plain rel="icon": rel="alternate icon" is not in the
    // WHATWG spec and Safari (which gained SVG favicon support only in 26.0)
    // does not reliably fall back to it, leaving older Safari with no icon.
    ['link', { rel: 'icon', href: '/favicon.ico', sizes: '32x32' }],
    ['link', { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }],
    ['link', { rel: 'apple-touch-icon', href: '/apple-touch-icon.png', sizes: '180x180' }],
    ['meta', { name: 'theme-color', content: '#03a9f4' }],
    ['meta', { property: 'og:type', content: 'website' }],
    ['meta', { property: 'og:title', content: 'Calendar Card Pro for Home Assistant' }],
    [
      'meta',
      {
        property: 'og:image',
        content:
          'https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/header_landing_og.png',
      },
    ],
  ],

  themeConfig: {
    search: {
      provider: 'local',
      options: {
        _render(src, env, md) {
          const html = md.render(src, env);
          return UNSEARCHED.test(env.relativePath) ? '' : html;
        },
        // What's New and the upgrades to older versions stay findable, below every page that says
        // how things are now. VitePress ships this function to the browser as text, so it must
        // name nothing outside itself.
        miniSearch: {
          searchOptions: {
            boostDocument: (id: string, _term: string, stored?: Record<string, unknown>) => {
              const under = [stored?.title, ...((stored?.titles as string[] | undefined) ?? [])];
              const old = /Upgrading (From v[56]|to Profiles in v7)/;
              const isOld = under.some((title) => old.test(String(title)));
              return id.startsWith('/guide/whats-new') || isOld ? 0.1 : 1;
            },
          },
        },
      },
    },

    // One entry per sidebar group that leads somewhere of its own: Guide, Example Stories, Layouts,
    // Features (the index of every feature page), Reference and Project. What's New sits in the
    // Guide group and has an entry of its own as well, so Guide lights only for the pages it leads
    // to. Layouts lights for its five pages; Features for every other feature page.
    nav: [
      {
        text: 'Guide',
        link: '/guide/installation',
        activeMatch: '^/guide/(installation|usage|upgrading)$',
      },
      { text: 'Example Stories', link: '/reference/examples', activeMatch: EXAMPLE_STORIES_MATCH },
      { text: 'Layouts', link: '/features/layouts', activeMatch: LAYOUTS_MATCH },
      {
        text: 'Features',
        link: '/features/',
        activeMatch: `^/features/(?!(${LAYOUTS.map((page) => page.link.slice('/features/'.length)).join('|')})$)`,
      },
      {
        text: 'Reference',
        link: '/reference/configuration',
        activeMatch: '^/reference/(?!examples)',
      },
      {
        text: 'Project',
        link: '/contributing',
        activeMatch: '^/(contributing|architecture(-[a-z]+)?|RELEASE_NOTES)$',
      },
      { text: "What's New", link: '/guide/whats-new' },
      { text: 'Help', link: '/guide/troubleshooting' },
    ],

    // The groups follow the visual editor's overview, so a reader finds a setting under the word
    // the editor puts it under: Calendars, Whole Card and Layouts.
    sidebar: [
      {
        text: 'Guide',
        collapsed: false,
        items: [
          { text: 'Installation', link: '/guide/installation' },
          { text: 'Usage', link: '/guide/usage' },
          { text: 'Upgrading & Going Back', link: '/guide/upgrading' },
          { text: 'Something Isn’t Right', link: '/guide/troubleshooting' },
          { text: "What's New", link: '/guide/whats-new' },
        ],
      },
      { text: 'Example Stories', collapsed: true, items: EXAMPLE_STORIES },
      { text: 'Layouts', collapsed: false, items: LAYOUTS },
      {
        text: 'Calendars & Events',
        collapsed: false,
        items: [
          { text: 'Calendars', link: '/features/core-settings' },
          { text: 'Profiles', link: '/features/people' },
          { text: 'Calendar Lanes', link: '/features/lanes' },
          { text: 'To-dos', link: '/features/todos' },
          { text: 'Filtering & Text Replacement', link: '/features/filtering' },
          { text: 'Event Content & Display', link: '/features/event-content' },
          { text: 'Split Multi-Day Events', link: '/features/multi-day-events' },
          { text: 'Dynamic Start Date', link: '/features/start-date-offset' },
          { text: 'Weather Integration', link: '/features/weather' },
        ],
      },
      {
        text: 'Whole Card',
        collapsed: false,
        items: [
          { text: 'Visual Configuration Editor', link: '/features/editor' },
          { text: 'Layout & Appearance', link: '/features/layout-appearance' },
          { text: 'Header Toolbar', link: '/features/header-toolbar' },
          { text: 'Templates for Titles & Calendar Colors', link: '/features/title-templates' },
          { text: 'Actions & Interactions', link: '/features/actions' },
        ],
      },
      {
        text: 'Advanced',
        collapsed: false,
        items: [
          { text: 'Theming & Card-Mod', link: '/features/theming' },
          { text: 'Class Names for Card-Mod', link: '/features/class-names' },
          { text: 'Performance & Caching', link: '/features/performance' },
        ],
      },
      {
        text: 'Reference',
        collapsed: false,
        items: [{ text: 'Configuration Options', link: '/reference/configuration' }],
      },
      {
        text: 'Project',
        collapsed: true,
        items: [
          { text: 'Contributing & Roadmap', link: '/contributing' },
          {
            text: 'Architecture',
            collapsed: true,
            items: [
              { text: 'Overview', link: '/architecture' },
              { text: 'Data Loading & Caching', link: '/architecture-data' },
              { text: 'Rendering & Views', link: '/architecture-rendering' },
              { text: 'Interaction & Event Writes', link: '/architecture-interaction' },
              { text: 'Toolbar & Navigation', link: '/architecture-toolbar' },
            ],
          },
          { text: 'Release Notes', link: '/RELEASE_NOTES' },
        ],
      },
    ],

    socialLinks: [{ icon: 'github', link: REPO }],

    editLink: {
      pattern: `${REPO}/edit/dev/docs/:path`,
      text: 'Edit this page on GitHub',
    },

    outline: { level: [2, 3] },

    footer: {
      message: `Released under the <a href="${REPO}/blob/main/LICENSE">MIT License</a>.`,
      copyright: `Copyright © 2025–${new Date().getFullYear()} Alex Pfau`,
    },
  },
});
