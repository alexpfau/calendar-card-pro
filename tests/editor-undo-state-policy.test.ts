/**
 * What Undo restores, reconciled against the editor's own fields (backlog item 307, R29).
 *
 * The fields are enumerated at runtime, so one added later cannot hide: `Object.keys` on a mounted
 * editor for plain fields, and Lit's `elementProperties` for reactive state, which lives behind
 * prototype accessors that `Object.keys` cannot see. Every field must be classified; a snapshotted
 * one must be one `history.ts` › `Snapshot` holds and `_restore` puts back.
 */
import { afterEach, describe, expect, it } from 'vitest';

import { changeField, goPage, mountEditor } from './helpers/editor-host';
import * as Config from '../src/config/config';
import type { Snapshot } from '../src/rendering/editor/history';

afterEach(() => document.body.replaceChildren());

/** Snapshotted: each `Snapshot` member, and the field it is taken from and restored to. */
const SNAPSHOT_FIELDS: Readonly<Record<keyof Snapshot, string>> = {
  raw: '_rawConfig',
  authoredRootKeys: '_authoredRootKeys',
  previousGridHour: '_previousGridHour',
  pending: '_pending',
  entryKeys: '_entryKeys',
  buttonKeys: '_buttonKeys',
  todoListKeys: '_todoListKeys',
  ruleKeys: '_ruleKeys',
  ruleLabelModes: '_ruleLabelModes',
  returnSome: '_returnSome',
  returnConditions: '_returnConditions',
};

/** Every other field, by why Undo leaves it. */
const POLICY: Readonly<Record<string, ReadonlyArray<string>>> = {
  // Restored through the step's `Where`.
  where: ['_nav'],
  // Session UI state, outside Undo.
  session: [
    // The toolbar buttons' rows open, Add Button's among them.
    '_openButtons',
    // A calendar entry's rule rows open.
    '_openRules',
    // How often each rule row was removed, so a form drawn before cannot write once Undo returns it.
    '_ruleRemovals',
    '_quickSetup',
    '_filter',
    '_banner',
    // Whether a fresh card's first focus was placed.
    '_greeted',
    '_status',
    '_entryNotice',
    '_openStrip',
    // What full size's days box holds and the YAML does not, which Undo drops, and the pause before a
    // line says so.
    '_daysDraft',
    '_daysPause',
    // A mode kept among a narrow card's choices while the next is picked: which show, not what is written.
    '_narrowKept',
    // The Add dialog, while open, and what it holds: nothing is written until Add.
    '_adding',
    // The line Add Here left on a profile's page.
    '_attachNote',
    // The calendar Add Here asks about, while it does: nothing is written until it is acknowledged.
    '_addAsks',
    // Move & Copy while open, and whether it stays on the page Move Here opened it from: nothing is
    // written until Apply, one undo step.
    '_moveCopy',
    '_moveCopyStays',
    // The profiles the last Move emptied, offered Remove and Keep; each is read against the YAML as
    // it is drawn, so an Undo that fills one again takes its line away.
    '_moveEmptied',
    // The names a Move took from the profiles it emptied, kept for this card until a configuration
    // from outside; a name is read only where the YAML gives the profile none.
    '_lostNames',
    // All Calendars & Lists' search, type chips and selection.
    '_sources',
    // The create dialog, while open: nothing on the card changes until its entity joins Add.
    '_creating',
    // The calendars whose `show_avatar: false` the upgrade wrote, which Quick Setup leaves behind.
    // An Undo only ever takes calendars out of it, never back in: the line then stays, as before.
    '_upgradeAvatars',
    // The YAML as it opened, which an Undo back to it sends exactly.
    '_opened',
    // Reads which profile a calendar's or a list's page sits under, for Back; holds nothing.
    '_routeOwner',
    // An Avatar choice held until its value is given, as a word list's mode is.
    '_avatarKinds',
    // What `todo_lists` held while this session saw the card without a list, which the last list's
    // removal puts back: the session's memory, which a configuration Undo restores refreshes.
    '_listsBefore',
    // The keyboard grab, and the click a Space or a drag also makes, which nothing writes.
    '_grab',
    '_swallowClick',
    // All Calendars & Lists' pointer drag, which writes only as it drops.
    '_sourceDrag',
    '_announcer',
    '_spoken',
    // A color draft is never written; Undo and Reset drop it, so the control reads what came back.
    '_colorDrafts',
    '_openColor',
    // A word list's presentation, and the terms its form last sent, as a color draft is kept.
    '_wordModes',
    '_wordDrafts',
    // A partially typed clock is never written, and Undo drops it before restoring the YAML.
    '_emptyGridHour',
    '_registryHeld',
    // Home Assistant's error for a title template, which follows the title whatever put it there.
    '_titleCheck',
    '_titleError',
    // The line a starting layout leaves about the switcher, until the next change.
    '_layoutsNotice',
    // The field a search result showed, and the results it left.
    '_jump',
    '_resultsLeft',
    // Pick From Preview: whether the preview is found, and a pick while it is on.
    '_canPick',
    '_pickingAt',
    '_pickLooks',
    '_pickRetry',
    '_picker',
    '_togglePick',
    // The preview drawn in the layout being edited, which writes nothing.
    '_scopePreview',
    // Which start the preview of Start & Layout Switcher draws, and the configuration it draws it from.
    '_startPreview',
    '_startConfig',
    // The bar of modes, held at the top of what scrolls.
    '_pinnedBar',
    // How the results are drawn: Edit Here, and the calendars' rows a folded result opened.
    '_editHere',
    '_openResults',
    // Whether a mode's page draws only what the mode sets for itself.
    '_onlyApart',
    // What a page shows besides what is stored: the settings opened this session,
    // the helpers shown behind their ⓘ, and the preference,
    // which this browser remembers instead.
    '_added',
    '_helpOpen',
    '_prefs',
    // The ⋯ menu holding the preferences, and the page Search Settings left for the overview.
    '_prefsOpen',
    '_searchFrom',
    // The line Stored Settings is editing in place.
    '_auditEdit',
    // Split This Calendar: Undo cancels an open run first, closes the panel a split left, and
    // leaves the New tags for the session, on keys a restored list no longer holds.
    '_split',
    '_splitDone',
    '_newEntries',
    // The calendars that hide what an event's details show, until the line naming them is drawn.
    '_pendingDetails',
    // Calendar Filter's form last named this session, for its chip pressed on again, the card's
    // and the full-size card's: what pressing on writes, not what is stored.
    '_legendForms',
  ],
  // Keys never go back, so a restored entry's key is never handed to another.
  counters: [
    '_nextEntryKey',
    '_nextButtonKey',
    '_nextRuleKey',
    '_nextTodoListKey',
    '_reads',
    // A profile's reordering key, by its id, which a restored profile keeps.
    '_profileKeys',
    '_nextProfileKey',
    // Each Create request's number, so a late answer finds the dialog that asked for it.
    '_createRequests',
    // Each Add or Move & Copy palette has its own draft key, never reused by Undo.
    '_profilePaletteRun',
  ],
  // Caches, compared by value or rebuilt as they are read.
  caches: [
    '_emittedConditions',
    '_intlLanguage',
    // The language drawn in and the one whose file is awaited, which follow the configuration.
    '_drawnLanguage',
    '_awaitedLanguage',
    // Home Assistant's localizer as its elements were last handed it, which follows that language.
    '_localizerRelay',
    '_kept',
    '_keptOwnerKeys',
    '_drawn',
    '_drawnConditions',
    '_warmKey',
    '_warmData',
    '_warmRun',
    '_warmWake',
    '_warmed',
    // Each field's Reset or Remove, recomputed once the configuration moves.
    '_actions',
    // Stored Settings' groups, made again once what they read moves.
    '_audit',
    // The lines of Month's modes, read again once the configuration moves.
    '_modeLines',
    // Each calendar's forms across its layouts, made again once the configuration moves.
    '_entriesAcross',
    // Every profile's color by configuration object, read again for each new one.
    '_profileColorsRead',
  ],
  // Derived from what is snapshotted, or from the render in progress.
  derived: [
    '_config',
    '_lastDispatched',
    // The version a card needs that is newer than the editor's, read with the configuration.
    '_future',
    '_drawing',
    '_bareUpdatePending',
    '_registryWanted',
    // Template leases follow the colors the current render draws, not the undo history.
    '_colorTemplates',
    '_drawnColorTemplates',
    '_resultStatus',
    // The editor's own width, which draws its narrow layout, and the observer reading it.
    '_narrow',
    '_widthObserver',
    // Stops hearing of the window become a phone's, by which the table of widths is drawn.
    '_stopPhone',
    // What the preview's card shows, read off the card itself, and what follows it.
    '_previewReading',
    '_previewObservers',
  ],
  // The history itself, and whether a change is being recorded.
  history: ['_history', '_committing', '_splitting'],
  // Bound handlers and memoized builders: no state Undo could miss.
  handlers: [
    '_undo',
    '_redo',
    '_ctxFor',
    '_heldModes',
    '_formDataFor',
    '_mintEntryKey',
    '_mintButtonKey',
    '_mintTodoListKey',
    '_localizeValue',
    '_back',
    '_returnBack',
    '_onKeydown',
    '_previewConfig',
    '_asWide',
    '_asNarrow',
    '_narrowFields',
    '_ctxMemos',
    '_seenMemos',
    '_formDataMemos',
    '_auditEntryFields',
    '_describe',
    '_addButton',
    '_openQuickSetup',
    '_cancelQuickSetup',
    '_applyQuickSetup',
    '_filterChanged',
    '_clearSearch',
    '_compositionStart',
    '_compositionEnd',
    '_cardColors',
    '_entryColors',
    '_defaultData',
    '_haColorName',
    '_calendarColor',
    '_registryChanged',
    '_cancelAdd',
    '_escapeDialogColor',
    '_closeMoveCopy',
    '_itemWords',
    '_closeCreate',
  ],
};

interface Internals {
  _snapshot(): Snapshot;
  _restore(snapshot: Snapshot): void;
}

/** A field as a snapshot holds it: a set as its members, in order. */
const asHeld = (value: unknown): unknown =>
  value instanceof Set || value instanceof Map ? [...value] : value;

describe('the undo state policy', () => {
  it('classifies every field of the editor', async () => {
    const editor = await mountEditor({
      config_version: Config.CURRENT_CONFIG_VERSION,
      entities: ['calendar.anna'],
      toolbar: { show: true, buttons: [{ icon: 'mdi:home', tap_action: { action: 'none' } }] },
    });
    // A page draws fields, which fills the caches only fields read; the overview draws none.
    await goPage(editor, 'which_events');
    const own = Object.keys(editor).filter((key) => /^_[a-zA-Z]/.test(key));
    const reactive = [
      ...(
        editor.constructor as unknown as { elementProperties: Map<PropertyKey, unknown> }
      ).elementProperties.keys(),
    ].filter((key): key is string => typeof key === 'string' && key.startsWith('_'));
    const fields = new Set([...own, ...reactive]);
    const classified = [...Object.values(SNAPSHOT_FIELDS), ...Object.values(POLICY).flat()];
    console.info(
      `undo state policy: ${fields.size} fields (${own.length} own, ${reactive.length} reactive); ` +
        `${classified.length} classified`,
    );
    expect(fields.size).toBeGreaterThan(40);
    expect(
      [...fields].filter((field) => !classified.includes(field)),
      'unclassified',
    ).toEqual([]);
    expect(
      classified.filter((field) => !fields.has(field)),
      'classified but gone',
    ).toEqual([]);
    expect(new Set(classified).size, 'classified twice').toBe(classified.length);
  });

  it('snapshots and restores exactly the snapshotted fields', async () => {
    const editor = await mountEditor({
      config_version: Config.CURRENT_CONFIG_VERSION,
      entities: ['calendar.anna'],
      view: 'grid',
      event_font_size: '14px',
      toolbar: { show: true, buttons: [{ icon: 'mdi:home', tap_action: { action: 'none' } }] },
    });
    const state = editor as unknown as Internals & Record<string, unknown>;
    const snapshot = state._snapshot();
    expect(Object.keys(snapshot).sort()).toEqual(Object.keys(SNAPSHOT_FIELDS).sort());
    for (const [member, field] of Object.entries(SNAPSHOT_FIELDS)) {
      expect(asHeld(state[field]), member).toEqual(snapshot[member as keyof Snapshot]);
    }

    // Move every snapshotted field, then restore: each must come back.
    await changeField(editor, 'card:title', 'Moved');
    state._rawConfig = { moved: true };
    state._authoredRootKeys = new Set(['moved']);
    state._pending = { moved: 'moved' };
    state._entryKeys = [99];
    state._buttonKeys = [98];
    state._ruleKeys = new Map([[97, [96]]]);
    state._ruleLabelModes = new Map([['moved', 'icon']]);
    state._returnSome = true;
    state._returnConditions = ['moved'];
    state._restore(snapshot);
    for (const [member, field] of Object.entries(SNAPSHOT_FIELDS)) {
      expect(asHeld(state[field]), member).toEqual(snapshot[member as keyof Snapshot]);
    }
  });
});
