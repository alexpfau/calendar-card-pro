/**
 * Converting an existing card (backlog item 822), held to the card itself: what the editor's
 * review calls clean changes nothing a viewer sees but the converted chips' faces, and what it
 * offers with changes does change something.
 *
 * Each card is one a release before people and shared spaces could hold
 * (`tests/helpers/identity-cards.ts`), plus a few the review must tell apart. For each, the card is
 * mounted as written and again as the review's Apply writes it, and the two summaries are compared
 * once the converted chips' faces and the keys they move to (`identity:<id>` for the calendar's id)
 * are set aside. The family is read by two viewers, one Ben's conditions hide and Ben himself.
 *
 * Friday, November 20, 2026, 10:00 UTC. Every name is invented.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { FIXTURES, type Fixture, home, mount, visible } from './helpers/identity-cards';
import { Recorder } from './helpers/zero-impact';
import * as Conversion from '../src/rendering/editor/conversion';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

let recorder: Recorder;

beforeEach(() => {
  localStorage.clear();
  recorder = new Recorder();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-20T10:00:00Z'));
  recorder.install();
});

afterEach(() => {
  document.body.replaceChildren();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.useRealTimers();
  recorder.uninstall();
});

/** Cards beyond the upgrade's own that the review must tell apart. */
const MORE: Readonly<Record<string, Fixture>> = {
  // No accent anywhere and a list linked to the calendar: the list draws in the lists' palette.
  'palette-list': {
    config: {
      toolbar: { show: true, legend: 'chips' },
      entities: [{ entity: 'calendar.leo', label: 'person.leo' }],
      todo_lists: [{ entity: 'todo.leo', link_calendar: 'calendar.leo' }],
    },
    names: { 'calendar.leo': 'Leo', 'todo.leo': 'Leo' },
    pictures: ['person.leo'],
  },
  // A linked list with a mark of its own, which the person's picture would replace.
  'list-mark': {
    config: {
      toolbar: { show: true, legend: 'chips' },
      entities: [{ entity: 'calendar.leo', label: 'person.leo', accent_color: '#43a047' }],
      todo_lists: [{ entity: 'todo.leo', link_calendar: 'calendar.leo', label: 'mdi:soccer' }],
    },
    names: { 'calendar.leo': 'Leo', 'todo.leo': 'Leo' },
    pictures: ['person.leo'],
  },
  // Two entries of one calendar, one with its own color.
  'entries-differ': {
    config: {
      toolbar: { show: true, legend: 'chips' },
      entities: [
        { entity: 'calendar.leo', label: 'person.leo', accent_color: '#43a047' },
        { entity: 'calendar.leo', label: 'person.leo', accent_color: '#000000', allowlist: 'x' },
      ],
    },
    names: { 'calendar.leo': 'Leo' },
    pictures: ['person.leo'],
  },
  // Hidden by default and left out of the filter, carried onto the person.
  'chip-switches': {
    config: {
      toolbar: { show: true, legend: 'chips' },
      entities: [
        {
          entity: 'calendar.leo',
          label: 'person.leo',
          accent_color: '#43a047',
          hidden_by_default: true,
        },
        { entity: 'calendar.maya', label: 'person.maya', show_in_legend: false },
        'calendar.ben',
      ],
    },
    names: { 'calendar.leo': 'Leo', 'calendar.maya': 'Maya', 'calendar.ben': 'Ben' },
    pictures: ['person.leo', 'person.maya'],
  },
  // A `belongs_to` naming an identity the card no longer has, which the new person must not claim.
  'dangling-owner': {
    config: {
      toolbar: { show: true, legend: 'chips' },
      entities: [
        { entity: 'calendar.anna', label: 'person.anna', accent_color: '#e91e63' },
        { entity: 'calendar.work', belongs_to: 'anna', accent_color: '#3f51b5' },
      ],
      todo_lists: [{ entity: 'todo.groceries', belongs_to: 'anna' }],
    },
    names: { 'calendar.anna': 'Anna', 'calendar.work': 'Work', 'todo.groceries': 'Groceries' },
    pictures: ['person.anna'],
  },
};

const CARDS: Readonly<Record<string, Fixture>> = { ...FIXTURES, ...MORE };

type Summary = {
  chips: Array<Record<string, unknown>>;
  menu: Array<Record<string, unknown>>;
  filter: string[];
  lanes: Array<Record<string, unknown>>;
  entries: Array<Record<string, unknown>>;
  lists: Array<Record<string, unknown>>;
};

/**
 * A summary with each converted calendar's new key read as its calendar's id, and its chip's
 * face set aside: what is left must not move.
 *
 * @param summary - The card's summary
 * @param keys - The converted calendars, by the key they moved to
 * @returns The summary to compare
 */
function settled(summary: unknown, keys: ReadonlyMap<string, string>): Summary {
  const read = structuredClone(summary) as Summary;
  const key = (value: unknown) =>
    typeof value === 'string' && keys.has(value) ? keys.get(value) : value;
  for (const chip of read.chips) {
    if (keys.has(chip.id as string)) {
      chip.id = key(chip.id);
      chip.face = false;
    }
  }
  // A card's first person brings Only (backlog item 823), and on a card that assigns, the menu's
  // Not assigned row: card-wide, said once above the review rather than by any one set.
  read.menu = read.menu.filter((row) => !(row.id === undefined && row.label === 'Not assigned'));
  // Only also draws the filter's button, whose menu holds Only's choices (RD3 §8), so a converted
  // card has a menu where the card as written, whose chips all fit, had none: card-wide too, and
  // the chips above still say what each converted calendar shows.
  read.menu = [];
  for (const row of read.menu) row.id = key(row.id);
  read.filter = read.filter.map((id) => key(id) as string).sort();
  for (const lane of read.lanes) lane.key = key(lane.key);
  for (const entry of read.entries) entry.lane = key(entry.lane);
  return read;
}

/**
 * The card as written, and as the candidates given convert it, each summarized.
 *
 * @param fixture - The card
 * @param chosen - The candidates to apply
 * @returns The summaries, the keys the converted calendars moved to and the YAML written
 */
async function convert(
  fixture: Fixture,
  chosen: ReadonlyArray<Conversion.Candidate>,
): Promise<{
  before: unknown;
  after: unknown;
  keys: Map<string, string>;
  raw: Record<string, unknown>;
}> {
  const before = visible(await mount(fixture.config, fixture));
  document.body.replaceChildren();
  localStorage.clear();
  const { raw, ids } = Conversion.applyCandidates(fixture.config, chosen);
  const keys = new Map<string, string>();
  chosen.forEach((candidate, index) => {
    const id = ids[index];
    if (id === undefined) return;
    for (const unit of candidate.units) keys.set(`identity:${id}`, unit.calendar);
  });
  const after = visible(await mount(raw as Record<string, unknown>, fixture));
  return { before, after, keys, raw: raw as Record<string, unknown> };
}

/** The verdicts the review gives a card, by candidate. */
function verdicts(fixture: Fixture): Record<string, string> {
  const review = Conversion.reviewOf(fixture.config, home(fixture));
  return Object.fromEntries(review.candidates.map((each) => [each.key, each.verdict]));
}

describe('the review', () => {
  it('gives each card the verdicts its shape decides', () => {
    expect(
      Object.fromEntries(Object.entries(CARDS).map(([name, f]) => [name, verdicts(f)])),
    ).toEqual({
      'one-calendar': {},
      cafe: {},
      'family-anna': {
        'calendar.anna': 'offered',
        'calendar.anna_work': 'offered',
        'calendar.ben': 'clean',
        'calendar.maya': 'clean',
        'merge:person.anna': 'offered',
      },
      'family-ben': {
        'calendar.anna': 'offered',
        'calendar.anna_work': 'offered',
        'calendar.ben': 'clean',
        'calendar.maya': 'clean',
        'merge:person.anna': 'offered',
      },
      // A leftover `group:` is never read: Ben's two calendars are offered on their own picture.
      'leftover-group-keys': {
        'calendar.ben': 'offered',
        'calendar.ben_football': 'offered',
        'merge:person.ben': 'offered',
      },
      'linked-lists': { 'calendar.anna': 'clean', 'calendar.ben': 'offered' },
      'conditioned-list': { 'calendar.anna': 'offered' },
      'lane-name-and-template': { 'calendar.anna': 'offered', 'calendar.ben': 'clean' },
      'full-size-entities': { 'calendar.anna': 'offered' },
      'repeated-lists': { 'calendar.ben': 'clean' },
      'scalar-list': {},
      'label-types': {},
      'card-template-accent': { 'calendar.ben': 'not_offered', 'calendar.leo': 'not_offered' },
      'registry-accent': { 'calendar.ben': 'clean', 'calendar.leo': 'clean' },
      'card-literal-accent': { 'calendar.leo': 'clean' },
      // One picture on two calendars: one person or two is the author's to choose.
      'label-arrays': {
        'calendar.ben': 'offered',
        'calendar.ben_work': 'offered',
        'merge:person.ben': 'offered',
      },
      'palette-list': { 'calendar.leo': 'offered' },
      'list-mark': { 'calendar.leo': 'offered' },
      'entries-differ': { 'calendar.leo': 'offered' },
      'chip-switches': { 'calendar.leo': 'clean', 'calendar.maya': 'clean' },
      'dangling-owner': { 'calendar.anna': 'clean' },
    });
  });
});

describe('a clean conversion', () => {
  for (const [name, fixture] of Object.entries(CARDS)) {
    const review = Conversion.reviewOf(fixture.config, home(fixture));
    const clean = review.candidates.filter((each) => each.verdict === 'clean');
    if (clean.length === 0) continue;
    it(`changes only the new faces: ${name}`, async () => {
      const { before, after, keys, raw } = await convert(fixture, clean);
      expect(settled(after, keys)).toEqual(settled(before, new Map()));
      // Every converted chip this viewer's filter shows gained its face.
      const faces = (after as Summary).chips.filter((chip) => keys.has(chip.id as string));
      expect(faces.length).toBeGreaterThan(0);
      expect(faces.every((chip) => chip.face === true)).toBe(true);
      // Nothing clean is left to offer.
      const again = Conversion.reviewOf(raw, home(fixture));
      expect(Conversion.preselected(again)).toEqual([]);
    });
  }
});

describe('an offered conversion', () => {
  // A change only another viewer, or Full Size, sees: the summary of this one cannot show it.
  const unseen = new Set(['viewer', 'full_size', 'same_picture']);
  for (const [name, fixture] of Object.entries(CARDS)) {
    const review = Conversion.reviewOf(fixture.config, home(fixture));
    for (const candidate of review.candidates) {
      if (candidate.verdict !== 'offered') continue;
      if (candidate.changes.every((change) => unseen.has(change.kind))) continue;
      it(`changes more than a face: ${name}, ${candidate.key}`, async () => {
        const { before, after, keys } = await convert(fixture, [candidate]);
        expect(settled(after, keys)).not.toEqual(settled(before, new Map()));
      });
    }
  }

  it('moves a chip for the viewer the calendar’s conditions hide', async () => {
    // Ben is the viewer: Anna's calendar is hidden for him, her list is not.
    const fixture = FIXTURES['conditioned-list'];
    const [candidate] = Conversion.reviewOf(fixture.config, home(fixture)).candidates;
    expect(candidate.changes).toEqual([{ kind: 'viewer', list: 'todo.anna' }]);
    const { before, after, keys } = await convert(fixture, [candidate]);
    expect(settled(after, keys)).not.toEqual(settled(before, new Map()));
  });
});

describe('Apply', () => {
  it('writes the people and belongs_to, and nothing else', () => {
    const fixture = FIXTURES['linked-lists'];
    const review = Conversion.reviewOf(fixture.config, home(fixture));
    const chosen = review.candidates.filter((each) => each.verdict !== 'not_offered');
    const { raw, ids } = Conversion.applyCandidates(fixture.config, chosen);
    expect(ids).toEqual(['anna', 'ben']);
    expect(raw.identities).toEqual([
      {
        id: 'anna',
        kind: 'person',
        name: 'Anna',
        person: 'person.anna',
        color: '#e91e63',
      },
      { id: 'ben', kind: 'person', name: 'Ben', person: 'person.ben', color: 'home-assistant' },
    ]);
    const strip = (value: unknown): unknown =>
      JSON.parse(
        JSON.stringify(value, (key, each) =>
          key === 'belongs_to' || key === 'identities' ? undefined : each,
        ),
      );
    expect(strip(raw)).toEqual(strip(fixture.config));
    expect(raw).not.toHaveProperty('config_version');
    expect((raw.entities as Array<Record<string, unknown>>).map((each) => each.belongs_to)).toEqual(
      ['anna', 'ben', undefined],
    );
    expect(
      (raw.todo_lists as Array<Record<string, unknown>>).map((each) => each.belongs_to),
    ).toEqual(['anna', 'ben', undefined, undefined]);
  });

  it('writes the card’s accent where the calendar has none, and the built-in one under none', () => {
    const literal = FIXTURES['card-literal-accent'];
    const [leo] = Conversion.reviewOf(literal.config, home(literal)).candidates;
    expect(leo.identity).toEqual({
      kind: 'person',
      name: 'Leo',
      person: 'person.leo',
      color: '#009ac7',
      label_icon_color: '#ffffff',
      label_image_size: '28px',
    });
    const none = FIXTURES['registry-accent'];
    const leoAgain = Conversion.reviewOf(none.config, home(none)).candidates[1];
    expect(leoAgain.identity.color).toBe('var(--primary-color, #03a9f4)');
  });

  it('never mints an id a calendar or a list already names', () => {
    const fixture = MORE['dangling-owner'];
    const review = Conversion.reviewOf(fixture.config, home(fixture));
    const { ids } = Conversion.applyCandidates(fixture.config, review.candidates);
    expect(ids).toEqual(['anna_2']);
  });

  it('says what one person does to a lane shared with a calendar outside them', () => {
    const fixture: Fixture = {
      config: {
        lanes: true,
        entities: [
          {
            entity: 'calendar.anna',
            label: 'person.anna',
            accent_color: '#e91e63',
            lane: 'Family',
          },
          { entity: 'calendar.anna_work', label: 'person.anna', accent_color: '#e91e63' },
          { entity: 'calendar.family', lane: 'Family' },
        ],
      },
      names: { 'calendar.anna': 'Anna', 'calendar.anna_work': 'Work', 'calendar.family': 'Home' },
      pictures: ['person.anna'],
    };
    const merge = Conversion.reviewOf(fixture.config, home(fixture)).candidates.find(
      (each) => each.key === 'merge:person.anna',
    )!;
    expect(merge.changes).toEqual([
      { kind: 'merge', calendars: ['calendar.anna', 'calendar.anna_work'] },
      { kind: 'lane_name', from: 'Family', to: 'Anna' },
      { kind: 'lane_shared', lane: 'Family' },
    ]);
  });

  it('catches a planted wrong color', async () => {
    const fixture = FIXTURES['registry-accent'];
    const review = Conversion.reviewOf(fixture.config, home(fixture));
    const leo = review.candidates.find((each) => each.key === 'calendar.leo')!;
    const planted = { ...leo, identity: { ...leo.identity, color: '#123456' } };
    const { before, after, keys } = await convert(fixture, [planted]);
    expect(settled(after, keys)).not.toEqual(settled(before, new Map()));
  });

  it('catches a planted lost chip switch', async () => {
    const fixture = MORE['chip-switches'];
    const review = Conversion.reviewOf(fixture.config, home(fixture));
    const leo = review.candidates.find((each) => each.key === 'calendar.leo')!;
    const rest = { ...leo.identity };
    delete rest.hidden_by_default;
    const { before, after, keys } = await convert(fixture, [{ ...leo, identity: rest }]);
    expect(settled(after, keys)).not.toEqual(settled(before, new Map()));
  });
});
