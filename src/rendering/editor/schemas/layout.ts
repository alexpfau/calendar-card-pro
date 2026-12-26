/**
 * Layout schema rows.
 */

import { blockScope, bool, color, multiSelect, select, text } from './common';
import { freshCalendarWidth } from '../../../config/beside-lists';
import * as Config from '../../../config/config';
import * as Types from '../../../config/types';
import { OLD_BLOCKS, type Place, modesOf, viewOf } from '../../../config/v8/layouts';
import { modeRow } from '../../../config/v8/modes';
import type { Layout, Mode } from '../../../config/v8/types';
import * as ViewConfig from '../../../config/view';
import { intlLocales } from '../../../translations/intl-locales';
import * as Helpers from '../../../utils/helpers';
import { sectionRows } from '../../../utils/sections';
import { WIDE_LINE, isWideAt } from '../../../utils/wide-line';
import { askedMonths, fitColumns } from '../../../year/columns-fit';
import {
  TODOS_PICTOGRAM,
  VIEW_PICTOGRAM_VIEWBOX,
  pictogramMarkup,
  rectMarkup,
} from '../../view-pictograms';
import type { HaFormSchema, SelectOption, SelectorSchema } from '../ha-form';
import {
  LANES_SWITCH,
  asDrawn,
  everyMode,
  modeNameKey,
  narrowPlace,
  offeredIn,
  oneMode,
  opensIn,
  wordOf,
} from '../layout-lines';
import { humanize, lookup } from '../localize';
import type { FitSummaryRow, PanelExtra, SchemaCtx, WidthTableRow } from '../panels';
import { interpolate } from '../strings';
import { SUMMARY_SEPARATOR } from '../summary';
import * as Synthetic from '../synthetic';
import { todoSetupOf, todosMixed } from '../todos';
import { yearFormBlock } from '../value';
import { SWITCHER_LAYOUTS, type SwitcherLayout, viewForWorkspace } from '../workspace';

/**
 * Starting Layout's picture for a view: the card's shared pictogram in a fixed gray, which
 * reads on both light and dark editor themes. The toolbar's layout switcher draws the same shapes
 * in the text color instead.
 *
 * @param view - The view to draw
 * @returns Standalone SVG markup
 */
function viewArtwork(view: Types.SwitcherEntry): string {
  return artwork(
    pictogramMarkup(view),
    view === 'todos' ? TODOS_PICTOGRAM.viewBox : VIEW_PICTOGRAM_VIEWBOX,
  );
}

const artwork = (shapes: string, viewBox: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}"><g fill="#8b8b8b">${shapes}</g></svg>`;

function svgDataUri(svg: string): string {
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/** The layouts Agenda draws as modes of its own. */
const VIEWS_OF_AGENDA: ReadonlyArray<Types.SwitcherEntry> = ViewConfig.VIEWS.filter(
  (view) => OLD_BLOCKS[view].place.layout === 'agenda',
);

/**
 * A layout's name where it stands on its own, as a page's title: List and Day Cards are Agenda's,
 * and say so.
 *
 * @param language - Effective language code
 * @param view - The layout, or To-dos
 * @returns The name
 */
export function layoutName(language: string, view: Types.SwitcherEntry): string {
  const name = lookup(language, `view.option.${view}.label`) ?? humanize(view);
  return VIEWS_OF_AGENDA.includes(view)
    ? `${lookup(language, 'view.option.agenda.label') ?? 'Agenda'}${SUMMARY_SEPARATOR}${name}`
    : name;
}

/**
 * What a card can open in, each with its picture and a line about it: Agenda once for all of its
 * modes, and To-dos last where the card offers it.
 *
 * @param language - Effective language code
 * @param todos - Whether the card has to-do lists and a calendar, so it can start on To-dos
 * @returns One option per layout
 */
export function startOptions(language: string, todos: boolean): SelectOption[] {
  const entries: ReadonlyArray<SwitcherLayout | 'todos'> = todos
    ? [...SWITCHER_LAYOUTS, 'todos']
    : SWITCHER_LAYOUTS;
  return entries.map((view) => ({
    value: view,
    label: lookup(language, `view.option.${view}.label`) ?? humanize(view),
    description: lookup(language, `view.option.${view}.description`),
    image: svgDataUri(viewArtwork(view === 'agenda' ? 'list' : view)),
  }));
}

/**
 * The modes a layout can open in, each with its picture and a line about it, both the card's own mode
 * menu's.
 *
 * @param language - Effective language code
 * @param layout - The layout
 * @param modes - The modes
 * @param own - Where the field says a mode as the YAML does, not by the word its layout's page has: the
 *   key its names are filed under
 * @returns One option per mode
 */
export function modeOptions(
  language: string,
  layout: Layout,
  modes: ReadonlyArray<Mode>,
  own?: string,
): SelectOption[] {
  return modes.map((mode) => ({
    value: own === undefined ? wordOf(mode) : mode,
    label:
      lookup(
        language,
        own === undefined ? modeNameKey(layout, wordOf(mode)) : `${own}.option.${mode}.label`,
      ) ?? humanize(mode),
    // The menu's line for Full Month is its name again in most languages, so Month's own stands there.
    description: lookup(
      language,
      mode === 'full_month' ? 'view.option.month.description' : `modes.line.${mode}`,
    ),
    image: svgDataUri(artwork(rectMarkup(modeRow(mode).pictogram), VIEW_PICTOGRAM_VIEWBOX)),
  }));
}

/**
 * What a layout, a narrow card or full size opens in, which the editor draws as a list of radios
 * (`views/overview.ts` › `startList`).
 *
 * @param name - Its key
 * @param choices - What it can be
 * @returns The field
 */
export const startSelect = (name: string, choices: SelectOption[]): SelectorSchema => ({
  name,
  selector: { select: { mode: 'list', options: choices } },
});

/** When Too Narrow's choices, in the order they read: the default first. */
export const NARROW_FIT_CHOICES = ['fewer', 'list', 'cramp'] as const;

/**
 * How a side-by-side layout fits a narrow card: When Too Narrow, one choice over the two options
 * below it (`Synthetic.SYNTHETIC_FIELDS.narrow_fit`), and Minimum Day Width, how narrow a day may
 * get. Down To, the fewest days, is built while the choice sheds days or scrolls them sideways.
 * The choice is a top-level field, since the
 * editor routes a synthetic field from there into the block of the layout being edited; the rest
 * are stored in that block.
 *
 * @param blockKey - Config key holding this view's override block
 * @param fit - When Too Narrow as the configuration reads (`ViewConfig.narrowFit`)
 * @param daysToShow - The layout's day count, which Down To stays below
 * @param language - Effective language code
 * @param ownRows - Whether its days may take two rows, which only Day Cards' do
 * @returns The fields
 */
function densityFields(
  blockKey: string,
  fit: string,
  daysToShow: number,
  language: string,
  ownRows: boolean,
): HaFormSchema[] {
  const block: HaFormSchema[] = [
    // Whether days one row has no room for take a second, before what goes once two have none.
    ...(ownRows ? [select(language, 'arrange', ['strip', 'two_rows'], `${blockKey}.arrange`)] : []),
    {
      name: 'min_day_width',
      // No ceiling: `normalizeColumnValue` accepts any positive number, and the
      // arithmetic in `computeColumnThresholdPxFor` has no upper bound either — a
      // large floor simply means "give me columns only if each can be this wide",
      // which is a real config on a wide dashboard card. A `max` here made that
      // unauthorable in the editor while YAML accepted it, and it was the only
      // arbitrary ceiling among the editor's numeric selectors (`min_days_to_show`
      // derives its own from `days_to_show`). The floor is `1` for the same reason:
      // it is the smallest integer the runtime's `parsed > 0` test admits at this
      // step. Dropping `max` also settles the control type, since Home Assistant
      // renders a slider only when both bounds are present — `mode` states that
      // rather than leaving it to be inferred.
      selector: { number: { min: 1, step: 1, mode: 'box', unit_of_measurement: 'px' } },
    },
  ];
  // Under Show Fewer Days, Down To stops a day short of the day count: shedding to every day
  // sheds none, which is what Show a List writes, so reaching it would switch the choice under the
  // field being edited. Scrolling sideways keeps its choice at any floor, every day included. A
  // one-day layout has nothing to shed.
  const days = Math.floor(daysToShow);
  if ((fit === 'fewer' || fit === 'cramp') && days > 1) {
    block.push({
      name: 'min_days_to_show',
      selector: { number: { min: 1, max: fit === 'cramp' ? days : days - 1, step: 1 } },
    });
  }
  return [select(language, 'narrow_fit', [...NARROW_FIT_CHOICES]), blockScope(blockKey, block)];
}

/**
 * The time axis and what the grid draws on it — everything the `time_grid:` block owns that has
 * no top-level counterpart.
 *
 * 🚨 Wrapped in `blockScope`, never a bare `scope`: storage nesting and label nesting are
 * separate mechanisms, and a bare `scope` would keep the values in `time_grid:` while silently
 * dropping the `time_grid.` prefix their translations are filed under, in all nine languages at
 * once.
 *
 * @param blockKey - Config key holding this view's override block
 * @param language - Effective language code
 * @returns The fields, in the view's own block
 */
function timeAxisFields(blockKey: string, language: string): HaFormSchema[] {
  return [
    blockScope(blockKey, [
      { name: 'start_time', selector: { text: { type: 'time' } } },
      { name: 'end_time', selector: { text: { type: 'time' } } },
      select(language, 'slot_minutes', [15, 20, 30, 60], `${blockKey}.slot_minutes`),
      text('hour_height'),
      text('axis_width'),
      bool('show_axis_labels'),
      select(language, 'axis_label_minutes', [30, 60, 120, 180], `${blockKey}.axis_label_minutes`),
      color('weekend_background_color'),
      color('today_background_color'),
      bool('show_now_line'),
      {
        name: 'allday_band_max_rows',
        selector: { number: { min: 1, max: 10, step: 1, mode: 'box' } },
      },
      select(language, 'overlap_layout', ['cascade', 'columns'], `${blockKey}.overlap_layout`),
      {
        name: 'max_simultaneous_events',
        selector: { number: { min: 1, max: 10, step: 1, mode: 'box' } },
      },
    ]),
  ];
}

/**
 * What Grid says of its modes: the one it opens in, those viewers can pick, and whether they can turn
 * its lanes on and off, which the same menu holds.
 *
 * @param blockKey - Config key holding this view's override block
 * @param language - Effective language code
 * @param modes - The modes it can draw: Day alone on a card that counts one day
 * @returns The fields, in the view's own block
 */
function gridModeFields(
  blockKey: string,
  language: string,
  modes: ReadonlyArray<Mode>,
): HaFormSchema[] {
  return [
    blockScope(blockKey, [
      startSelect('start', modeOptions(language, 'time_grid', modes)),
      multiSelect(language, 'modes', modes, `${blockKey}.start`),
      bool(LANES_SWITCH),
    ]),
  ];
}

/**
 * What List's Columns offers: `one`, where no line says and viewers may turn columns on, and last the
 * `1` that keeps them from it.
 */
const LIST_COLUMNS = ['one', 'auto', '2', '3', '4', '1'] as const;

/** What Summary's Lines per Day offers, `all` for the `0` that shows a whole day. */
const DAY_LINES = ['1', '2', '3', 'all'] as const;

/**
 * What Agenda alone writes: the mode it opens in and those viewers can pick, how many lines a day of
 * its Summary takes, and `agenda.list`'s own: how many columns the days run in, and the card's height
 * while they stand in one, which a viewer may turn the columns of any card on and off for.
 *
 * @param blockKey - Config key holding this view's override block
 * @param language - Effective language code
 * @returns The fields, in the view's own block
 */
function listFields(blockKey: string, language: string): HaFormSchema[] {
  const modes = modesOf('agenda');
  return [
    blockScope(blockKey, [
      startSelect('start', modeOptions(language, 'agenda', modes)),
      multiSelect(language, 'modes', modes, `${blockKey}.start`),
      select(language, 'lines', [...DAY_LINES], `${blockKey}.lines`),
      select(language, 'columns', [...LIST_COLUMNS], `${blockKey}.columns`),
      text('narrow_card_height'),
    ]),
  ];
}

/**
 * Everything the `month:` block owns that has no top-level counterpart: the whole card's height and
 * its cap in the narrow form, the day width below which the narrow form draws, the mode it opens in,
 * how many weeks Weeks shows, whether the Day List runs through its days, the weekend's and today's
 * shading, and the font sizes of the wide month's days. The wide form's pair is the card's own
 * Card Height, which the panel builds for every layout.
 *
 * @param blockKey - Config key holding this view's override block
 * @param language - Effective language code
 * @returns The fields, in the view's own block
 */
function monthFields(blockKey: string, language: string): HaFormSchema[] {
  // No ceiling on the width, for the reason `densityFields` gives. Its floor is `1`, the smallest
  // integer the runtime's `parsed > 0` admits.
  return [
    blockScope(blockKey, [
      text('narrow_card_height'),
      text('narrow_card_max_height'),
      {
        name: 'min_day_width',
        selector: { number: { min: 1, step: 1, mode: 'box', unit_of_measurement: 'px' } },
      },
      startSelect('start', modeOptions(language, 'month', modesOf('month'))),
      multiSelect(language, 'modes', ViewConfig.MONTH_DEFAULTS.modes, `${blockKey}.start`),
      // Weeks Shown and the list's scrolling in every mode: a viewer can pick another than it opens in,
      // and a card too low for its month draws the Day List.
      {
        name: 'weeks',
        selector: { number: { min: 1, max: ViewConfig.MONTH_ROWS, step: 1, mode: 'box' } },
      },
      select(language, 'scroll', ['auto', 'on', 'off'], `${blockKey}.scroll`),
      select(language, 'narrow_scroll', ['auto', 'on', 'off'], `${blockKey}.narrow_scroll`),
      color('weekend_background_color'),
      color('today_background_color'),
      text('cell_event_font_size'),
      text('cell_time_font_size'),
    ]),
  ];
}

/**
 * Builds the Layout panel schema.
 *
 * @param view - View the card is configured to render
 * @param heightMode - Card Height's mode
 * @param eventsArea - Whether the layout reads the events area's own `height` and `max_height`
 * @param fit - When Too Narrow as the configuration reads, for Columns and Grid
 * @param daysToShow - Configured day count
 * @param language - Effective language code
 * @param lanes - Whether the layout draws lanes (`lanes`), which Minimum Lane Width sizes and,
 *   in List, When Lanes Don't Fit follows
 * @param ownColumns - Whether the page has List's columns, which only its own does
 * @param gridModes - The modes Grid can draw, joined, on its own page
 * @returns The panel's schema
 */
const layoutSchema = Helpers.memoizeLast(
  (
    view: Types.EffectiveView,
    heightMode: string,
    eventsArea: boolean,
    fit: string,
    daysToShow: number,
    language: string,
    lanes: boolean,
    ownColumns: boolean,
    gridModes: string,
  ): HaFormSchema[] => {
    // Grid keeps none of them: `event_spacing` and `event_gap` are inert there and withheld
    // by `VIEW_SCOPE`, and `day_spacing` is the column gutter rather than vertical space
    // between days, so Separators builds it beside the rules drawn inside it.
    const spacing: HaFormSchema[] =
      view === 'grid' ? [] : [text('day_spacing'), text('event_gap'), text('event_spacing')];

    // Month's `auto` is its own default height rather than its content's, so its choice says so.
    const cardBox: HaFormSchema[] = [
      text('additional_card_spacing'),
      select(
        language,
        'height_mode',
        ['auto', 'fixed', 'maximum'],
        view === 'month' ? 'month.height_mode' : undefined,
      ),
    ];

    if (heightMode === 'fixed') {
      cardBox.push(text('fixed_height'));
    } else if (heightMode === 'maximum') {
      // A wide Month keeps its weeks inside the cap rather than growing to it.
      cardBox.push(
        view === 'month'
          ? { ...text('maximum_height'), titleKey: 'month.maximum_height' }
          : text('maximum_height'),
      );
    }

    // A List card's pair while it is compact, which takes the card's own while unset. Built in
    // every layout and withheld outside List by `VIEW_SCOPE`, as the compact limits are.
    cardBox.push(text('compact_card_height'), text('compact_card_max_height'));

    // The events area's own pair, which Card Height has replaced. Its page draws it only where a
    // card still holds one, so it can be read and cleared, and never offers it (`pages.ts`, kept).
    if (eventsArea) cardBox.push(text('height'), text('max_height'));

    const blockKey = ViewConfig.OVERRIDE_BLOCK_BY_VIEW[view];

    const schema: HaFormSchema[] =
      view === 'grid' && blockKey !== undefined
        ? [
            ...gridModeFields(blockKey, language, gridModes.split(' ') as Mode[]),
            ...timeAxisFields(blockKey, language),
            ...cardBox,
          ]
        : [...spacing, ...cardBox];

    // Gated on the view owning these keys, not merely on it owning a block: emitting the
    // density fields for any view with a block offered a list card three controls its config
    // does not accept. `VIEWS_WITH_WIDTH_FALLBACK` is the same concept the width table below
    // is gated on.
    if (blockKey !== undefined && ViewConfig.VIEWS_WITH_WIDTH_FALLBACK.has(view)) {
      schema.push(
        ...densityFields(
          blockKey,
          fit,
          daysToShow,
          language,
          ViewConfig.isBlockOnly('arrange', view),
        ),
      );
    }

    if (ownColumns && blockKey !== undefined) {
      schema.push(...listFields(blockKey, language));
    }

    if (view === 'month' && blockKey !== undefined) {
      schema.push(...monthFields(blockKey, language));
    }

    // A fixed place in every day per lane, built in every layout and withheld where it has no
    // effect by `VIEW_SCOPE`. How narrow a lane may be, what List does once its lanes no longer
    // fit and whether Grid names them, only while there are lanes; no ceiling, for the reason
    // `densityFields` gives.
    schema.push(bool('lanes'));
    if (lanes) {
      schema.push(
        {
          name: 'min_lane_width',
          selector: { number: { min: 1, step: 1, mode: 'box', unit_of_measurement: 'px' } },
        },
        select(language, 'lanes_fallback', ['scroll', 'list']),
      );
      if (view === 'grid' && blockKey !== undefined) {
        schema.push(
          blockScope(blockKey, [
            select(language, 'lane_headers', ['auto', 'never'], `${blockKey}.lane_headers`),
          ]),
        );
      }
    }

    return schema;
  },
);

/**
 * Builds the Layout panel schema for a context.
 *
 * @param ctx - Schema context
 * @returns The panel's schema
 */
export function buildLayoutSchema(ctx: SchemaCtx): HaFormSchema[] {
  const view = ctx.view;
  const fit = ViewConfig.VIEWS_WITH_WIDTH_FALLBACK.has(view)
    ? ViewConfig.narrowFit(ctx.config, view)
    : '';
  return layoutSchema(
    view,
    Synthetic.heightMode(ctx.config),
    ViewConfig.appliesToView('height', view),
    fit,
    ViewConfig.layoutDays(ctx.config, view),
    ctx.language,
    drawsLanes(ctx),
    // The shared page is built as List's, and has no block to store them in.
    ViewConfig.isBlockOnly('columns', view) && ctx.workspace !== 'shared',
    view === 'grid'
      ? everyMode('time_grid', ctx.config as unknown as Record<string, unknown>).join(' ')
      : '',
  );
}

/**
 * Whether the layout a context edits draws lanes: its own value, else the card's, as the card
 * resolves it. The shared workspace reads the top level.
 *
 * @param ctx - Schema context
 * @returns True where `lanes` is on
 */
export function drawsLanes(ctx: SchemaCtx): boolean {
  const view = ctx.workspace === undefined ? ctx.view : viewForWorkspace(ctx.workspace);
  return view === undefined
    ? ctx.config.lanes === true
    : ViewConfig.resolveEffectiveConfig(ctx.config, view).lanes === true;
}

/**
 * Resolves and interpolates one string for a schema context.
 *
 * Falls back to {@link humanize} rather than to the raw key, matching `computeLabel` and
 * every other resolution in the editor. A missing key is then a slightly awkward label
 * instead of `width_table.at_least` rendered verbatim in the UI — and the two are not
 * equally likely to be noticed, because a raw key looks like a broken card while a
 * humanized one looks like a label somebody has not polished yet.
 *
 * @param ctx - Schema context, for the language
 * @param key - String key to resolve
 * @param values - Interpolation values
 * @returns The resolved string
 */
function translate(
  ctx: SchemaCtx,
  key: string,
  values: Record<string, string | number> = {},
): string {
  return interpolate(lookup(ctx.language, key) ?? humanize(key), values);
}

/**
 * The configuration as its place on a Sections dashboard has it: with a number of rows the card
 * fills a slot, so its days never take a second row.
 *
 * @param config - Merged configuration
 * @returns The configuration, marked where it does
 */
function asPlaced(config: Types.Config): Types.Config {
  return typeof sectionRows(config) === 'number'
    ? { ...config, _shown: { ...config._shown, hosted: true } }
    : config;
}

/** The card as a width table reads it: Grid's in Several Days, which is what its widths are for. */
const tableConfig = (ctx: SchemaCtx): Types.Config =>
  asPlaced(
    cardConfig(ctx, ctx.view === 'grid' ? { layout: 'time_grid', mode: 'days' } : undefined),
  );

/**
 * Formats the layout staircase as table rows.
 *
 * @param ctx - Schema context
 * @returns One row per column count, then one for the fallback
 */
export function widthTableRows(ctx: SchemaCtx): WidthTableRow[] {
  const t = (key: string, values: Record<string, string | number> = {}): string =>
    translate(ctx, key, values);

  const bands = ViewConfig.describeColumnLayoutBands(tableConfig(ctx), ctx.view);

  const rows: WidthTableRow[] = bands.bands.map((band) => ({
    width: t('width_table.at_least', { width: band.minWidthPx }),
    layout: band.rows
      ? t('width_table.two_rows', { count: band.columns })
      : band.columns === 1
        ? t('width_table.columns_one')
        : t('width_table.columns', { count: band.columns }),
  }));

  if (bands.lanesScrollBelowPx !== undefined) {
    rows.push({
      width: t('width_table.at_least', { width: bands.fallbackBelowPx }),
      layout: t('fit_summary.lanes_scroll', { layout: t('width_table.columns_one') }),
    });
  }

  rows.push({
    width: t('width_table.below', { width: bands.fallbackBelowPx }),
    layout:
      bands.fallback === 'cramp'
        ? t('width_table.cramped', { count: bands.heldDays })
        : t('width_table.as_list'),
  });

  return rows;
}

/**
 * The card widths the fit summary reads at, with the string naming each: a phone, a Sections
 * dashboard's column on a desktop, a portrait tablet and a wide screen.
 */
export const FIT_SUMMARY_WIDTHS: ReadonlyArray<readonly [number, string]> = [
  [390, 'fit_summary.width_phone'],
  [480, 'fit_summary.width_sections'],
  [768, 'fit_summary.width'],
  [1280, 'fit_summary.width'],
];

/**
 * The configuration as the card reads it, every layout's block in place, the lines of the mode it
 * opens in among them: the one each layout is resolved from, whatever layout the page edits. A page of
 * one mode reads its layout in that mode.
 *
 * @param ctx - Schema context
 * @param place - Another mode to read a layout in
 * @returns The merged configuration
 */
function cardConfig(ctx: SchemaCtx, place?: Place): Types.Config {
  if (ctx.rawConfig === undefined) return ctx.config;
  const raw = ctx.rawConfig as unknown as Record<string, unknown>;
  return Config.normalizeLengthOptions(
    Config.normalizeNumericOptions({ ...Config.DEFAULT_CONFIG, ...asDrawn(raw, place) }),
  );
}

/**
 * The layouts the card can show that change with its width by days or by form: those the switcher
 * offers, or the one it opens in. Year is none of them.
 *
 * @param config - Merged configuration
 * @returns The layouts, in `VIEWS` order where the switcher offers several
 */
export function cardLayouts(config: Types.Config): ReadonlyArray<Types.BlockView> {
  const offers = Config.switcherOffers(config);
  const offered = ViewConfig.VIEWS.filter((view) => offers.includes(view));
  if (offered.length > 0) return offered;
  return [ViewConfig.VIEWS.find((view) => view === config.view) ?? 'list'];
}

/** The same with Year, which the fit summary has a column for wherever the card can show it. */
function summaryLayouts(config: Types.Config): ReadonlyArray<Types.EffectiveView> {
  const offers = Config.switcherOffers(config);
  if (offers.length === 0 && (config.view as string) === 'year') return ['year'];
  const layouts = cardLayouts(config);
  return offers.includes('year') ? [...layouts, 'year'] : layouts;
}

/**
 * What a layout draws at one width, as a cell of the fit summary.
 *
 * @param ctx - Schema context, for the language
 * @param fit - What it draws (`ViewConfig.fitAtWidth`)
 * @returns The cell's text
 */
function fitCell(ctx: SchemaCtx, fit: ViewConfig.LayoutFit): string {
  const t = (key: string, values: Record<string, string | number> = {}): string =>
    translate(ctx, key, values);
  if (fit.kind === 'month') {
    return t(
      fit.form === 'day_list'
        ? 'month.start.option.day_list.label'
        : `fit_summary.month_${fit.form}`,
    );
  }
  const base = {
    days: 'fit_summary.days',
    narrower: 'fit_summary.narrower',
    list: 'fit_summary.list',
  }[fit.kind];
  const layout = fit.days === 1 ? t(`${base}_one`) : t(base, { count: fit.days });
  // A list whose lanes no longer fit side by side scrolls them, which the cell says.
  return fit.lanes === 'scroll' ? t('fit_summary.lanes_scroll', { layout }) : layout;
}

/**
 * What Year draws at one width: its Planner or the Dates a narrow card has in its place, or how many of
 * Month Columns' months stand side by side. How many months of a Planner are in view is its height's to
 * say, which no width tells.
 *
 * @param ctx - Schema context
 * @param mode - The mode Year opens in at that width
 * @param width - The width it has
 * @returns The cell's text
 */
function yearCell(ctx: SchemaCtx, mode: Mode, width: number): string {
  if (mode === 'month_columns') {
    const { months } = yearFormBlock(ctx.rawConfig ?? ctx.config);
    const asked = askedMonths(months);
    const { count } = fitColumns({ width, room: null, most: true, scale: 1, asked });
    return count === 12
      ? translate(ctx, 'fit_summary.year_all')
      : translate(ctx, 'fit_summary.year_months', { count });
  }
  return translate(ctx, modeNameKey('year', isWideAt(width, false) ? mode : 'dates'));
}

/**
 * The fit summary: what each layout the card can show draws at a few common card widths, on a
 * fresh load (`ViewConfig.fitAtWidth`), beside a to-do sidebar where one opens by itself there.
 * `undefined` for a card that draws the same at every one of them, such as one that shows List alone.
 *
 * @param ctx - Schema context
 * @returns The summary, or `undefined`
 */
export function fitSummary(
  ctx: SchemaCtx,
): Extract<PanelExtra, { kind: 'fit-summary' }> | undefined {
  const config = asPlaced(cardConfig(ctx));
  const layouts = summaryLayouts(config);
  const raw = (ctx.rawConfig ?? ctx.config) as unknown as Record<string, unknown>;
  const sidebar = todoSetupOf(config, raw);
  const format = new Intl.NumberFormat(intlLocales(ctx.language));
  // A narrow card may open its layout in another mode. A page of one mode says what that one fits.
  const { place, below } = narrowPlace(raw);
  const narrow = place && oneMode(ctx.edited) === undefined && asPlaced(cardConfig(ctx, place));
  const configFor = (view: Types.EffectiveView, width: number): Types.Config =>
    narrow && width < below && viewOf(place) === view ? narrow : config;
  let isBeside = false as boolean;
  const rows: FitSummaryRow[] = FIT_SUMMARY_WIDTHS.map(([width, key]) => ({
    width: translate(ctx, key, { width: format.format(width) }),
    cells: layouts.map((view) => {
      const read = configFor(view, width);
      const calendar = freshCalendarWidth(sidebar, view, read, width);
      isBeside ||= calendar < width;
      if (view !== 'year') return fitCell(ctx, ViewConfig.fitAtWidth(read, view, calendar));
      const isNarrow = place?.layout === 'year' && width < below;
      return yearCell(ctx, isNarrow ? place.mode : opensIn('year', raw), calendar);
    }),
  }));
  // A card that draws the same at every width, a List card above all, has nothing to summarize.
  if (rows.every((row) => row.cells.join('\u0000') === rows[0].cells.join('\u0000'))) {
    return undefined;
  }
  return {
    kind: 'fit-summary',
    title: translate(ctx, 'fit_summary.title'),
    layouts: layouts.map((view) => translate(ctx, `view.option.${view}.label`)),
    rows,
    ...(isBeside && { note: translate(ctx, 'fit_summary.sidebar') }),
  };
}

/**
 * How many days a card leaves out at a width with nothing on it that leads to them: Day Cards or Grid,
 * in the mode the page edits or the layout opens in, fits fewer than it is asked for, and the card has
 * no date navigation.
 *
 * @param ctx - Schema context of a page of Agenda or Grid
 * @param cardPx - The card's width
 * @returns The days drawn and the days asked for, or undefined where none is out of reach
 */
export function daysLeftOut(
  ctx: SchemaCtx,
  cardPx: number,
): { readonly count: number; readonly total: number } | undefined {
  const { layout } = OLD_BLOCKS[ctx.view as Types.BlockView].place;
  const raw = (ctx.rawConfig ?? ctx.config) as unknown as Record<string, unknown>;
  const place: Place = oneMode(ctx.edited) ?? { layout, mode: opensIn(layout, raw) };
  const view = viewOf(place);
  if (view === undefined || !ViewConfig.VIEWS_WITH_WIDTH_FALLBACK.has(view)) return undefined;
  const config = asPlaced(cardConfig(ctx, place));
  const { show, navigation } = Config.resolveToolbar(config);
  if (show && navigation) return undefined;
  const width = freshCalendarWidth(todoSetupOf(config, raw), view, config, cardPx);
  const fit = ViewConfig.fitAtWidth(config, view, width);
  const total = ViewConfig.layoutDays(config, view);
  return fit.kind === 'days' && fit.days < total ? { count: fit.days, total } : undefined;
}

/**
 * The mode a card this wide draws where it is asked for another: the Day List for one of Month's
 * modes of weeks and Dates for Year's Planner, on a card too narrow for them (`modes.ts` ›
 * `hasNarrowForm`).
 *
 * @param ctx - Schema context
 * @param place - The mode asked for
 * @param cardPx - The card's width
 * @returns The mode drawn
 */
export function placeDrawn(ctx: SchemaCtx, place: Place, cardPx: number): Place {
  const view = viewOf(place);
  if (view !== 'month' && view !== 'year') return place;
  const raw = (ctx.rawConfig ?? ctx.config) as unknown as Record<string, unknown>;
  const config = asPlaced(cardConfig(ctx, place));
  const width = freshCalendarWidth(todoSetupOf(config, raw), view, config, cardPx);
  if (view === 'year') {
    return place.mode === 'planner' && !isWideAt(width, false)
      ? { ...place, mode: 'dates' }
      : place;
  }
  const fit = ViewConfig.fitAtWidth(config, view, width);
  return fit.kind === 'month' && fit.form === 'narrow' ? { ...place, mode: 'day_list' } : place;
}

/**
 * Month's width table: the card widths below which it draws its narrow form, and the one-way margin
 * it keeps once narrow (`ViewConfig.monthWideLine`).
 *
 * @param ctx - Schema context
 * @returns The table
 */
export function monthWidthTable(ctx: SchemaCtx): Extract<PanelExtra, { kind: 'width-table' }> {
  const config = cardConfig(ctx);
  const daysList = ViewConfig.monthMode(config) === 'day_list';
  // The list stands beside its small month by the one line, which Minimum Day Width leaves alone.
  const line = daysList ? WIDE_LINE : ViewConfig.monthWideLine(config);
  const wideFromPx = Math.ceil(line.holdPx);
  return {
    kind: 'width-table',
    title: translate(ctx, 'width_table.title'),
    rows: [
      {
        width: translate(ctx, 'width_table.at_least', { width: wideFromPx }),
        layout: translate(ctx, daysList ? 'width_table.month_beside' : 'width_table.month_wide'),
      },
      {
        width: translate(ctx, 'width_table.below', { width: wideFromPx }),
        layout: translate(ctx, daysList ? 'width_table.month_under' : 'width_table.month_narrow'),
      },
    ],
    note: translate(
      ctx,
      daysList ? 'width_table.month_beside_hysteresis' : 'width_table.month_hysteresis',
      { width: Math.ceil(line.enterPx) },
    ),
  };
}

/**
 * Extra content rendered below the Layout panel's fields: the fit summary, then the width table of
 * the layout being edited where its form depends on the card's width, and under that, on a card that
 * can dock a to-do sidebar, a line saying whose width it means.
 *
 * @param ctx - Schema context
 * @returns The summary, the table and the line, each where it applies
 */
export function layoutExtras(ctx: SchemaCtx): PanelExtra[] {
  const extras: PanelExtra[] = [];
  const summary = fitSummary(ctx);
  if (summary !== undefined) extras.push(summary);

  if (ctx.view === 'month') {
    extras.push(monthWidthTable(ctx));
  }

  // A Grid that offers Day alone has no days to shed.
  const isDay =
    ctx.view === 'grid' &&
    ctx.rawConfig !== undefined &&
    !offeredIn('time_grid', ctx.rawConfig as unknown as Record<string, unknown>).includes('days');
  if (ViewConfig.VIEWS_WITH_WIDTH_FALLBACK.has(ctx.view) && !isDay) {
    extras.push({
      kind: 'width-table',
      title: translate(ctx, 'width_table.title'),
      rows: widthTableRows(ctx),
      note: translate(ctx, 'width_table.hysteresis', {
        band: ViewConfig.describeColumnLayoutBands(tableConfig(ctx), ctx.view).hysteresisPx,
      }),
    });
  }

  // The sidebar takes its width off the calendar's, which every width of the tables is read against.
  if (extras.some(({ kind }) => kind === 'width-table') && todosMixed(cardConfig(ctx))) {
    extras.push({ kind: 'width-note', note: translate(ctx, 'width_table.sidebar') });
  }

  return extras;
}
