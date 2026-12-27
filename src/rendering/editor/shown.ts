/**
 * The words of the shown set (backlog item 307): what a field says about where its value comes
 * from, what Reset leaves, and where those words go for each kind of control. `plan.ts` decides in
 * data; this words it, with the templates in `strings.ts`.
 *
 * No DOM and no Lit here, so the tests can call it directly.
 */

import type { HaFormSchema } from './ha-form';
import { modeNameKey } from './layout-lines';
import type { ResetOutcome, StateWords } from './plan';
import { interpolate } from './strings';
import type { Named } from './workspace';
import type { Place } from '../../config/v8/layouts';
import type { Layout } from '../../config/v8/types';

/** Resolves one of the editor's own strings by its literal key. */
export type Translate = (key: string) => string;

/** Names a layout: "Grid". */
export type LayoutName = (view: Named) => string;

/** Names a layout's mode, "Day List", and the layout itself, "Month", for one mode's page. */
export interface PlaceNames {
  readonly mode: (place: Place) => string;
  readonly layout: (place: Place) => string;
}

/** Words a value as the field's control shows it. */
export type WordValue = (value: unknown) => string;

/**
 * Where a control's state words go, by its selector, as Home Assistant exposes them
 * (`spike/ha-probe.md` §3): a text field's, and a number field's drawn as a box, helper is its
 * accessible description and renders under it, so the words lead the helper; every other
 * control is named by its label, so they follow the label.
 *
 * @param node - The control
 * @returns `helper` or `label`
 */
export function wordsPlace(node: HaFormSchema): 'helper' | 'label' {
  if (!('selector' in node)) return 'label';
  const selector = node.selector;
  if ('text' in selector) return 'helper';
  if ('number' in selector) {
    // Home Assistant draws a box where asked to, or where the range is open at either end.
    const number = selector.number ?? {};
    return number.mode === 'box' || number.min === undefined || number.max === undefined
      ? 'helper'
      : 'label';
  }
  return 'label';
}

/**
 * Whether a control's label names nothing a screen reader reaches: Home Assistant draws a number
 * slider's label as plain text beside an unnamed slider and box, so the words that follow the label
 * go in the name of the field's group as well.
 *
 * @param node - The control
 * @returns Whether the group carries the words
 */
export function wordsInGroup(node: HaFormSchema): boolean {
  return 'selector' in node && 'number' in node.selector && wordsPlace(node) === 'label';
}

/**
 * One fact a setting shows under its name (backlog item 307), by the question it answers, each
 * drawn in its own form and none of them pressable: `set`, that a value is stored where Settings
 * For points; `scope`, what the value reaches (the whole card, or this calendar's other entries);
 * `source`, where a value not stored here comes from; `layout`, what one layout uses instead.
 */
export interface Fact {
  readonly kind: 'set' | 'scope' | 'source' | 'layout';
  readonly text: string;
  /** A layout fact's layout, which picks its icon. */
  readonly view?: Named;
  /** A scope fact about a calendar's entries rather than the whole card. */
  readonly entries?: boolean;
}

/** Whose value a mode takes: its layout's, or that of the mode it draws the same rows as. */
const behind = (
  { place, like }: { readonly place: Place; readonly like?: Place },
  names: PlaceNames | undefined,
): string => (like ? names?.mode(like) : names?.layout(place)) ?? '';

/** The layout whose icon leads the modes that read a setting. */
const READ_IN: Readonly<Record<Layout, Named>> = {
  agenda: 'list',
  time_grid: 'grid',
  month: 'month',
  year: 'year',
};

/**
 * A setting's facts, in the order they are drawn: stored here, what it reaches, where its value
 * comes from, then a line for each layout that uses something else. Nothing for a setting at its
 * default; the view says "Default" to a screen reader alone.
 *
 * @param state - What `plan.ts` › `stateOf` found
 * @param t - The editor's strings
 * @param layout - Names a layout
 * @param word - Words a value
 * @param siblings - For a calendar option its entries share, the other entries' positions
 * @param list - Joins layout names as the language lists them: "List and Month"
 * @param names - Names a mode and its layout
 * @returns The facts
 */
export function stateFacts(
  state: StateWords | undefined,
  t: Translate,
  layout: LayoutName,
  word: WordValue,
  siblings: ReadonlyArray<number> = [],
  list: (names: ReadonlyArray<string>) => string = (names) => names.join(', '),
  names?: PlaceNames,
): Fact[] {
  const facts: Fact[] = [];
  const words = state?.words;
  switch (words?.kind) {
    case 'set':
    case 'set-all-layouts':
    case 'set-layout':
      facts.push({ kind: 'set', text: t('state.set') });
      break;
    case 'whole-card':
      if (words.stored) facts.push({ kind: 'set', text: t('state.set') });
      facts.push({ kind: 'scope', text: t('state.whole_card') });
      break;
    case 'set-entry':
      facts.push({ kind: 'set', text: t('state.set') });
      if (words.shared && siblings.length > 0) {
        const text = siblings.length === 1 ? t('state.shared_entry') : t('state.shared_entries');
        facts.push({
          kind: 'scope',
          entries: true,
          text: interpolate(text, { entries: siblings.join(', ') }),
        });
      }
      break;
    case 'from-all-layouts':
      facts.push({ kind: 'source', text: t('state.from_all_layouts') });
      break;
    case 'follows-card':
      facts.push({ kind: 'source', text: t('state.from_card') });
      break;
    case 'set-full-size':
      facts.push({ kind: 'set', text: t('state.set_full_size') });
      break;
    case 'full-size-default':
      facts.push({ kind: 'source', text: t('state.full_size_default') });
      break;
    case 'from-agenda':
      facts.push({ kind: 'source', text: t('state.from_agenda') });
      break;
    case 'set-mode': {
      const text = interpolate(t('state.set_mode'), { mode: names?.mode(words.place) ?? '' });
      const layout = names?.layout(words.place) ?? '';
      facts.push({
        kind: 'set',
        text: words.same ? interpolate(t('state.same_as'), { state: text, layout }) : text,
      });
      break;
    }
    case 'from-layout': {
      const layout = behind(words, names);
      facts.push({ kind: 'source', text: interpolate(t('state.from_layout'), { layout }) });
      break;
    }
    case 'layout-default':
    case undefined:
      break;
  }
  if (state?.notIn !== undefined && state.notIn.length > 0) {
    facts.push({
      kind: 'scope',
      text: interpolate(t('state.not_in'), { layouts: state.notIn.map(layout).join(', ') }),
    });
  }
  // A calendar's option only some of the card's layouts apply, after the first one's icon: the
  // words search tags it with.
  if (state?.onlyIn !== undefined && state.onlyIn.length > 0) {
    facts.push({
      kind: 'layout',
      view: state.onlyIn[0],
      text: interpolate(t('search.only_in'), { layouts: list(state.onlyIn.map(layout)) }),
    });
  }
  if (state?.oneDay) facts.push({ kind: 'layout', view: 'grid', text: t('state.one_day') });
  if (state?.fixed) facts.push({ kind: 'scope', text: t('state.lanes_fixed') });
  // On the page of all of a layout's modes, those that read a setting, where not every one does.
  if (state?.readBy !== undefined) {
    const modes = state.readBy.map((place) => names?.mode(place) ?? '');
    const opens = state.opensAs;
    facts.push({
      kind: 'layout',
      view: READ_IN[state.readBy[0].layout],
      // One the layout opens without says so: it changes nothing there until someone picks its mode.
      text: opens
        ? interpolate(t('state.read_elsewhere'), {
            modes: list(modes),
            layout: names?.layout(opens) ?? '',
            mode: names?.mode(opens) ?? '',
          })
        : modes.join(' · '),
    });
  }
  if (state?.opensIn !== undefined) {
    const { layout: at, word } = state.opensIn;
    facts.push({
      kind: 'layout',
      view: at === 'time_grid' ? 'grid' : at,
      text: interpolate(t('state.opens_in'), { mode: t(modeNameKey(at, word)) }),
    });
  }
  if (state?.dayList) facts.push({ kind: 'layout', view: 'month', text: t('state.day_list') });
  if (state?.dayPanel) facts.push({ kind: 'layout', view: 'month', text: t('state.day_panel') });
  if (state?.wideMonth) facts.push({ kind: 'layout', view: 'month', text: t('state.wide_month') });
  for (const own of state?.layoutsOwn ?? []) {
    const text = own.stored ? t('state.layout_own') : t('state.layout_default');
    facts.push({
      kind: 'layout',
      view: own.view,
      text: interpolate(text, {
        layout: own.place ? (names?.mode(own.place) ?? '') : layout(own.view),
        value: word(own.value),
      }),
    });
  }
  return facts;
}

/**
 * The one word a search result says about a setting's state, as its facts do: "Set", "Whole Card",
 * "From Layout Defaults", "From Agenda", "From the Card", "Set for Full Size", "Full-Size Default", or nothing at the
 * default.
 *
 * @param state - What `plan.ts` › `stateOf` found
 * @param t - The editor's strings
 * @param names - Names a mode and its layout
 * @returns The word, or `undefined`
 */
export function stateText(
  state: StateWords | undefined,
  t: Translate,
  names?: PlaceNames,
): string | undefined {
  const words = state?.words;
  switch (words?.kind) {
    case undefined:
    case 'layout-default':
      return undefined;
    case 'set':
    case 'set-all-layouts':
    case 'set-layout':
    case 'set-entry':
      return t('state.set');
    case 'whole-card':
      return words.stored ? t('state.set') : t('state.whole_card');
    case 'from-all-layouts':
      return t('state.from_all_layouts');
    case 'from-agenda':
      return t('state.from_agenda');
    case 'set-mode':
      return interpolate(t('state.set_mode'), { mode: names?.mode(words.place) ?? '' });
    case 'from-layout':
      return interpolate(t('state.from_layout'), { layout: behind(words, names) });
    case 'follows-card':
      return t('state.from_card');
    case 'set-full-size':
      return t('state.set_full_size');
    case 'full-size-default':
      return t('state.full_size_default');
  }
}

/**
 * The words of the button under a field: Reset keeps the control and names the value
 * it goes back to, "Reset (In the Day Header)", or "Reset (Empty)" where nothing comes back;
 * Remove takes the control back to its heading's Add row, "Remove Setting". Its accessible name
 * also names the setting: "Reset Show The Forecast to In the Day Header". On one mode's page it
 * says whose value that is: "Reset to 14, as in Month".
 *
 * @param action - Reset keeps the control; Remove takes it away
 * @param outcome - What `plan.ts` › `resetOutcome` found
 * @param label - The setting's label
 * @param t - The editor's strings
 * @param word - Words a value
 * @param names - Names a mode's layout
 * @returns The button's label and its accessible name
 */
export function resetText(
  action: 'reset' | 'remove',
  outcome: ResetOutcome | undefined,
  label: string,
  t: Translate,
  word: WordValue,
  names?: PlaceNames,
): { readonly label: string; readonly name: string } {
  const value = outcome?.value;
  // An empty list is worded where it means something, as Year's calendars, every one of them.
  const empty = value === undefined || value === null || value === '';
  // A calendar that goes back to following the card, whose layouts hold different values.
  const worded =
    outcome?.kind === 'card' && outcome.differs === true
      ? t('value.follow_card')
      : outcome === undefined || empty
        ? ''
        : word(value).trim();
  if (action === 'remove') {
    return {
      label: t('reset.remove_setting'),
      name:
        worded === ''
          ? interpolate(t('reset.remove_named'), { label })
          : interpolate(t('reset.remove_named_to'), { label, value: worded }),
    };
  }
  if (outcome === undefined) {
    return { label: t('reset.reset'), name: interpolate(t('reset.named'), { label }) };
  }
  if (worded !== '' && (outcome.kind === 'layout' || outcome.kind === 'card-line')) {
    const layout = outcome.kind === 'layout' ? behind(outcome, names) : t('layouts.defaults');
    return {
      label: interpolate(t('reset.to_as_in'), { value: worded, layout }),
      name: interpolate(t('reset.named_to_as_in'), { label, value: worded, layout }),
    };
  }
  return worded === ''
    ? { label: t('reset.empty'), name: interpolate(t('reset.named_empty'), { label }) }
    : {
        label: interpolate(t('reset.to'), { value: worded }),
        name: interpolate(t('reset.named_to'), { label, value: worded }),
      };
}
