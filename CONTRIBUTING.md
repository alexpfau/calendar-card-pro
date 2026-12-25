# Contributing to Calendar Card Pro

Thank you for your interest in contributing to Calendar Card Pro! This document outlines the process for contributing to the project, including code changes, translations, and bug reports.

## Understanding the Codebase

Before contributing code, I strongly recommend reviewing my [architecture documentation](./docs/architecture.md). The overview maps the modules, states the design principles, and points to four pages beside it:

- [Data Loading & Caching](./docs/architecture-data.md): how events are fetched, cached and kept live, and what keeps the card fast
- [Rendering & Views](./docs/architecture-rendering.md): how the list, column and grid layouts are drawn
- [Interaction & Event Writes](./docs/architecture-interaction.md): gestures, actions and editing events
- [Toolbar & Navigation](./docs/architecture-toolbar.md): the header toolbar, paging and search

## Development Environment Setup

1. Fork the repository
2. Clone your fork: `git clone https://github.com/[your-username]/calendar-card-pro.git`
3. Install dependencies: `npm install`
4. Start development mode: `npm run dev`
5. The build emits into `dist/` the card, `calendar-card-pro-dev.js`, one file per card
   language, `calendar-card-pro-dev-de.js` and so on, the editor, `editor-dev.js`, one file per
   editor language, `editor-dev-de.js` and so on, the to-do file, `todos-dev.js`, and the
   time-zone file, `zone-dev.js` — the card
   fetches its language before it first draws and the editor by URL when someone opens it, and
   the editor fetches the language it is drawn in. All of them are installed together; a production build (`npm run build`) emits
   the same files without the `-dev` suffix, and those are exactly what a release attaches
6. For testing in Home Assistant, follow the [testing instructions](#testing-in-home-assistant)

## Branch Structure

The repository follows this branch structure:

- **`main`**: Production-ready code, each release is tagged
- **`dev`**: Ongoing development branch where features are integrated
- **Feature branches**: Individual features/fixes (branch from `dev`, merge back to `dev` via PRs)

### Workflow

1. Create feature branches from `dev` for new features or bug fixes
2. Develop and test your changes in the feature branch
3. Submit a PR to merge your feature branch into `dev`
4. After review and testing, changes in `dev` are periodically merged into `main` for releases

## Testing in Home Assistant

To test your changes in a real Home Assistant environment:

1. Copy **every** build output into your Home Assistant's `www/community/calendar-card-pro/`
   folder, keeping them side by side in the same directory:
   - `dist/calendar-card-pro-dev.js`
   - `dist/calendar-card-pro-dev-*.js`, the card's languages
   - `dist/editor-dev.js`
   - `dist/editor-dev-*.js`, the editor's languages
   - `dist/todos-dev.js`, for a card with to-do lists
   - `dist/zone-dev.js`, for a card that shows a time zone other than the device's
2. Add the resource to Home Assistant. Register **only the card** — the editor is never a
   Lovelace resource, because the card loads it on demand:
   ```yaml
   url: /hacsfiles/calendar-card-pro/calendar-card-pro-dev.js
   type: module
   ```
3. Add the card to your dashboard using type: `custom:calendar-card-pro-dev`
4. Test with various calendar types and configurations
5. Verify performance with both small and large event sets

> **⚠️ Copy every file, not just the card**
>
> The card loads the visual editor on demand, resolving `./editor-dev.js` against its own
> URL. Copy only `calendar-card-pro-dev.js` and an English card renders perfectly — then the
> editor 404s the moment you open it, which looks like a code bug rather than a missing
> file. The card loads its own language from `./calendar-card-pro-dev-<code>.js`, and the
> editor its language from `./editor-dev-<code>.js`; without them a card in another language
> draws in English and the editor opens in English, so you would be testing the fallback.
> All of them must sit in the same directory.

> **💡 Pro Tip: Defeating Home Assistant's Aggressive Caching**
>
> Home Assistant aggressively caches resources, and sometimes your changes won't appear even after clearing browser cache or restarting Home Assistant. To solve this:
>
> 1. Add a version query parameter to your resource URL:
>    ```yaml
>    url: /hacsfiles/calendar-card-pro/calendar-card-pro-dev.js?v=1
>    type: module
>    ```
> 2. Each time you update the file and want to test new changes, increment the version number:
>    ```yaml
>    url: /hacsfiles/calendar-card-pro/calendar-card-pro-dev.js?v=2
>    type: module
>    ```
>
> You only ever bump this on the card. The card copies its own query string onto the URLs
> it builds for its language file, the editor, the to-do file and every other file of its own, and the
> editor onto its language file's, so `?v=2` fetches `calendar-card-pro-dev-de.js?v=2`, `editor-dev.js?v=2`
> and `editor-dev-de.js?v=2` as well and none can fall out of sync —
> provided you remembered to copy the new files across.

> **Note:** The build system emits the card, its language files, the editor, the editor's
> language files, the to-do file, the time-zone file, the dialogs' file and Year's, and renames all of them depending on the build mode:
>
> - Development build (`npm run dev`): `calendar-card-pro-dev.js` +
>   `calendar-card-pro-dev-<code>.js` + `editor-dev.js` + `editor-dev-<code>.js` + `todos-dev.js` +
>   `zone-dev.js` + `dialogs-dev.js` + `year-dev.js`
> - Production build (`npm run build`): `calendar-card-pro.js` + `calendar-card-pro-<code>.js` +
>   `editor.js` + `editor-<code>.js` + `todos.js` + `zone.js` +
>   `dialogs.js` + `year.js`
>
> This naming convention allows both development and production versions to coexist in the same Home Assistant directory, making it easier to test changes alongside the stable version installed via HACS. The Home Assistant card element name also includes the `-dev` suffix in development mode, ensuring there's no conflict between versions.

## Adding New Translations

Calendar Card Pro ships translations for the card and, separately, for the visual editor.
Wiring up a language touches several files across both, and missing one of them fails
silently — so the full, current instructions live in a single place rather than being
repeated here:

**→ [Adding Translations](https://calendar-card-pro.alexpfau.com/contributing#adding-translations)**

That guide covers both namespaces:

- **Card translations** — `src/translations/languages/*.json`. Each language but English ships
  as a file of its own, which a card loads only when drawn in it; each new one also needs wiring
  in `registry.ts`, `language-codes.ts` and `dayjs.ts`. These files
  must **not** contain an `editor` section; `npm run check:i18n` rejects one.
- **[Editor translations](https://calendar-card-pro.alexpfau.com/contributing#translating-the-editor)**
  — `src/rendering/editor/translations/*.json`, loaded only when the editor is opened.
  These are optional and may be partial: each key falls back to English on its own, so
  anything you leave out simply renders in English.

Whichever you are adding, verify it mechanically before opening a pull request:

```bash
npm run check:i18n
```

It checks the wiring, not the wording — it cannot tell you whether your Latvian reads well,
but it catches every way a language can end up half-registered, including the silent dayjs
one that leaves relative times quietly in English.

## Code Style and Quality Standards

- Follow TypeScript best practices and maintain strict typing
- Use the established module structure - place new code in the appropriate module
- Follow the existing patterns for similar functionality
- Document all public functions with JSDoc comments
- Run linting and formatting before submitting: `npm run lint` (the script already applies
  `--fix`) and `npm run format`. Formatting covers the whole repo, documentation included,
  and `npm run check:format` fails the pull request if you skip it
- Add a test when you add a config option. The Vitest suite in `tests/` is built from
  default config, so an option defaulting to `false` renders nothing and stays invisible
  to it unless a test turns the option on
- Keep bundle size in mind - avoid large dependencies

## Pull Request Process

1. Create a feature branch from `dev` (`feature/my-new-feature`)
2. Make your changes following our code style guidelines
3. Run every gate CI runs. A green local run should mean a green pull request:

   ```bash
   npx tsc --noEmit      # typecheck — deliberately not an npm script
   npm run lint
   npm run check:format  # prettier across the whole repo, docs included
   npm test
   npm run check:i18n    # translation wiring
   npm run check:docs    # docs and config parity — gates every PR, not only docs changes
   npm run docs:build    # compiles the docs site; catches pages check:docs cannot parse
   npm run build
   npm run check:bundle  # after the build; it reads dist/
   ```

   `check:docs` is the one that surprises people: it reads like a docs-only concern but
   gates every PR, and adding a config option without a reference-table row fails it —
   which is the point. `docs:build` is not redundant with it: `check:docs` reads the
   Markdown as text, while `docs:build` compiles it, so it is the only gate that catches a
   page VitePress cannot parse.

4. Submit a PR against the **`dev`** branch (not `main` — `main` only receives release
   PRs from `dev`)
5. Respond to any feedback during code review

## Bug Reports

When filing a bug report, please include:

1. A clear description of the issue
2. Steps to reproduce the problem
3. Expected behavior
4. Actual behavior
5. Version of Calendar Card Pro and Home Assistant
6. Browser and OS information
7. Screenshots if applicable

Thank you for contributing to Calendar Card Pro!
