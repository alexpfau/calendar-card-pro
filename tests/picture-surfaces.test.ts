import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';

import { render as litRender } from 'lit';
import ts from 'typescript';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FROZEN_NOW, buildConfig } from './fixtures';
import type * as Types from '../src/config/types';
import * as Leaves from '../src/rendering/leaves';
import { renderPicture } from '../src/rendering/picture';
import { todoListLabel } from '../src/utils/todos-loader';
import '../src/calendar-card-pro';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

/**
 * Every picture the card draws is decoded before it paints (backlog item 698). WebKit decoded a
 * large picture drawn by a new `<img>` asynchronously under the card's fades and slides, and the
 * picture painted blank for 40 to 85 ms while its ring and name did not. `renderPicture` in
 * `src/rendering/picture.ts` is the one template that draws a picture, and it carries
 * `decoding="sync"`; the module's docblock has the mechanism.
 *
 * Two mechanisms check that, and they fail differently. The source scan reads every file under
 * `src/` for a picture drawn any other way, so a new surface fails before anything renders it.
 * The rendered check mounts the card in each layout with pictures in every place a calendar's
 * label goes, and reads what was drawn, so a surface the scan's patterns cannot express still
 * fails where it renders.
 */

const SRC = join(__dirname, '..', 'src');
const PICTURE_MODULE = join(SRC, 'rendering', 'picture.ts');

/**
 * Find image tags in string and template text, not in type arguments or comments, and recognize
 * calls and constructors even when their arguments span lines.
 *
 * @param source - The file
 * @returns Each match, with the line it starts on
 */
function picturesElsewhere(source: string): string[] {
  const file = ts.createSourceFile('scan.ts', source, ts.ScriptTarget.Latest);
  const positions: number[] = [];
  function visit(node: ts.Node): void {
    if (ts.isStringLiteral(node) || ts.isTemplateLiteralToken(node)) {
      for (const match of node.getText(file).matchAll(/<img(?![\w-])/gi)) {
        positions.push(node.getStart(file) + match.index);
      }
    } else if (ts.isCallExpression(node)) {
      const callee = node.expression;
      const name = ts.isPropertyAccessExpression(callee) ? callee.name : callee;
      if (ts.isIdentifier(name) && ['createElement', 'createElementNS'].includes(name.text)) {
        const tag = node.arguments[name.text === 'createElementNS' ? 1 : 0];
        if (tag && ts.isStringLiteralLike(tag) && tag.text.toLowerCase() === 'img') {
          positions.push(node.getStart(file));
        }
      }
    } else if (ts.isNewExpression(node)) {
      const callee = node.expression;
      if (
        (ts.isIdentifier(callee) && callee.text === 'Image') ||
        (ts.isPropertyAccessExpression(callee) &&
          callee.name.text === 'Image' &&
          ts.isIdentifier(callee.expression) &&
          ['window', 'globalThis', 'self'].includes(callee.expression.text))
      ) {
        positions.push(node.getStart(file));
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(file);
  const lines = source.split('\n');
  return positions.map((position) => {
    const { line } = file.getLineAndCharacterOfPosition(position);
    return `line ${line + 1}: ${lines[line].trim()}`;
  });
}

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sources(path);
    return entry.name.endsWith('.ts') ? [path] : [];
  });
}

describe('the source draws every picture through renderPicture', () => {
  it('finds a picture drawn any other way, and not one named in a comment', () => {
    // The matcher, proved on both sides before it is trusted with the tree.
    expect(picturesElsewhere('return html`<img src=${src} alt="" />`;')).toHaveLength(1);
    expect(picturesElsewhere('html`<img\n  src=${src}\n/>`')).toHaveLength(1);
    expect(picturesElsewhere('html`<img${attributes}>`')).toHaveLength(1);
    expect(picturesElsewhere("const img = document.createElement('img');")).toHaveLength(1);
    expect(picturesElsewhere('const img = document.createElement(\n  "img",\n);')).toHaveLength(1);
    expect(picturesElsewhere("document.createElementNS(HTML, 'img')")).toHaveLength(1);
    expect(picturesElsewhere('const probe = new Image();')).toHaveLength(1);
    expect(picturesElsewhere('a();\nhtml`<img src=${x} />`;\nb();')).toEqual([
      'line 2: html`<img src=${x} />`;',
    ]);
    expect(picturesElsewhere('// it drew a broken `<img>` for it')).toEqual([]);
    expect(picturesElsewhere('/**\n * point an `<img>` straight at it\n */\nconst a = 1;')).toEqual(
      [],
    );
    expect(picturesElsewhere("const glob = 'src/**/*.ts'; html`<img />`; // */")).toHaveLength(1);
    expect(picturesElsewhere("document.createElement('image-viewer')")).toEqual([]);
    expect(picturesElsewhere('html`<imgx>`')).toEqual([]);
    expect(picturesElsewhere('type Gallery = Array<Img>;')).toEqual([]);
    expect(picturesElsewhere('html`<IMG>`')).toHaveLength(1);
  });

  it.each([
    "document.createElement('IMG');",
    'new window.Image();',
    'new globalThis.Image();',
    'new self.Image();',
  ])('finds %s', (source) => {
    expect(picturesElsewhere(source)).toEqual([`line 1: ${source}`]);
  });

  it('draws no <img> outside src/rendering/picture.ts', () => {
    const files = sources(SRC);
    // A scan that read nothing would pass; the tree has well over a hundred files.
    expect(files.length).toBeGreaterThan(100);
    expect(files).toContain(PICTURE_MODULE);
    const found = files
      .filter((file) => file !== PICTURE_MODULE)
      .flatMap((file) =>
        picturesElsewhere(readFileSync(file, 'utf8')).map(
          (line) => `${relative(SRC, file)}: ${line}`,
        ),
      )
      .map((line) => line.replace(/: line \d+: /, ': '));
    // One image the card makes and never draws: the copy `holdPicture` keeps of an avatar's picture
    // so a view's new <img> elements find it in memory (backlog item 850). It is never painted, so
    // the decoding rule does not reach it.
    expect(found).toEqual(['todos/avatar.ts: const image = new Image();']);
  });
});

/** Every `<img>` under a root, through every shadow root below it. */
function picturesIn(root: ParentNode): HTMLImageElement[] {
  const found = Array.from(root.querySelectorAll('img'));
  for (const element of Array.from(root.querySelectorAll('*'))) {
    if (element.shadowRoot) found.push(...picturesIn(element.shadowRoot));
  }
  return found;
}

describe('renderPicture', () => {
  afterEach(() => document.body.replaceChildren());

  it('draws a picture decoded before it paints, with what it was given', () => {
    const host = document.createElement('div');
    litRender(
      renderPicture('/local/anna.png', {
        className: 'label-image',
        alt: 'Anna',
        style: 'left:1px',
        draggable: false,
      }),
      host,
    );
    const [img] = picturesIn(host);
    expect(img.getAttribute('decoding')).toBe('sync');
    expect(img.getAttribute('src')).toBe('/local/anna.png');
    expect(img.getAttribute('class')).toBe('label-image');
    expect(img.getAttribute('alt')).toBe('Anna');
    expect(img.getAttribute('style')).toBe('left:1px');
    expect(img.getAttribute('draggable')).toBe('false');
  });

  it('leaves out what it was not given', () => {
    const host = document.createElement('div');
    litRender(renderPicture('/local/anna.png', { alt: '' }), host);
    const [img] = picturesIn(host);
    expect(img.getAttribute('decoding')).toBe('sync');
    expect(img.hasAttribute('class')).toBe(false);
    expect(img.hasAttribute('style')).toBe(false);
    expect(img.hasAttribute('draggable')).toBe(false);
  });

  it('draws a to-do list picture through it too', () => {
    const host = document.createElement('div');
    litRender(
      todoListLabel({ label: '/local/anna.png' }, 'todo.anna', { states: {} } as Types.Hass),
      host,
    );
    const pictures = picturesIn(host);
    expect(pictures).toHaveLength(1);
    expect(pictures[0].getAttribute('decoding')).toBe('sync');
  });

  it('draws a picture today indicator through it', () => {
    const host = document.createElement('div');
    litRender(
      Leaves.renderTodayIndicator(buildConfig({ today_indicator: '/local/today.png' }), true),
      host,
    );
    const pictures = picturesIn(host);
    expect(pictures).toHaveLength(1);
    expect(pictures[0].getAttribute('decoding')).toBe('sync');
  });
});

interface Card extends HTMLElement {
  setConfig(config: Record<string, unknown>): void;
  hass: Types.Hass;
  readonly updateComplete: Promise<boolean>;
}

const ANNA = 'calendar.anna';
const BEN = 'calendar.ben';
const state = (id: string, name: string) => ({
  entity_id: id,
  state: 'off',
  attributes: { friendly_name: name, supported_features: 7 },
});
const today = FROZEN_NOW.toISOString().slice(0, 10);
const tomorrow = new Date(FROZEN_NOW.getTime() + 86_400_000).toISOString().slice(0, 10);
const EVENTS: Record<string, unknown[]> = {
  [ANNA]: [
    {
      summary: 'Dentist',
      start: { dateTime: `${today}T14:00:00Z` },
      end: { dateTime: `${today}T15:00:00Z` },
    },
    { summary: 'Holiday', start: { date: today }, end: { date: tomorrow } },
  ],
  [BEN]: [
    {
      summary: 'Football',
      start: { dateTime: `${today}T16:00:00Z` },
      end: { dateTime: `${today}T17:00:00Z` },
    },
  ],
};

async function mount(config: Record<string, unknown>): Promise<Card> {
  const card = document.createElement('calendar-card-pro-dev') as unknown as Card;
  card.setConfig({
    entities: [
      { entity: ANNA, label: '/local/anna.png' },
      { entity: BEN, label: '/local/ben.png' },
    ],
    days_to_show: 3,
    show_empty_days: true,
    allday_badge: 'title',
    today_indicator: '/local/today.png',
    ...config,
  });
  card.hass = {
    states: {
      [ANNA]: state(ANNA, 'Anna'),
      [BEN]: state(BEN, 'Ben'),
    } as unknown as Types.Hass['states'],
    locale: { language: 'en', time_format: '24' },
    callApi: vi.fn(async (_method: string, path: string) => {
      const id = Object.keys(EVENTS).find((each) => path.includes(`${each}?`));
      return id ? EVENTS[id] : [];
    }),
    callService: vi.fn(),
    localize: (key: string) => key,
  } as unknown as Types.Hass;
  document.body.appendChild(card);
  await vi.waitFor(() => expect(card.shadowRoot?.textContent).toContain('Football'));
  await card.updateComplete;
  return card;
}

describe('every picture a card draws is decoded before it paints', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(FROZEN_NOW);
  });

  afterEach(() => {
    document.body.replaceChildren();
    localStorage.clear();
    vi.useRealTimers();
  });

  // Where each layout draws a picture with this card: its container's class, and how many.
  it.each([
    [
      'List with lanes',
      { view: 'list', lanes: true },
      { 'lane-label': 2, 'today-indicator-container': 1 },
    ],
    [
      'Columns with lanes',
      { view: 'column', lanes: true },
      { 'lane-label': 2, 'today-indicator-container': 1 },
    ],
    [
      'List',
      { view: 'list' },
      { summary: 2, 'allday-title-pill': 1, 'today-indicator-container': 1 },
    ],
    [
      'Columns',
      { view: 'column' },
      { summary: 2, 'allday-title-pill': 1, 'today-indicator-container': 1 },
    ],
    [
      'Grid',
      { view: 'grid' },
      { summary: 2, 'grid-banner-label': 1, 'today-indicator-container': 1 },
    ],
    ['Month', { view: 'month' }, { 'month-line-label': 2, 'grid-banner-label': 1 }],
  ])('%s', async (_name, config, expected: Record<string, number>) => {
    const card = await mount(config);
    const pictures = picturesIn(card.shadowRoot!);
    const where: Record<string, number> = {};
    for (const img of pictures) {
      // A profile's avatar is drawn where a picture label was (backlog item 821): its place is
      // the avatar's.
      const place = (img.closest('.ccp-avatar') ?? img).parentElement!.classList[0];
      where[place] = (where[place] ?? 0) + 1;
    }
    // Each picture expected where it is drawn, so a check of an empty layout proves nothing.
    expect(where).toEqual(expected);
    expect(pictures.filter((img) => img.getAttribute('decoding') !== 'sync')).toEqual([]);
  });
});
