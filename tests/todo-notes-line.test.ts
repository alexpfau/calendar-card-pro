/**
 * Assignees and priority kept in a to-do's notes (backlog item 817): the line's grammar, read and
 * written around whatever else the notes hold; a card reading it only where its switches are on;
 * and the writes that change it, built from the latest snapshot right before they go, through the
 * real store and coordinator against a fake Home Assistant.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fakeTodoHass, pushed } from './helpers/todo-fakes';
import { NO_ROSTER, notesLimit, rosterOf } from '../src/todos/assignees';
import { resolveTodos } from '../src/todos/config';
import type { TodoRoster } from '../src/todos/kit';
import { buildModel, notesOf } from '../src/todos/model';
import {
  assigneesOf,
  composeNotes,
  parseNotes,
  priorityOf,
  sameNotes,
  storedBody,
  withAssignees,
  withPriority,
} from '../src/todos/notes-line';
import { createTodoStore } from '../src/todos/store';
import {
  assignWrite,
  composeChange,
  editWrite,
  editedNotes,
  losesLine,
  notesToSend,
  notesWith,
  priorityWrite,
  showsChange,
} from '../src/todos/writes';

const LINE = 'CCP-META/1: assignee=person.anna,person.ben; priority=high';

describe('reading the line', () => {
  it('takes the line off the notes, and reads its assignees and priority', () => {
    const read = parseNotes(`Kitchen sink\nAsk about Tuesday\n${LINE}`);
    expect(read.body).toBe('Kitchen sink\nAsk about Tuesday');
    expect(assigneesOf(read.line)).toEqual(['person.anna', 'person.ben']);
    expect(priorityOf(read.line)).toBe(3);
    expect(read.newer).toBe(false);
  });

  it('reads notes holding the line alone as no notes', () => {
    const read = parseNotes(LINE);
    expect(read.body).toBeNull();
    expect(assigneesOf(read.line)).toEqual(['person.anna', 'person.ben']);
  });

  it('leaves notes without a line exactly as they are, and reads no one', () => {
    for (const notes of [null, '', 'Kitchen sink', 'CCP-META is a tag we use', ' \n trailing \n']) {
      const read = parseNotes(notes);
      expect(read.body).toBe(notes || null);
      expect(read.line).toBeNull();
      expect(assigneesOf(read.line)).toEqual([]);
      expect(priorityOf(read.line)).toBeUndefined();
    }
  });

  it('finds the line where another app added notes below it, the rest kept in order', () => {
    const read = parseNotes(`Kitchen sink\n${LINE}\nAdded on the phone\n`);
    expect(read.body).toBe('Kitchen sink\nAdded on the phone\n');
    expect(assigneesOf(read.line)).toEqual(['person.anna', 'person.ben']);
  });

  it('reads the last line of the shape, and shows no other', () => {
    const earlier = 'CCP-META/1: assignee=person.clara';
    const read = parseNotes(`${earlier}\nPaint first\n${LINE}`);
    expect(read.body).toBe('Paint first');
    expect(assigneesOf(read.line)).toEqual(['person.anna', 'person.ben']);
    expect(parseNotes(`${earlier}\n${LINE}`).body).toBeNull();
    // Nor a later one that gives way for a priority this card does not know.
    const urgent = parseNotes(`Paint\n${LINE}\nCCP-META/1: assignee=person.clara; priority=urgent`);
    expect(urgent.body).toBe('Paint');
    expect(assigneesOf(urgent.line)).toEqual(['person.anna', 'person.ben']);
    // A newer version's line is shown beside it, as it is alone.
    const newer = 'CCP-META/2: owner=person.clara';
    expect(parseNotes(`${newer}\n${earlier}\n${LINE}`).body).toBe(newer);
  });

  it('keeps a malformed line, or a newer version’s, as notes', () => {
    for (const line of [
      'CCP-META/1 assignee=person.anna',
      'CCP-META/1: assignee person.anna',
      'CCP-META/1: assignee=person anna',
      'CCP-META/1: Assignee=person.anna',
      'CCP-META/1: assignee=person.anna; assignee=person.ben',
      'CCP-META/1: assignee=person.anna;',
      'CCP-META/1: assignee=person.anna,,person.ben',
      'ccp-meta/1: assignee=person.anna',
      'Note: CCP-META/1: assignee=person.anna',
    ]) {
      const notes = `Kitchen sink\n${line}`;
      expect(parseNotes(notes), line).toEqual({ body: notes, line: null, newer: false });
    }
    const newer = parseNotes('Kitchen sink\nCCP-META/2: owner=person.anna');
    expect(newer).toEqual({
      body: 'Kitchen sink\nCCP-META/2: owner=person.anna',
      line: null,
      newer: true,
    });
  });

  it('allows spaces around the line and its separators, a CR, and an empty line', () => {
    const read = parseNotes(
      'Kitchen sink\r\n  CCP-META/1:  priority = low ;assignee=ben , anna \r\n',
    );
    expect(read.body).toBe('Kitchen sink\r\n');
    expect(priorityOf(read.line)).toBe(1);
    expect(assigneesOf(read.line)).toEqual(['ben', 'anna']);
    expect(parseNotes('Kitchen sink\nCCP-META/1:').line).toEqual({ pairs: [] });
  });

  it('reads each assignee once, and a priority it does not know as none', () => {
    const line = parseNotes('CCP-META/1: assignee=anna,person.ben,anna; priority=urgent').line;
    expect(assigneesOf(line)).toEqual(['anna', 'person.ben']);
    expect(priorityOf(line)).toBeUndefined();
    expect(priorityOf(parseNotes('CCP-META/1: priority=medium').line)).toBe(2);
  });

  it('reads names and notes in any script, and a token outside ASCII as written', () => {
    const notes = `Zoë’s 🎂 – ענבים ו־גבינה\nnaïve café\n${'CCP-META/1: assignee=person.zoë,maría; priority=low'}`;
    const read = parseNotes(notes);
    expect(read.body).toBe('Zoë’s 🎂 – ענבים ו־גבינה\nnaïve café');
    expect(assigneesOf(read.line)).toEqual(['person.zoë', 'maría']);
    expect(composeNotes(read.body, read.line)).toBe(notes);
  });
});

describe('writing the line', () => {
  it('round-trips: the notes and the line come back as they were written', () => {
    for (const body of [
      null,
      'Kitchen sink',
      'Kitchen sink\nAsk about Tuesday',
      '  indented\n\nlast',
    ]) {
      const line = withPriority(withAssignees(null, ['person.anna', 'cafe_staff']), 2);
      const written = composeNotes(body, line)!;
      expect(written.endsWith('CCP-META/1: assignee=person.anna,cafe_staff; priority=medium')).toBe(
        true,
      );
      const read = parseNotes(written);
      expect(read.body).toBe(body);
      expect(read.line).toEqual(line);
    }
  });

  it('writes the notes back byte for byte, and a line nothing on changed as it was written', () => {
    const notes = 'Body\r\n\r\n  CCP-META/1:  custom = one , two;priority=high';
    const read = parseNotes(notes);
    expect(read.body).toBe('Body\r\n');
    expect(composeNotes(read.body, read.line)).toBe(notes);
    expect(composeNotes(read.body, withPriority(read.line, 1))).toBe(
      'Body\r\n\r\nCCP-META/1: custom=one , two; priority=low',
    );
  });

  it('writes the line at the end, in the notes’ own line breaks', () => {
    const read = parseNotes(`Kitchen sink\r\n${LINE}\r\nAdded on the phone`);
    expect(composeNotes(read.body, read.line)).toBe(
      `Kitchen sink\r\nAdded on the phone\r\n${LINE}`,
    );
  });

  it('keeps keys it does not know, in their order, and changes only what it sets', () => {
    const line = parseNotes('CCP-META/1: due_by=anna; assignee=person.ben; color=red').line;
    expect(composeNotes('Paint', withPriority(withAssignees(line, ['person.anna']), 1))).toBe(
      'Paint\nCCP-META/1: due_by=anna; assignee=person.anna; color=red; priority=low',
    );
    expect(composeNotes('Paint', withAssignees(line, []))).toBe(
      'Paint\nCCP-META/1: due_by=anna; color=red',
    );
  });

  it('drops a line with nothing to say, the notes left exactly as they were', () => {
    const read = parseNotes(`Kitchen sink\n${'CCP-META/1: assignee=person.anna'}`);
    expect(composeNotes(read.body, withAssignees(read.line, []))).toBe('Kitchen sink');
    expect(composeNotes(null, withPriority(null, undefined))).toBeNull();
    expect(composeNotes('Kitchen sink', null)).toBe('Kitchen sink');
  });

  it('keeps an earlier line of the shape from counting with an empty line, rather than promote it', () => {
    const earlier = 'CCP-META/1: assignee=person.clara';
    const read = parseNotes(`${earlier}\n${'CCP-META/1: assignee=person.anna'}`);
    const written = composeNotes(storedBody(read), withAssignees(read.line, []));
    expect(written).toBe(`${earlier}\nCCP-META/1:`);
    expect(assigneesOf(parseNotes(written).line)).toEqual([]);
    // As it does for such a line typed into notes that had none.
    expect(composeNotes(earlier, null)).toBe(`${earlier}\nCCP-META/1:`);
    expect(notesWith(earlier, null)).toBe(`${earlier}\nCCP-META/1:`);
  });

  it('keeps a line it does not show where it stands, and in the notes however they are edited', () => {
    const older = '  CCP-META/1: assignee=person.clara ;x=1';
    const stored = `Saved receipt\n${older}\nFrom March\n${LINE}\n`;
    const shown = 'Saved receipt\nFrom March\n';
    expect(parseNotes(stored).body).toBe(shown);
    // An edit of anything else leaves it where it was.
    expect(notesToSend(stored, { priority: 1 })).toBe(
      `Saved receipt\n${older}\nFrom March\n\nCCP-META/1: assignee=person.anna,person.ben; priority=low`,
    );
    expect(notesToSend(stored, { body: shown, priority: 3 })).toBe(
      notesToSend(stored, { priority: 3 }),
    );
    for (const [to, written] of [
      ['Lost it', `Lost it\n${older}\n${LINE}`],
      [null, `${older}\n${LINE}`],
    ] as const) {
      const change = { body: { from: shown, to } };
      expect(composeChange(stored, change)).toEqual({ description: written });
      expect(showsChange(written, change)).toBe(true);
      expect(parseNotes(written).body).toBe(to);
      expect(assigneesOf(parseNotes(written).line)).toEqual(['person.anna', 'person.ben']);
    }
    // One the integration dropped is not what was sent.
    expect(sameNotes(`Lost it\n${LINE}`, `Lost it\n${older}\n${LINE}`)).toBe(false);
    expect(
      composeChange(stored.replace(/\n/g, '\r\n'), {
        body: { from: 'Saved receipt\r\nFrom March', to: 'Lost' },
      }),
    ).toEqual({ description: `Lost\r\n${older}\r\n${LINE}` });
  });

  it('takes a to-do’s line along with notes drafted for it', () => {
    expect(notesWith('Bathroom', `Kitchen sink\n${LINE}`)).toBe(`Bathroom\n${LINE}`);
    expect(notesWith(null, `Kitchen sink\n${LINE}`)).toBe(LINE);
    expect(notesWith('Bathroom', null, { assignees: ['person.ben'], priority: 2 })).toBe(
      'Bathroom\nCCP-META/1: assignee=person.ben; priority=medium',
    );
  });
});

describe('a change of the notes', () => {
  const stored = `Kitchen sink\n${LINE}`;

  it('lays each part it changes over the latest notes, keeping the rest', () => {
    // The notes moved on another device after the control opened: the assignment keeps them.
    expect(
      composeChange(`Kitchen sink, and the tap\n${LINE}`, {
        assignees: { from: ['person.anna', 'person.ben'], to: ['person.ben'] },
      }),
    ).toEqual({
      description: 'Kitchen sink, and the tap\nCCP-META/1: assignee=person.ben; priority=high',
    });
    // The line moved on another device: new notes keep it.
    expect(
      composeChange(`Kitchen sink\nCCP-META/1: assignee=person.clara`, {
        body: { from: 'Kitchen sink', to: 'Bathroom' },
      }),
    ).toEqual({ description: 'Bathroom\nCCP-META/1: assignee=person.clara' });
  });

  it('stops where a part it changes moved underneath it', () => {
    expect(
      composeChange(stored, { assignees: { from: ['person.anna'], to: ['person.clara'] } }),
    ).toBe('changed');
    expect(composeChange(stored, { priority: { from: 1, to: 2 } })).toBe('changed');
    expect(composeChange(stored, { body: { from: 'Bathroom', to: 'Garage' } })).toBe('changed');
    // Already where it was going, by any device: nothing moved against it.
    expect(composeChange(stored, { priority: { from: 1, to: 3 } })).toEqual({
      description: stored,
    });
    // Spaces at the ends of the notes are not a change, as some apps trim them.
    expect(composeChange(`Kitchen sink  \n${LINE}`, { priority: { from: 3, to: 1 } })).toEqual({
      description: 'Kitchen sink  \nCCP-META/1: assignee=person.anna,person.ben; priority=low',
    });
  });

  it('writes no assignees or priority over a newer version’s line, and notes beside it', () => {
    const newer = `Kitchen sink\nCCP-META/2: owner=person.anna`;
    expect(composeChange(newer, { priority: { from: undefined, to: 1 } })).toBe('newer');
    expect(
      composeChange(newer, {
        body: { from: newer, to: `Bathroom\nCCP-META/2: owner=person.anna` },
      }),
    ).toEqual({ description: 'Bathroom\nCCP-META/2: owner=person.anna' });
  });

  it('is not sent where the notes would outgrow what the list keeps, counted in characters', () => {
    const long = '🍅'.repeat(8150);
    const change = { assignees: { from: [], to: ['person.anna'] } };
    expect(long.length).toBe(16300);
    expect(composeChange(long, change, 8192)).toEqual({
      description: `${long}\nCCP-META/1: assignee=person.anna`,
    });
    expect(composeChange('🍅'.repeat(8170), change, 8192)).toBe('too_long');
    expect(composeChange('🍅'.repeat(8170), change)).not.toBe('too_long');
  });

  it('goes as new notes from those opened, on every card, so the line is kept', () => {
    expect(editedNotes({ description: 'Bathroom', summary: 'Tap' }, 'Kitchen sink')).toEqual({
      summary: 'Tap',
      notes: { body: { from: 'Kitchen sink', to: 'Bathroom' } },
    });
    expect(editedNotes({ summary: 'Tap' }, 'Kitchen sink')).toEqual({ summary: 'Tap' });
  });

  it('requires pick order when checking whether a snapshot shows an assignee change', () => {
    const change = {
      assignees: { from: ['person.anna', 'person.ben'], to: ['person.ben', 'person.anna'] },
    };
    expect(showsChange('CCP-META/1: assignee=person.anna,person.ben', change)).toBe(false);
    expect(showsChange('CCP-META/1: assignee=person.ben,person.anna', change)).toBe(true);
  });

  it('keeps CRLF line endings on a single-line body across parse, edit, and compose', () => {
    const crlf = 'Kitchen sink\r\nCCP-META/1: priority=high';
    const parsed = parseNotes(crlf);
    expect(composeNotes(parsed.body, parsed.line)).toBe(crlf);
    expect(composeNotes(parsed.body, withPriority(parsed.line, 1))).toBe(
      'Kitchen sink\r\nCCP-META/1: priority=low',
    );
    expect(
      composeChange(crlf, {
        assignees: { from: [], to: ['person.anna'] },
      }),
    ).toEqual({
      description: 'Kitchen sink\r\nCCP-META/1: priority=high; assignee=person.anna',
    });
  });
});

describe('the one write contract for the notes line (DESIGN A3)', () => {
  const STORED = 'Kitchen sink\nCCP-META/1:  assignee=ben,zoe ;priority=high; color=blue';

  it('sends the notes as stored, the line as written, where nothing of them changes', () => {
    expect(notesToSend(STORED)).toBe(STORED);
    expect(notesToSend(STORED, {}, true)).toBe(STORED);
  });

  it('changes only the key an edit names, keeping every other key and unknown token', () => {
    expect(notesToSend(STORED, { priority: 1 })).toBe(
      'Kitchen sink\nCCP-META/1: assignee=ben,zoe; priority=low; color=blue',
    );
    expect(notesToSend(STORED, { assignees: ['anna', 'zoe'] })).toBe(
      'Kitchen sink\nCCP-META/1: assignee=anna,zoe; priority=high; color=blue',
    );
    // A line nothing on changed goes back as it was written.
    expect(notesToSend(STORED, { body: 'Bathroom' })).toBe(
      'Bathroom\nCCP-META/1:  assignee=ben,zoe ;priority=high; color=blue',
    );
    expect(notesToSend(STORED, { priority: null, assignees: [] })).toBe(
      'Kitchen sink\nCCP-META/1: color=blue',
    );
  });

  it('writes an unchanged line back byte for byte, its spaces and an empty line included', () => {
    expect(notesToSend('Tap\nCCP-META/1: priority=low  ', { body: 'Sink' })).toBe(
      'Sink\nCCP-META/1: priority=low  ',
    );
    expect(notesToSend('Tap\nCCP-META/1:', { body: 'Sink' })).toBe('Sink\nCCP-META/1:');
    // A bare carriage return closing the notes is part of the line as written.
    const closed = 'Tap\r\nCCP-META/1: priority=low\r';
    expect(notesToSend(closed, {})).toBe(closed);
    expect(notesToSend(closed, { body: 'Sink' })).toBe('Sink\r\nCCP-META/1: priority=low\r');
    // An edit that leaves it with nothing to say drops it.
    expect(notesToSend('Tap\nCCP-META/1: priority=low', { priority: null })).toBe('Tap');
  });

  it('sends no notes to a list that keeps none, and says when that loses the line', () => {
    expect(notesToSend(STORED, {}, false)).toBeNull();
    expect(losesLine(STORED, false)).toBe(true);
    expect(losesLine(STORED, true)).toBe(false);
    expect(losesLine('Kitchen sink', false)).toBe(false);
    expect(losesLine('Kitchen sink\nCCP-META/1: color=blue', false)).toBe(false);
  });
});

describe('how long a list’s notes may be', () => {
  it('is known for the integrations that cap them, by the list’s platform', () => {
    const hass = {
      entities: {
        'todo.google': { platform: 'google_tasks' },
        'todo.local': { platform: 'local_todo' },
      },
    } as never;
    expect(notesLimit(hass, 'todo.google')).toBe(8192);
    expect(notesLimit(hass, 'todo.local')).toBeUndefined();
    expect(notesLimit(undefined, 'todo.google')).toBeUndefined();
  });
});

const HOUSEHOLD = 'todo.household';
const ANNAS = 'todo.anna';
const Logger = { warn: vi.fn(), error: vi.fn(), debug: vi.fn() };
const settle = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  vi.setSystemTime(new Date('2026-11-20T10:00:00Z'));
});

afterEach(() => vi.useRealTimers());

/** A roster with Anna and Ben, in which Household is shared and Anna's list is hers. */
const ROSTER: TodoRoster = {
  people: [
    { token: 'person.anna', profile: 'anna', name: 'Anna' },
    { token: 'person.ben', profile: 'ben', name: 'Ben' },
  ],
  // Every list that keeps notes, on a card with two or more profiles (`TodoRoster.takesAssignees`).
  takesAssignees: () => true,
};

/** A page holding both lists, delivered; Household keeping notes unless `mask` says otherwise. */
async function setup(items: unknown[], mask = 127) {
  const fake = fakeTodoHass({
    lists: {
      [HOUSEHOLD]: { state: '2', attributes: { supported_features: mask } },
      [ANNAS]: { state: '1', attributes: { supported_features: 127 } },
    },
  });
  const card = createTodoStore(Logger).consume(() => {});
  card.update(fake.hass, [HOUSEHOLD, ANNAS]);
  await settle();
  fake.push(HOUSEHOLD, items);
  fake.push(ANNAS, [pushed('a1', 'Charge the drill', { description: `Batteries\n${LINE}` })]);
  return { fake, card, ops: card.ops! };
}

/** The model a card builds with the `todos:` block and roster given. */
function modelOf(
  at: Awaited<ReturnType<typeof setup>>,
  todos: Record<string, unknown>,
  roster?: TodoRoster,
) {
  return buildModel({
    lists: [{ entity: HOUSEHOLD }, { entity: ANNAS }].map((list) => ({
      ...list,
      show_in_calendar: true,
    })),
    todos: resolveTodos(todos),
    consumer: at.card,
    hass: at.fake.hass,
    now: Date.now(),
    calendarColors: [],
    roster,
  });
}

describe('a card reading the line', () => {
  const items = [pushed('h1', 'Take out recycling', { description: `Blue bin\n${LINE}` })];

  it('reads and hides the line with both switches off, assigning and prioritizing nothing', async () => {
    const at = await setup(items);
    for (const model of [
      modelOf(at, {}),
      modelOf(at, {}, NO_ROSTER),
      modelOf(at, { assignees: false, priority: false }, ROSTER),
    ]) {
      expect(model.notesLine).toMatchObject({ assigning: false, priority: false });
      const row = model.lists[0].rows[0];
      expect(row.meta).toEqual({
        notes: 'Blue bin',
        assignees: ['person.anna', 'person.ben'],
        priority: 3,
        newer: false,
      });
      expect(notesOf(row)).toBe('Blue bin');
      expect(model.lists.map((list) => [list.assigns, list.prioritizes])).toEqual([
        [false, false],
        [false, false],
      ]);
    }
  });

  it('assigns on its own once it has someone and a list that keeps notes, every list alike', async () => {
    const at = await setup(items);
    const model = modelOf(at, {}, ROSTER);
    // Priority, unset, comes on with assigning; `false` keeps it off.
    expect(model.notesLine).toEqual({
      assigning: true,
      priority: true,
      roster: ROSTER,
      offersAssignees: true,
    });
    const [household, annas] = model.lists;
    expect([household.assigns, household.prioritizes]).toEqual([true, true]);
    const off = modelOf(at, { priority: false }, ROSTER);
    expect(off.notesLine).toMatchObject({ assigning: true, priority: false });
    expect(off.lists[0].prioritizes).toBe(false);
    // A profile's own list hands its to-dos out too (DESIGN §3).
    expect(annas.assigns).toBe(true);
    expect(notesOf(annas.rows[0])).toBe('Batteries');
    expect(household.rows[0].meta?.assignees).toEqual(['person.anna', 'person.ben']);
  });

  it('offers Assigned To only with two or more profiles, and assigns nothing without notes', async () => {
    const people = await setup(items);
    // One profile: nobody else to give a to-do to, so no list takes assignees.
    const one = modelOf(
      people,
      {},
      {
        people: ROSTER.people.slice(0, 1),
        takesAssignees: () => false,
      },
    );
    expect(one.notesLine).toMatchObject({ assigning: false, offersAssignees: false });
    expect(modelOf(people, {}, { ...ROSTER, people: [] }).notesLine).toMatchObject({
      assigning: false,
      offersAssignees: false,
    });
    const noNotes = await setup(items, 127 - 64);
    const without = modelOf(noNotes, {}, ROSTER);
    expect(without.lists[0].assigns).toBe(false);
    expect(without.lists[1].assigns).toBe(true);
    expect(modelOf(people, { assignees: false }, ROSTER).notesLine).toMatchObject({
      assigning: false,
      offersAssignees: false,
    });
  });

  it('reads priority alone where `priority` is on, on every list that keeps notes', async () => {
    const at = await setup(items);
    const model = modelOf(at, { priority: true });
    expect(model.notesLine).toEqual({
      assigning: false,
      priority: true,
      roster: NO_ROSTER,
      offersAssignees: false,
    });
    expect(model.lists.map((list) => [list.assigns, list.prioritizes])).toEqual([
      [false, true],
      [false, true],
    ]);
    expect(model.lists[0].rows[0].meta?.priority).toBe(3);
  });

  it('asks its host whom it can assign, no one where the host does not say', () => {
    expect(rosterOf({})).toBe(NO_ROSTER);
    expect(rosterOf({ roster: () => ROSTER })).toBe(ROSTER);
  });
});

describe('a write of the line', () => {
  const items = [pushed('h1', 'Take out recycling', { description: `Blue bin\n${LINE}` })];
  const serviceData = (at: Awaited<ReturnType<typeof setup>>) =>
    at.fake.calls.map((call) => call.message.service_data);

  it('assigns from the notes as they are when it goes, and is confirmed by a snapshot showing it', async () => {
    const at = await setup(items);
    const op = at.ops.start(
      assignWrite(HOUSEHOLD, 'h1', ['person.anna', 'person.ben'], ['person.ben'], 127),
    );
    expect(op.outcome).toBe('sending');
    await settle();
    expect(serviceData(at)).toEqual([
      {
        item: 'h1',
        description: 'Blue bin\nCCP-META/1: assignee=person.ben; priority=high',
      },
    ]);
    at.fake.calls[0].resolve();
    await settle();
    expect(op.outcome).toBe('acknowledged');
    // An app that trims the notes still shows the assignment done.
    at.fake.push(HOUSEHOLD, [
      pushed('h1', 'Take out recycling', {
        description: 'Blue bin\nCCP-META/1: assignee=person.ben; priority=high',
      }),
    ]);
    await settle();
    expect(op.outcome).toBe('confirmed');
  });

  it('builds the notes again right before it goes, keeping what another device changed while it waited', async () => {
    const at = await setup(items);
    let release!: () => void;
    const op = at.ops.start({
      ...priorityWrite(HOUSEHOLD, 'h1', 3, 1, 127),
      wait: () => new Promise<void>((resolve) => (release = resolve)),
    });
    at.fake.push(HOUSEHOLD, [
      pushed('h1', 'Take out recycling', {
        description: `Blue bin, and the glass\n${LINE}\nAdded on the phone`,
      }),
    ]);
    await settle();
    release();
    await settle();
    expect(op.outcome).toBe('sending');
    expect(serviceData(at)).toEqual([
      {
        item: 'h1',
        description:
          'Blue bin, and the glass\nAdded on the phone\nCCP-META/1: assignee=person.anna,person.ben; priority=low',
      },
    ]);
  });

  it('stops with nothing sent where the part it changes moved while it waited', async () => {
    const at = await setup(items);
    let release!: () => void;
    const op = at.ops.start({
      ...assignWrite(HOUSEHOLD, 'h1', ['person.anna', 'person.ben'], [], 127),
      wait: () => new Promise<void>((resolve) => (release = resolve)),
    });
    at.fake.push(HOUSEHOLD, [
      pushed('h1', 'Take out recycling', {
        description: 'Blue bin\nCCP-META/1: assignee=person.clara',
      }),
    ]);
    await settle();
    release();
    await settle();
    expect([op.outcome, op.reason]).toEqual(['blocked', 'changed']);
    expect(at.fake.calls).toEqual([]);
  });

  it('is refused, as every edit is, where the list keeps no notes, offline, or the item is gone', async () => {
    const noNotes = await setup(items, 127 - 64);
    const refused = noNotes.ops.start(assignWrite(HOUSEHOLD, 'h1', [], ['person.ben'], 63));
    expect([refused.outcome, refused.reason]).toEqual(['blocked', 'unsupported']);
    const at = await setup(items);
    expect(at.ops.start(priorityWrite(HOUSEHOLD, 'gone', undefined, 2, 127)).reason).toBe(
      'missing',
    );
    at.fake.emit('disconnected');
    const offline = at.ops.start(priorityWrite(HOUSEHOLD, 'h1', 3, 2, 127));
    expect([offline.outcome, offline.reason]).toEqual(['blocked', 'offline']);
    expect(at.fake.calls).toEqual([]);
  });

  it('fails before it is sent where the notes would outgrow the list, the to-do left as it was', async () => {
    const at = await setup([pushed('h1', 'Take out recycling', { description: 'x'.repeat(8180) })]);
    const op = at.ops.start(
      assignWrite(HOUSEHOLD, 'h1', [], ['person.anna'], 127, undefined, 8192),
    );
    expect([op.outcome, op.reason]).toEqual(['blocked', 'too_long']);
    expect(at.fake.calls).toEqual([]);
  });

  it('ends unconfirmed where the integration drops the line, and the latest snapshot stands', async () => {
    const at = await setup(items);
    const op = at.ops.start(priorityWrite(HOUSEHOLD, 'h1', 3, 2, 127));
    await settle();
    at.fake.calls[0].resolve();
    at.fake.push(HOUSEHOLD, [pushed('h1', 'Take out recycling', { description: 'Blue bin' })]);
    await settle();
    expect(op.outcome).toBe('acknowledged');
    await vi.advanceTimersByTimeAsync(15_000);
    expect(op.outcome).toBe('unconfirmed');
  });

  it('is not confirmed by a snapshot that dropped a part of the line it kept', async () => {
    const at = await setup(items);
    const op = at.ops.start(assignWrite(HOUSEHOLD, 'h1', ['person.anna', 'person.ben'], [], 127));
    await settle();
    expect(serviceData(at)).toEqual([
      { item: 'h1', description: 'Blue bin\nCCP-META/1: priority=high' },
    ]);
    at.fake.calls[0].resolve();
    // The assignees are gone, as asked; so is the priority, which was not.
    at.fake.push(HOUSEHOLD, [pushed('h1', 'Take out recycling', { description: 'Blue bin' })]);
    await settle();
    expect(op.outcome).toBe('acknowledged');
    at.fake.push(HOUSEHOLD, [
      pushed('h1', 'Take out recycling', {
        description: 'Blue bin\nCCP-META/1: priority=high',
      }),
    ]);
    await settle();
    expect(op.outcome).toBe('confirmed');
  });

  it('edits new notes in, the line kept, and sends notes as written where the card reads no line', async () => {
    const at = await setup(items);
    at.ops.start(
      editWrite(HOUSEHOLD, 'h1', editedNotes({ description: 'Green bin' }, 'Blue bin'), 127),
    );
    at.ops.start(editWrite(ANNAS, 'a1', { description: 'Green bin' }, 127));
    await settle();
    expect(serviceData(at)).toEqual([
      { item: 'h1', description: `Green bin\n${LINE}` },
      { item: 'a1', description: 'Green bin' },
    ]);
  });
});
