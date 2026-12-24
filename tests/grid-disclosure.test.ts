import { afterEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { cardStyles } from '../src/rendering/styles';
import {
  GRID_DETAIL_ROWS,
  fittedGridDetailLines,
  gridContentOverflows,
  resolveLineHeightPx,
} from '../src/utils/grid-detail-fit';
import * as GridTitleFit from '../src/utils/grid-title-fit';

describe('grid disclosure safety', () => {
  it('tolerates a one-pixel rounding difference but detects a clipped detail row', () => {
    expect(gridContentOverflows({ clientHeight: 60, scrollHeight: 61 })).toBe(false);
    expect(gridContentOverflows({ clientHeight: 60, scrollHeight: 62 })).toBe(true);
  });

  it('withdraws only the trailing detail rows needed to make the content fit', () => {
    const card = document.createElement('calendar-card-pro-dev') as unknown as HTMLElement & {
      _grid: { applyGridDisclosureSafety(): void };
    };
    const root = card.attachShadow({ mode: 'open' });
    Object.defineProperty(card, 'renderRoot', { value: root });
    root.innerHTML = `
      <div class="grid-event">
        <div class="grid-event-disclosure">
          <div class="event-content">
            <div class="time">10:00</div>
            <div class="location">Office</div>
            <div class="description">Notes</div>
          </div>
        </div>
      </div>
    `;
    const content = root.querySelector<HTMLElement>('.event-content')!;
    const rows = Array.from(content.children) as HTMLElement[];
    rows.forEach((row) => {
      row.getClientRects = () =>
        row.classList.contains('grid-event-detail-clipped')
          ? ({} as DOMRectList)
          : ({ 0: {} as DOMRect, length: 1, item: () => null } as unknown as DOMRectList);
    });
    Object.defineProperties(content, {
      clientHeight: { value: 60 },
      scrollHeight: {
        get: () =>
          90 -
          rows.filter((row) => row.classList.contains('grid-event-detail-clipped')).length * 20,
      },
    });

    card._grid.applyGridDisclosureSafety();

    expect(rows.map((row) => row.classList.contains('grid-event-detail-clipped'))).toEqual([
      false,
      true,
      true,
    ]);
  });

  it('keeps every detail row when the title alone is what overflows', () => {
    // The maintainer's report: a 2.5-hour event whose title wrapped to three lines in a
    // narrow column rendered with neither its time nor its location, while a taller
    // neighbor with a two-line title showed both. No detail row was responsible for the
    // overflow, so withdrawing them could never resolve it — but the loop hid every one of
    // them on the way to discovering that, and left the block overflowing anyway.
    //
    // The fixture is the title-too-tall case in the abstract: scrollHeight stays above
    // clientHeight no matter how many rows are withdrawn.
    const card = document.createElement('calendar-card-pro-dev') as unknown as HTMLElement & {
      _grid: { applyGridDisclosureSafety(): void };
    };
    const root = card.attachShadow({ mode: 'open' });
    Object.defineProperty(card, 'renderRoot', { value: root });
    root.innerHTML = `
      <div class="grid-event">
        <div class="grid-event-disclosure">
          <div class="event-content">
            <div class="time">11:30 - 14:00</div>
            <div class="location">Corner Cafe</div>
          </div>
        </div>
      </div>
    `;
    const content = root.querySelector<HTMLElement>('.event-content')!;
    const rows = Array.from(content.children) as HTMLElement[];
    rows.forEach((row) => {
      row.getClientRects = () =>
        row.classList.contains('grid-event-detail-clipped')
          ? ({} as DOMRectList)
          : ({ 0: {} as DOMRect, length: 1, item: () => null } as unknown as DOMRectList);
    });
    Object.defineProperties(content, {
      clientHeight: { value: 50 },
      // A three-line title owns 100px of a 50px block on its own, so withdrawing both 20px
      // rows still leaves 60px in a 50px box — the overflow was never theirs to fix.
      scrollHeight: {
        get: () =>
          100 -
          rows.filter((row) => row.classList.contains('grid-event-detail-clipped')).length * 20,
      },
    });

    card._grid.applyGridDisclosureSafety();

    expect(
      rows.map((row) => row.classList.contains('grid-event-detail-clipped')),
      'a row may only be withdrawn when withdrawing it resolves the overflow',
    ).toEqual([false, false]);
  });

  it('keeps time ahead of lower-priority detail rows', () => {
    const card = document.createElement('calendar-card-pro-dev') as unknown as HTMLElement & {
      _grid: { applyGridDisclosureSafety(): void };
    };
    const root = card.attachShadow({ mode: 'open' });
    Object.defineProperty(card, 'renderRoot', { value: root });
    root.innerHTML = `
      <div class="grid-event">
        <div class="grid-event-disclosure">
          <div class="event-content">
            <div class="progress-bar-row"></div>
            <div class="time">10:00</div>
            <div class="event-weather">Sunny</div>
            <div class="location">Office</div>
            <div class="description">Notes</div>
          </div>
        </div>
      </div>
    `;
    const content = root.querySelector<HTMLElement>('.event-content')!;
    const rows = Array.from(content.children) as HTMLElement[];
    rows.forEach((row) => {
      row.getClientRects = () =>
        row.classList.contains('grid-event-detail-clipped')
          ? ({} as DOMRectList)
          : ({ 0: {} as DOMRect, length: 1, item: () => null } as unknown as DOMRectList);
    });
    Object.defineProperties(content, {
      clientHeight: { value: 60 },
      scrollHeight: {
        get: () =>
          100 -
          rows.filter((row) => row.classList.contains('grid-event-detail-clipped')).length * 10,
      },
    });

    card._grid.applyGridDisclosureSafety();

    expect(content.querySelector('.time')?.classList).not.toContain('grid-event-detail-clipped');
    expect(content.querySelector('.progress-bar-row')?.classList).toContain(
      'grid-event-detail-clipped',
    );
    expect(content.querySelector('.event-weather')?.classList).toContain(
      'grid-event-detail-clipped',
    );
    expect(content.querySelector('.location')?.classList).toContain('grid-event-detail-clipped');
    expect(content.querySelector('.description')?.classList).toContain('grid-event-detail-clipped');
  });

  it('measures whether a short block holds its time row, rather than assuming', () => {
    // The time row's rung opens wherever the title row does, so for a short block this
    // pass is the whole of the decision. The figures are the reported ones: a one-hour
    // event at `hour_height: 40px` gets a 33px box, and at `event_font_size: 13px` the
    // title row is 16.4px and the time row 14.4px. The old 40px rung hid that time row,
    // although the two rows fit.
    //
    // Both directions, because each one alone passes against a wrong implementation: the
    // fitting case fails a pass that withdraws the time on anything short of a measured
    // overflow, and the enlarged case fails a pass that never withdraws it at all.
    const block = (titlePx: number, timePx: number) => {
      const card = document.createElement('calendar-card-pro-dev') as unknown as HTMLElement & {
        _grid: { applyGridDisclosureSafety(): void };
      };
      const root = card.attachShadow({ mode: 'open' });
      Object.defineProperty(card, 'renderRoot', { value: root });
      root.innerHTML = `
        <div class="grid-event">
          <div class="grid-event-disclosure">
            <div class="event-content">
              <div class="time">10:00 - 12:30</div>
            </div>
          </div>
        </div>
      `;
      const content = root.querySelector<HTMLElement>('.event-content')!;
      const time = root.querySelector<HTMLElement>('.time')!;
      const withdrawn = () => time.classList.contains('grid-event-detail-clipped');
      time.getClientRects = () =>
        withdrawn()
          ? ({} as DOMRectList)
          : ({ 0: {} as DOMRect, length: 1, item: () => null } as unknown as DOMRectList);
      Object.defineProperties(content, {
        clientHeight: { value: 33 },
        scrollHeight: { get: () => Math.ceil(titlePx + (withdrawn() ? 0 : timePx)) },
      });
      card._grid.applyGridDisclosureSafety();
      return withdrawn();
    };

    expect(block(16.4, 14.4), 'title and time end at 32.8px in a 33px box').toBe(false);
    expect(block(18.8, 16.8), 'enlarged type needs 35.6px, so the time row goes').toBe(true);
  });

  it('restores a previously hidden detail row once it fits', () => {
    const card = document.createElement('calendar-card-pro-dev') as unknown as HTMLElement & {
      _grid: { applyGridDisclosureSafety(): void };
    };
    const root = card.attachShadow({ mode: 'open' });
    Object.defineProperty(card, 'renderRoot', { value: root });
    root.innerHTML = `
      <div class="grid-event">
        <div class="grid-event-disclosure">
          <div class="event-content">
            <div class="time">10:00</div>
            <div class="description">Notes</div>
          </div>
        </div>
      </div>
    `;
    const content = root.querySelector<HTMLElement>('.event-content')!;
    const rows = Array.from(content.children) as HTMLElement[];
    let expandedHeight = 80;
    rows.forEach((row) => {
      row.getClientRects = () =>
        row.classList.contains('grid-event-detail-clipped')
          ? ({} as DOMRectList)
          : ({ 0: {} as DOMRect, length: 1, item: () => null } as unknown as DOMRectList);
    });
    Object.defineProperties(content, {
      clientHeight: { value: 60 },
      scrollHeight: {
        get: () =>
          expandedHeight -
          rows.filter((row) => row.classList.contains('grid-event-detail-clipped')).length * 20,
      },
    });

    card._grid.applyGridDisclosureSafety();
    expect(rows[1].classList).toContain('grid-event-detail-clipped');

    expandedHeight = 60;
    card._grid.applyGridDisclosureSafety();
    expect(rows.every((row) => !row.classList.contains('grid-event-detail-clipped'))).toBe(true);
  });

  it('charges a row only for the overflow the fit test does not already forgive', () => {
    // `gridContentOverflows` calls a block fitting at one pixel over, so a row only ever has
    // to give back `overflow - 1`. Charging it the untolerated overflow costs a whole extra
    // line whenever the overflow lands just past a multiple of the line height, because
    // `Math.ceil` rounds that single pixel up to a line of its own.
    const lineHeight = 14.4;

    // 15px of overflow is one pixel past one line box. Only one line has to go.
    expect(fittedGridDetailLines(15, 2 * lineHeight, lineHeight)).toBe(1);
    expect(fittedGridDetailLines(15, 5 * lineHeight, lineHeight)).toBe(4);
    // 29px is one pixel past two line boxes.
    expect(fittedGridDetailLines(29, 3 * lineHeight, lineHeight)).toBe(1);

    // Away from that boundary the count is unchanged, so the correction is confined to it.
    expect(fittedGridDetailLines(16, 2 * lineHeight, lineHeight)).toBe(0);
    expect(fittedGridDetailLines(20, 5 * lineHeight, lineHeight)).toBe(3);
    expect(fittedGridDetailLines(2, 5 * lineHeight, lineHeight)).toBe(4);
  });

  it('agrees with the fit test about what fits, at every overflow it can be asked about', () => {
    // Reconciles the two functions against each other rather than restating either, so a
    // change to the tolerance in one of them fails here instead of silently costing a line.
    const lineHeight = 14.4;
    const clientHeight = 100;

    for (const currentLines of [2, 3, 5, 8]) {
      const renderedHeight = currentLines * lineHeight;
      for (let overflow = 2; overflow <= 40; overflow += 1) {
        const scrollHeight = clientHeight + overflow;

        // The largest clamp that genuinely makes the block fit, by measurement not algebra.
        let truth = 0;
        for (let lines = 1; lines <= currentLines; lines += 1) {
          const clamped = scrollHeight - (currentLines - lines) * lineHeight;
          if (!gridContentOverflows({ clientHeight, scrollHeight: clamped })) {
            truth = Math.max(truth, lines);
          }
        }

        const fitted = fittedGridDetailLines(overflow, renderedHeight, lineHeight);
        // Below one line both answers mean the same thing -- the row cannot be kept -- so
        // only the counts a caller acts on are compared.
        expect(
          Math.max(fitted, 0),
          `overflow ${overflow}px over ${currentLines} lines of ${lineHeight}px`,
        ).toBe(truth);
      }
    }
  });

  it('clamps a two-line row to one line rather than withdrawing it for a single pixel', () => {
    // The maintainer's report: a block showing its title and its time, then no location at
    // all, with a line of empty space below where the address should have been. Widening the
    // window brought the address back, correctly ellipsized.
    //
    // The block overflows by 15px with a two-line address of 14.4px lines. One line has to
    // go, and one line then fits -- but the old count charged the row `ceil(15 / 14.4)`, two
    // lines, for an overflow the fit test already forgives a pixel of. That came out at zero
    // lines, the clamp was refused as impossible, and the caller withdrew the whole row.
    // Withdrawing it did resolve the overflow, so nothing put it back: the address vanished
    // and its second line's worth of space stayed empty.
    const card = document.createElement('calendar-card-pro-dev') as unknown as HTMLElement & {
      _grid: { applyGridDisclosureSafety(): void };
    };
    const root = card.attachShadow({ mode: 'open' });
    Object.defineProperty(card, 'renderRoot', { value: root });
    root.innerHTML = `
      <div class="grid-event">
        <div class="grid-event-disclosure">
          <div class="event-content">
            <div class="time">11:30 - 14:00</div>
            <div class="location"><span>12 Rosemary Lane, Northbrook</span></div>
          </div>
        </div>
      </div>
    `;
    const content = root.querySelector<HTMLElement>('.event-content')!;
    const location = root.querySelector<HTMLElement>('.location')!;
    const span = location.querySelector<HTMLElement>('span')!;
    const lineHeight = 14.4;

    Array.from(content.children).forEach((row) => {
      (row as HTMLElement).getClientRects = () =>
        row.classList.contains('grid-event-detail-clipped')
          ? ({} as DOMRectList)
          : ({ 0: {} as DOMRect, length: 1, item: () => null } as unknown as DOMRectList);
    });

    // The address draws two lines unless clamped, and nothing at all once withdrawn.
    const locationLines = (): number => {
      if (location.classList.contains('grid-event-detail-clipped')) return 0;
      const clamp = location.style.getPropertyValue('--calendar-card-location-max-lines');
      return clamp ? Number(clamp) : 2;
    };
    span.getBoundingClientRect = () =>
      ({ height: locationLines() * lineHeight }) as unknown as DOMRect;
    vi.spyOn(window, 'getComputedStyle').mockReturnValue({
      lineHeight: `${lineHeight}px`,
      fontSize: '12px',
    } as unknown as CSSStyleDeclaration);

    Object.defineProperties(content, {
      clientHeight: { value: 100 },
      // Title and time own 86.2px; two lines of address take it 15px past the box.
      scrollHeight: { get: () => 86.2 + locationLines() * lineHeight },
    });

    card._grid.applyGridDisclosureSafety();

    expect(
      location.classList.contains('grid-event-detail-clipped'),
      'the address had room for one line and must not be withdrawn whole',
    ).toBe(false);
    expect(location.style.getPropertyValue('--calendar-card-location-max-lines')).toBe('1');
    expect(gridContentOverflows(content)).toBe(false);
    vi.restoreAllMocks();
  });

  it('does not apply the fallback to an overflow-count placeholder', () => {
    const card = document.createElement('calendar-card-pro-dev') as unknown as HTMLElement & {
      _grid: { applyGridDisclosureSafety(): void };
    };
    const root = card.attachShadow({ mode: 'open' });
    Object.defineProperty(card, 'renderRoot', { value: root });
    root.innerHTML = `
      <div class="grid-event grid-event-overflow">
        <div class="grid-event-disclosure">
          <div class="event-content"><div class="time">+2</div></div>
        </div>
      </div>
    `;

    card._grid.applyGridDisclosureSafety();

    expect(root.querySelector('.grid-event-detail-clipped')).toBeNull();
  });
});

describe('grid disclosure line fitting', () => {
  const LINE_HEIGHT = 14.4;

  /**
   * How tall a text row's icon is by default here, which is the floor its text cannot shrink
   * below.
   *
   * Real rows are a flex line holding an `ha-icon` beside the text. `location_icon_size`
   * defaults to 14px — just under a default line box — but is configurable, so both sides of
   * the comparison are reachable and the fixtures pick one deliberately. A floor above one
   * line box is what makes the "shortening did not pay for the overflow" branch reachable at
   * all; a floor below one is what lets a row clamped to zero lines shrink, which is the case
   * the `fitted < 1` guard exists to refuse.
   */
  const ICON_HEIGHT = 24;

  interface RowSpec {
    className: 'time' | 'location' | 'description' | 'progress-bar-row';
    /** Lines the text takes when nothing clamps it. */
    naturalLines?: number;
    /** Lines the user's own `*_max_lines` option already allows. */
    configuredLines?: number;
    /** Height of a row that carries no text of its own. */
    fixedHeight?: number;
  }

  const LINE_PROPERTY: Partial<Record<RowSpec['className'], string>> = {
    location: '--calendar-card-location-max-lines',
    description: '--calendar-card-description-max-lines',
  };

  const OVERFLOW_PROPERTY: Partial<Record<RowSpec['className'], string>> = {
    location: '--calendar-card-location-overflow',
    description: '--calendar-card-description-overflow',
  };

  /**
   * Builds a grid block whose layout responds to clamping, because happy-dom's does not.
   *
   * The host is attached to the document so `getComputedStyle` resolves at all — detached, it
   * answers `''` for every property, which would make every row read as unclampable and let a
   * fixture pass against code that never clamps anything.
   */
  function buildBlock(options: {
    titleHeight: number;
    contentHeight: number;
    rows: RowSpec[];
    iconHeight?: number;
  }) {
    const card = document.createElement('calendar-card-pro-dev') as unknown as HTMLElement & {
      _grid: { applyGridDisclosureSafety(): void };
    };
    const host = document.createElement('div');
    const root = host.attachShadow({ mode: 'open' });
    document.body.appendChild(host);
    Object.defineProperty(card, 'renderRoot', { value: root });

    root.innerHTML = `
      <div class="grid-event">
        <div class="grid-event-disclosure">
          <div class="event-content">
            <div class="summary"><span class="event-title">Autumn program workshop</span></div>
            ${options.rows
              .map(
                (row) =>
                  `<div class="${row.className}">${
                    row.naturalLines
                      ? `<ha-icon></ha-icon><span style="line-height: ${LINE_HEIGHT}px; font-size: 12px">${row.className}</span>`
                      : ''
                  }</div>`,
              )
              .join('')}
          </div>
        </div>
      </div>
    `;

    const content = root.querySelector<HTMLElement>('.event-content')!;
    const elementFor = (spec: RowSpec) => root.querySelector<HTMLElement>(`.${spec.className}`)!;

    /** Lines the row draws now: the inline clamp when one is set, else the configured cap. */
    const renderedLines = (spec: RowSpec): number => {
      const property = LINE_PROPERTY[spec.className];
      const inline = property ? elementFor(spec).style.getPropertyValue(property) : '';
      const limit = inline ? Number(inline) : (spec.configuredLines ?? spec.naturalLines!);
      return Math.min(spec.naturalLines!, limit);
    };

    /**
     * Lines the row paints, which is not always the lines its box holds. A clamp shortens the
     * box, but the lines it hides only stop painting, and stop overflowing the block, under
     * `overflow-y: hidden`. The card writes `visible` there unless a `*_max_lines` is set, so
     * that stacked marks above and below a line are drawn whole; the row's inline property,
     * when the pass sets one, wins over that.
     */
    const paintedLines = (spec: RowSpec): number => {
      const property = OVERFLOW_PROPERTY[spec.className];
      const inline = property ? elementFor(spec).style.getPropertyValue(property) : '';
      const hidden = inline ? inline === 'hidden' : (spec.configuredLines ?? 0) > 0;
      return hidden ? renderedLines(spec) : spec.naturalLines!;
    };

    for (const spec of options.rows) {
      const element = elementFor(spec);
      element.getClientRects = () =>
        element.classList.contains('grid-event-detail-clipped')
          ? ({ length: 0 } as unknown as DOMRectList)
          : ({ 0: {} as DOMRect, length: 1, item: () => null } as unknown as DOMRectList);

      const span = element.querySelector<HTMLElement>('span');
      if (span) {
        span.getBoundingClientRect = () =>
          ({ height: renderedLines(spec) * LINE_HEIGHT }) as DOMRect;
      }
    }

    const rowHeight = (spec: RowSpec): number => {
      if (elementFor(spec).classList.contains('grid-event-detail-clipped')) {
        return 0;
      }
      if (!spec.naturalLines) {
        return spec.fixedHeight ?? LINE_HEIGHT;
      }
      return Math.max(options.iconHeight ?? ICON_HEIGHT, paintedLines(spec) * LINE_HEIGHT);
    };

    let contentHeight = options.contentHeight;
    Object.defineProperties(content, {
      clientHeight: { get: () => contentHeight },
      scrollHeight: {
        get: () =>
          options.titleHeight + options.rows.reduce((total, spec) => total + rowHeight(spec), 0),
      },
    });

    return {
      card,
      content,
      row: (className: RowSpec['className']) => root.querySelector<HTMLElement>(`.${className}`)!,
      clamp: (className: RowSpec['className']) =>
        root
          .querySelector<HTMLElement>(`.${className}`)!
          .style.getPropertyValue(LINE_PROPERTY[className] ?? '--unused'),
      overflow: (className: RowSpec['className']) =>
        root
          .querySelector<HTMLElement>(`.${className}`)!
          .style.getPropertyValue(OVERFLOW_PROPERTY[className] ?? '--unused'),
      grow: (height: number) => {
        contentHeight = height;
      },
      cleanup: () => host.remove(),
    };
  }

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('removes only the number of lines needed to pay for the overflow', () => {
    expect(fittedGridDetailLines(15, 60, 20)).toBe(2);
    // 21px over three 20px lines. Dropping one line recovers 20 and leaves a single pixel
    // over, which `gridContentOverflows` forgives -- so two lines survive, not one.
    expect(fittedGridDetailLines(21, 60, 20)).toBe(2);
    expect(fittedGridDetailLines(10, 60, 0)).toBe(0);
    // Two lines rendered at 14.4px, overflowing by 20px: 20px is two line boxes rounded up,
    // so nothing survives and the caller must withdraw rather than clamp.
    expect(fittedGridDetailLines(20, 28.8, 14.4)).toBe(0);
    // The maintainer's arithmetic: five rendered lines, 26.4px over, two lines to give back.
    expect(fittedGridDetailLines(26.4, 72, 14.4)).toBe(3);
    // A single pixel of overflow is the whole of the tolerance, so no line has to go. The
    // pass never asks -- `gridContentOverflows` calls that block fitting and never enters
    // the loop -- but the two must not disagree about it.
    expect(fittedGridDetailLines(1, 72, 14.4)).toBe(5);
    // Never more lines than the row already draws. Forgiving a pixel means the recovery can
    // go negative, and a line box smaller than that pixel would otherwise turn the shortfall
    // into extra lines -- handing back lines the configured clamp had already taken away.
    expect(fittedGridDetailLines(0, 60, 0.5)).toBe(120);
    expect(fittedGridDetailLines(1, 60, 0.5)).toBe(120);
  });

  it('uses an explicit pixel line height when the browser resolves one', () => {
    expect(resolveLineHeightPx({ lineHeight: '18px', fontSize: '30px' })).toBe(18);
  });

  it('falls back from normal line height to the font size', () => {
    expect(resolveLineHeightPx({ lineHeight: 'normal', fontSize: '20px' })).toBe(24);
    expect(resolveLineHeightPx({ lineHeight: 'normal', fontSize: 'invalid' })).toBe(0);
    // A detached element answers '' for everything, which must not read as a real line box.
    expect(resolveLineHeightPx({ lineHeight: '', fontSize: '' })).toBe(0);
    // A ratio is not a length. Browsers resolve `line-height: 1.25` to pixels before this
    // reads it, but nothing guarantees that, and taking the ratio at face value would call
    // every line box 1.25px tall and clamp every row to one line.
    expect(resolveLineHeightPx({ lineHeight: '1.25', fontSize: '16px' })).toBeCloseTo(19.2);
  });

  it('maps every disclosed detail row to the clamp it may use, most expendable first', () => {
    // Pinned by value rather than walked, because walking the table cannot see an entry
    // leaving it — and both directions matter here. A row gaining a clamp property it has no
    // lines for would have the pass write a meaningless `-webkit-line-clamp` onto it, and the
    // order is the withdrawal priority: reversing it gives up the time before the description.
    expect(GRID_DETAIL_ROWS).toEqual([
      {
        selector: '.description',
        lineProperty: '--calendar-card-description-max-lines',
        overflowProperty: '--calendar-card-description-overflow',
      },
      {
        selector: '.location',
        lineProperty: '--calendar-card-location-max-lines',
        overflowProperty: '--calendar-card-location-overflow',
      },
      { selector: '.event-weather', lineProperty: null, overflowProperty: null },
      { selector: '.progress-bar-row', lineProperty: null, overflowProperty: null },
      { selector: '.time', lineProperty: null, overflowProperty: null },
    ]);
  });

  it('shows the location lines that fit instead of withdrawing the whole row', () => {
    // The maintainer's report: an 11:30-14:00 block whose title wraps and whose location is a
    // five-line postal address showed its title and its time and then nothing, with roughly
    // three empty lines below them inside the block. Measured in the browser at 55.6px of
    // dead space. The address does not fit whole; three of its five lines do.
    const block = buildBlock({
      titleHeight: 40,
      contentHeight: 100,
      rows: [
        { className: 'time', fixedHeight: LINE_HEIGHT },
        { className: 'location', naturalLines: 5 },
      ],
    });

    block.card._grid.applyGridDisclosureSafety();

    expect(
      block.row('location').classList.contains('grid-event-detail-clipped'),
      'the address partly fits, so withdrawing the row throws away lines there was room for',
    ).toBe(false);
    expect(block.clamp('location')).toBe('3');
    expect(
      block.overflow('location'),
      'with no location_max_lines the hidden lines still paint, and the block still overflows',
    ).toBe('hidden');
    expect(block.row('time').classList.contains('grid-event-detail-clipped')).toBe(false);
    expect(gridContentOverflows(block.content)).toBe(false);

    block.cleanup();
  });

  it('shortens a description with no line limit as it shortens a location', () => {
    // The default for both rows is no limit, which leaves their overflow visible. A clamp
    // written under it shortened the box and left the block exactly as full, so the pass
    // withdrew a description it had room to show two lines of.
    const block = buildBlock({
      titleHeight: 20,
      contentHeight: 88,
      rows: [
        { className: 'time', fixedHeight: LINE_HEIGHT },
        { className: 'location', naturalLines: 1 },
        { className: 'description', naturalLines: 4 },
      ],
    });

    block.card._grid.applyGridDisclosureSafety();

    expect(block.row('description').classList.contains('grid-event-detail-clipped')).toBe(false);
    expect(block.clamp('description')).toBe('2');
    expect(block.overflow('description')).toBe('hidden');
    expect(block.clamp('location')).toBe('');
    expect(gridContentOverflows(block.content)).toBe(false);

    block.cleanup();
  });

  it('withdraws a row whose first line does not fit either', () => {
    // A 12px icon sits under the 14.4px line box, so a row clamped to zero lines really would
    // shrink and the block really would fit — as an address row showing a map pin and no
    // address. That is the outcome `fitted < 1` refuses: below one line there is nothing worth
    // keeping, so the row goes.
    const block = buildBlock({
      titleHeight: 40,
      contentHeight: 66,
      iconHeight: 12,
      rows: [
        { className: 'time', fixedHeight: LINE_HEIGHT },
        { className: 'location', naturalLines: 3 },
      ],
    });

    block.card._grid.applyGridDisclosureSafety();

    expect(block.row('location').classList.contains('grid-event-detail-clipped')).toBe(true);
    expect(block.clamp('location'), 'a withdrawn row must not carry a clamp').toBe('');
    expect(block.overflow('location'), 'nor the overflow that went with it').toBe('');
    expect(block.row('time').classList.contains('grid-event-detail-clipped')).toBe(false);
    expect(gridContentOverflows(block.content)).toBe(false);

    block.cleanup();
  });

  it('withdraws a row whose icon floor swallows the lines the clamp gave back', () => {
    // Three lines of address beside a 24px icon in a block 21.6px too small. Two lines come
    // off, but the row only shrinks to its icon — 24px, not 14.4px — so the block still does
    // not fit and shortening bought nothing. The row goes entirely, and the clamp that failed
    // to pay for it must not be left standing on the hidden element.
    const block = buildBlock({
      titleHeight: 40,
      contentHeight: 76,
      rows: [
        { className: 'time', fixedHeight: LINE_HEIGHT },
        { className: 'location', naturalLines: 3 },
      ],
    });

    block.card._grid.applyGridDisclosureSafety();

    expect(block.row('location').classList.contains('grid-event-detail-clipped')).toBe(true);
    expect(block.clamp('location')).toBe('');
    expect(block.row('time').classList.contains('grid-event-detail-clipped')).toBe(false);
    expect(gridContentOverflows(block.content)).toBe(false);

    block.cleanup();
  });

  it('never clamps the progress bar, which has no lines to give', () => {
    const block = buildBlock({
      titleHeight: 40,
      contentHeight: 55,
      rows: [
        { className: 'time', fixedHeight: LINE_HEIGHT },
        { className: 'progress-bar-row', fixedHeight: 6 },
      ],
    });

    block.card._grid.applyGridDisclosureSafety();

    expect(block.row('progress-bar-row').classList.contains('grid-event-detail-clipped')).toBe(
      true,
    );
    expect(block.row('progress-bar-row').getAttribute('style')).toBeNull();
    expect(block.row('time').classList.contains('grid-event-detail-clipped')).toBe(false);

    block.cleanup();
  });

  it('tightens a configured location_max_lines and never loosens it', () => {
    // The address is eight lines long and the user asked for two. Fitting may take the second
    // away; it may not hand back any of the six the configuration already withheld.
    const block = buildBlock({
      titleHeight: 40,
      contentHeight: 80,
      rows: [
        { className: 'time', fixedHeight: LINE_HEIGHT },
        { className: 'location', naturalLines: 8, configuredLines: 2 },
      ],
    });

    block.card._grid.applyGridDisclosureSafety();

    expect(block.row('location').classList.contains('grid-event-detail-clipped')).toBe(false);
    expect(Number(block.clamp('location'))).toBeLessThanOrEqual(2);
    expect(block.clamp('location')).toBe('1');

    block.cleanup();
  });

  it('drops the clamp again once the block has room for the whole address', () => {
    const block = buildBlock({
      titleHeight: 40,
      contentHeight: 100,
      rows: [
        { className: 'time', fixedHeight: LINE_HEIGHT },
        { className: 'location', naturalLines: 5 },
      ],
    });

    block.card._grid.applyGridDisclosureSafety();
    expect(block.clamp('location')).toBe('3');

    block.grow(200);
    block.card._grid.applyGridDisclosureSafety();

    expect(block.clamp('location')).toBe('');
    expect(block.overflow('location'), 'an unclamped row keeps its marks whole again').toBe('');
    expect(block.row('location').classList.contains('grid-event-detail-clipped')).toBe(false);

    block.cleanup();
  });

  it('keeps every detail row and every line when the title alone is what overflows', () => {
    const block = buildBlock({
      titleHeight: 120,
      contentHeight: 60,
      rows: [
        { className: 'time', fixedHeight: LINE_HEIGHT },
        { className: 'location', naturalLines: 3 },
      ],
    });

    block.card._grid.applyGridDisclosureSafety();

    expect(block.row('time').classList.contains('grid-event-detail-clipped')).toBe(false);
    expect(block.row('location').classList.contains('grid-event-detail-clipped')).toBe(false);
    expect(block.clamp('location')).toBe('');

    block.cleanup();
  });
});

describe('grid disclosure observer lifecycle', () => {
  class RecordingResizeObserver {
    static instances: RecordingResizeObserver[] = [];

    readonly observed: Element[] = [];
    disconnected = false;

    constructor(readonly callback: ResizeObserverCallback) {
      // The one fade's own is not Grid's (`edge-fade.ts`).
      if (!/edge-fade/.test(new Error().stack ?? '')) RecordingResizeObserver.instances.push(this);
    }

    observe(target: Element): void {
      this.observed.push(target);
    }

    unobserve(): void {}

    disconnect(): void {
      this.disconnected = true;
    }
  }

  const originalResizeObserver = globalThis.ResizeObserver;

  afterEach(() => {
    globalThis.ResizeObserver = originalResizeObserver;
    RecordingResizeObserver.instances = [];
    document.body.innerHTML = '';
  });

  it('does not recreate an observer from an update that finishes after disconnection', async () => {
    globalThis.ResizeObserver = RecordingResizeObserver as unknown as typeof ResizeObserver;
    const card = document.createElement('calendar-card-pro-dev') as unknown as HTMLElement & {
      setConfig(config: unknown): void;
      preview: boolean;
      updated(changedProps: Map<unknown, unknown>): void;
      readonly updateComplete: Promise<boolean>;
    };
    card.setConfig({ entities: [], view: 'grid' });
    card.preview = true;

    document.body.appendChild(card);
    await card.updateComplete;
    const root = card.shadowRoot!;
    root.innerHTML = '<div class="grid-event"></div>';
    card.updated(new Map());
    const gridObserver = RecordingResizeObserver.instances.slice(-1)[0]!;
    expect(RecordingResizeObserver.instances).toHaveLength(2);
    expect(gridObserver.observed).toHaveLength(1);

    card.remove();
    expect(gridObserver.disconnected).toBe(true);

    // Lit can run an already queued update after disconnectedCallback. It must not
    // restore an observer holding the detached block.
    card.updated(new Map());

    expect(RecordingResizeObserver.instances).toHaveLength(2);
  });

  it('observes title metrics that stay visible under the clip fallback, not optional detail rows', async () => {
    globalThis.ResizeObserver = RecordingResizeObserver as unknown as typeof ResizeObserver;
    const card = document.createElement('calendar-card-pro-dev') as unknown as HTMLElement & {
      setConfig(config: unknown): void;
      preview: boolean;
      updated(changedProps: Map<unknown, unknown>): void;
      readonly updateComplete: Promise<boolean>;
    };
    card.setConfig({ entities: [], view: 'grid' });
    card.preview = true;

    document.body.appendChild(card);
    await card.updateComplete;
    const root = card.shadowRoot!;
    root.innerHTML = `
      <div class="grid-event">
        <div class="grid-event-disclosure">
          <div class="event-content">
            <div class="summary"><span class="event-title">Meeting</span></div>
            <div class="time">10:00</div>
            <div class="location">Office</div>
            <div class="description">Notes</div>
            <div class="event-weather"></div>
            <div class="progress-bar-row"></div>
          </div>
        </div>
      </div>
    `;
    card.updated(new Map());

    const gridObserver = RecordingResizeObserver.instances.slice(-1)[0]!;
    const labels = gridObserver.observed.map((el) => el.className);
    expect(labels).toContain('grid-event');
    expect(labels).toContain('summary');
    expect(labels).toContain('event-title');
    // Optional rows can go display:none under the safety fallback. Observing them
    // re-fires the observer from the apply pass that hid them and reschedules forever.
    expect(labels).not.toContain('time');
    expect(labels).not.toContain('location');
    expect(labels).not.toContain('description');
    expect(labels).not.toContain('event-weather');
    expect(labels).not.toContain('progress-bar-row');

    card.remove();
    expect(gridObserver.disconnected).toBe(true);
  });

  it('ignores its own unchanged resize but keeps a real resize during suppression', async () => {
    class FiringResizeObserver {
      static instances: FiringResizeObserver[] = [];
      readonly observed = new Set<Element>();
      disconnected = false;

      constructor(readonly callback: ResizeObserverCallback) {
        FiringResizeObserver.instances.push(this);
      }

      observe(target: Element): void {
        this.observed.add(target);
      }

      unobserve(target: Element): void {
        this.observed.delete(target);
      }

      disconnect(): void {
        this.disconnected = true;
        this.observed.clear();
      }

      /** Deliver a notification with the supplied content-box size for every target. */
      fire(width = 100, height = 60): void {
        if (this.disconnected || !this.observed.size) return;
        const entries = [...this.observed].map(
          (target) =>
            ({
              target,
              contentRect: { width, height },
            }) as unknown as ResizeObserverEntry,
        );
        this.callback(entries, this as unknown as ResizeObserver);
      }
    }

    globalThis.ResizeObserver = FiringResizeObserver as unknown as typeof ResizeObserver;

    const card = document.createElement('calendar-card-pro-dev') as unknown as HTMLElement & {
      setConfig(config: unknown): void;
      preview: boolean;
      updated(changedProps: Map<unknown, unknown>): void;
      readonly updateComplete: Promise<boolean>;
      _grid: { applyGridDisclosureSafety(): void; scheduleGridDisclosureSafety(): void };
    };
    card.setConfig({ entities: [], view: 'grid' });
    card.preview = true;
    document.body.appendChild(card);
    await card.updateComplete;

    const root = card.shadowRoot!;
    root.innerHTML = `
      <div class="grid-event">
        <div class="grid-event-disclosure">
          <div class="event-content">
            <div class="summary"><span class="event-title">Meeting</span></div>
            <div class="time">10:00</div>
          </div>
        </div>
      </div>
    `;
    const content = root.querySelector<HTMLElement>('.event-content')!;
    Object.defineProperties(content, {
      clientHeight: { configurable: true, value: 60 },
      scrollHeight: { configurable: true, value: 90 },
    });

    card.updated(new Map());
    const observer = FiringResizeObserver.instances.slice(-1)[0]!;

    let scheduleCount = 0;
    const originalSchedule = card._grid.scheduleGridDisclosureSafety.bind(card._grid);
    card._grid.scheduleGridDisclosureSafety = () => {
      scheduleCount += 1;
      originalSchedule();
    };

    // Seed the observer's last-delivered sizes before apply arms suppression.
    observer.fire();
    scheduleCount = 0;

    // Detail rows must not be observed: a clip toggle would notify them every apply.
    const time = root.querySelector('.time')!;
    expect(observer.observed.has(time)).toBe(false);

    // Apply always unclips then may reclip, which reflows title/block. While suppress
    // is armed, the unchanged final size must not re-arm schedule.
    card._grid.applyGridDisclosureSafety();
    observer.fire();
    expect(scheduleCount).toBe(0);

    // A real width change can land in the same suppression window. ResizeObserver has
    // delivered it already and will not repeat it after suppression clears, so dropping
    // this notification leaves the old clip state standing indefinitely.
    observer.fire(120);
    expect(scheduleCount).toBe(1);

    card.remove();
    FiringResizeObserver.instances = [];
  });

  it('drops the document.fonts listener when the observer stops', async () => {
    globalThis.ResizeObserver = RecordingResizeObserver as unknown as typeof ResizeObserver;

    const listeners: Array<{ type: string; fn: EventListener }> = [];
    const fakeFonts = {
      ready: Promise.resolve(),
      addEventListener(type: string, fn: EventListener) {
        listeners.push({ type, fn });
      },
      removeEventListener(type: string, fn: EventListener) {
        const idx = listeners.findIndex((l) => l.type === type && l.fn === fn);
        if (idx >= 0) listeners.splice(idx, 1);
      },
    };
    const originalFonts = Object.getOwnPropertyDescriptor(Document.prototype, 'fonts');
    Object.defineProperty(document, 'fonts', {
      configurable: true,
      get: () => fakeFonts,
    });

    try {
      const card = document.createElement('calendar-card-pro-dev') as unknown as HTMLElement & {
        setConfig(config: unknown): void;
        preview: boolean;
        updated(changedProps: Map<unknown, unknown>): void;
        readonly updateComplete: Promise<boolean>;
      };
      card.setConfig({ entities: [], view: 'grid' });
      card.preview = true;
      document.body.appendChild(card);
      await card.updateComplete;
      card.shadowRoot!.innerHTML = '<div class="grid-event"><div class="time">1</div></div>';
      card.updated(new Map());

      expect(listeners.some((l) => l.type === 'loadingdone')).toBe(true);

      card.remove();
      expect(listeners).toHaveLength(0);
    } finally {
      if (originalFonts) {
        Object.defineProperty(Document.prototype, 'fonts', originalFonts);
      } else {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        delete (document as any).fonts;
      }
    }
  });

  it('does not re-arm disclosure after stop when a pending fonts.ready resolves', async () => {
    globalThis.ResizeObserver = RecordingResizeObserver as unknown as typeof ResizeObserver;

    let resolveReady!: () => void;
    const ready = new Promise<void>((resolve) => {
      resolveReady = resolve;
    });
    const listeners: Array<{ type: string; fn: EventListener }> = [];
    const fakeFonts = {
      ready,
      addEventListener(type: string, fn: EventListener) {
        listeners.push({ type, fn });
      },
      removeEventListener(type: string, fn: EventListener) {
        const idx = listeners.findIndex((l) => l.type === type && l.fn === fn);
        if (idx >= 0) listeners.splice(idx, 1);
      },
    };
    const originalFonts = Object.getOwnPropertyDescriptor(Document.prototype, 'fonts');
    Object.defineProperty(document, 'fonts', {
      configurable: true,
      get: () => fakeFonts,
    });

    try {
      const card = document.createElement('calendar-card-pro-dev') as unknown as HTMLElement & {
        setConfig(config: unknown): void;
        preview: boolean;
        updated(changedProps: Map<unknown, unknown>): void;
        readonly updateComplete: Promise<boolean>;
        _grid: { scheduleGridDisclosureSafety(): void; applyGridDisclosureSafety(): void };
      };
      card.setConfig({ entities: [], view: 'grid' });
      card.preview = true;
      document.body.appendChild(card);
      await card.updateComplete;
      card.shadowRoot!.innerHTML = '<div class="grid-event"><div class="time">1</div></div>';
      card.updated(new Map());

      expect(listeners.some((l) => l.type === 'loadingdone')).toBe(true);

      let scheduleCount = 0;
      let applyCount = 0;
      card._grid.scheduleGridDisclosureSafety = () => {
        scheduleCount += 1;
      };
      card._grid.applyGridDisclosureSafety = () => {
        applyCount += 1;
      };

      card.remove();
      expect(listeners).toHaveLength(0);

      resolveReady();
      await ready;
      await Promise.resolve();
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      });

      expect(scheduleCount).toBe(0);
      expect(applyCount).toBe(0);
    } finally {
      if (originalFonts) {
        Object.defineProperty(Document.prototype, 'fonts', originalFonts);
      } else {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        delete (document as any).fonts;
      }
    }
  });
});

/**
 * The wrapped time rung's height negotiation.
 *
 * The rung is decided on width by a pure function, and paid for in height by this pass.
 * What is pinned here is not that the arithmetic works -- `grid-time-fit.test.ts` has the
 * arithmetic -- but the constraint the feature was allowed to ship under: **wrapping must
 * not cost any other row its place.** A block that can afford the second line keeps
 * everything; a block that cannot gives the line back and ends up byte-identical to a block
 * that was never offered one.
 *
 * The marginal case -- content that fits on one line and overflows on two -- does not occur
 * anywhere on the published 24-hour dashboard, so it cannot be inherited from a live
 * capture and has to be constructed here. That is the whole reason this file carries it.
 */
describe('grid disclosure wrapped time rung', () => {
  const ICON = 18;
  const START = 29.86;
  const END = 39.12;
  const FULL = ICON + START + END;
  const WRAPPED = 36.14;
  const LINE = 14.4;

  /**
   * One narrow-lane block whose time row can wrap, with layout stubbed.
   *
   * happy-dom has no layout engine, so every width the fitter reads is supplied here. The
   * row's own width answers differently depending on whether the wrap class is set, which
   * is exactly what the browser does and what the measurement phase depends on.
   *
   * @param lane Content-box width of the time row
   * @param clientHeight Height the disclosed content has
   * @param baseScrollHeight Height the content needs with the time row on one line
   * @param rows An event weather row's height, if the block draws one, and whether the location
   *   is drawn at all
   * @returns The card, its nodes, and the pass under test
   */
  function block(
    lane: number,
    clientHeight: number,
    baseScrollHeight: number,
    rows: { weather?: number; location?: boolean } = {},
  ) {
    const card = document.createElement('calendar-card-pro-dev') as unknown as HTMLElement & {
      _grid: { applyGridDisclosureSafety(): void };
    };
    const root = card.attachShadow({ mode: 'open' });
    Object.defineProperty(card, 'renderRoot', { value: root });
    root.innerHTML = `
      <div class="grid-event">
        <div class="grid-event-disclosure">
          <div class="event-content">
            <div class="time"><span class="time-actual"><ha-icon></ha-icon><span>10:00<span class="time-end"> - 12:00</span></span></span></div>
            <div class="location"><span>Office</span></div>
            <div class="event-weather"><span>17°</span></div>
          </div>
        </div>
      </div>
    `;
    if (rows.location === false) root.querySelector('.location')!.remove();
    if (rows.weather === undefined) root.querySelector('.event-weather')!.remove();
    const disclosure = root.querySelector<HTMLElement>('.grid-event-disclosure')!;
    const content = root.querySelector<HTMLElement>('.event-content')!;
    const time = root.querySelector<HTMLElement>('.time')!;
    const icon = root.querySelector<HTMLElement>('ha-icon')!;
    const end = root.querySelector<HTMLElement>('.time-end')!;
    const location = root.querySelector<HTMLElement>('.location');
    const weather = root.querySelector<HTMLElement>('.event-weather');

    const wrapping = () => disclosure.classList.contains('grid-time-wrap');
    const rect = (width: number) => () => ({ width, height: 0 }) as DOMRect;
    // The row needs less width wrapped, and one more line of height for it.
    time.getBoundingClientRect = () => ({ width: wrapping() ? WRAPPED : FULL }) as DOMRect;
    icon.getBoundingClientRect = rect(ICON);
    end.getBoundingClientRect = rect(END);
    Object.defineProperty(time, 'clientWidth', { value: lane });

    for (const row of [time, location, weather]) {
      if (!row) continue;
      row.getClientRects = () =>
        row.classList.contains('grid-event-detail-clipped')
          ? ({} as DOMRectList)
          : ({ 0: {} as DOMRect, length: 1, item: () => null } as unknown as DOMRectList);
    }
    Object.defineProperties(content, {
      clientHeight: { value: clientHeight },
      scrollHeight: {
        get: () => {
          const withdrawn = [time, location].filter((row) =>
            row?.classList.contains('grid-event-detail-clipped'),
          ).length;
          // Event weather is all or nothing, as in the card: drawn whole or withdrawn.
          const weatherHeight =
            rows.weather && !weather?.classList.contains('grid-event-detail-clipped')
              ? rows.weather
              : 0;
          return baseScrollHeight + (wrapping() ? LINE : 0) - withdrawn * LINE + weatherHeight;
        },
      },
    });

    return { card, disclosure, content, location: location!, weather: weather! };
  }

  const rungOf = (disclosure: HTMLElement) =>
    ['grid-time-fits', 'grid-time-no-icon', 'grid-time-no-end', 'grid-time-wrap'].filter((name) =>
      disclosure.classList.contains(name),
    );

  it('wraps the end time onto a second line when the block has one to spare', () => {
    // 46px lane and 30px of slack: the live `🧪 QA Window` block, which paints `10:00` today
    // and has 41.8px doing nothing underneath it.
    const { card, disclosure, content, location } = block(46, 90, 60);

    card._grid.applyGridDisclosureSafety();

    expect(rungOf(disclosure)).toEqual(['grid-time-fits', 'grid-time-no-icon', 'grid-time-wrap']);
    expect(location.classList.contains('grid-event-detail-clipped')).toBe(false);
    expect(gridContentOverflows(content)).toBe(false);
  });

  it('gives the second line back rather than letting it withdraw another row', () => {
    // The marginal case: 4px of slack against a 14.4px line. The width test passes, so the
    // wrap is granted — and must then be taken away, because the only way to pay for it
    // would be to withdraw the location.
    const { card, disclosure, content, location } = block(46, 90, 86);

    card._grid.applyGridDisclosureSafety();

    expect(rungOf(disclosure)).toEqual(['grid-time-fits', 'grid-time-no-icon', 'grid-time-no-end']);
    expect(
      location.classList.contains('grid-event-detail-clipped'),
      'the location must not pay for a line the time row asked for',
    ).toBe(false);
    expect(gridContentOverflows(content)).toBe(false);
  });

  it('gives the second line back once a row it was charged for is withdrawn anyway', () => {
    // A narrow 80-minute block with event weather: the weather wraps to two lines in the lane
    // and does not fit under a one-line time either, so the loop withdraws it whole. The wrap
    // was taken away because of it, and stayed away over the empty line it left.
    const { card, disclosure, content, weather } = block(46, 60, 40, {
      location: false,
      weather: 2 * LINE,
    });

    card._grid.applyGridDisclosureSafety();

    expect(weather.classList.contains('grid-event-detail-clipped')).toBe(true);
    expect(
      rungOf(disclosure),
      'a row that is not drawn must not keep the end time off its line',
    ).toEqual(['grid-time-fits', 'grid-time-no-icon', 'grid-time-wrap']);
    expect(gridContentOverflows(content)).toBe(false);
  });

  it('keeps a drawn weather row ahead of the wrap', () => {
    // The same block with room for the weather beside a one-line time, and not for both it and
    // a second time line. The weather is drawn, so the line stays its.
    const { card, disclosure, content, weather } = block(46, 60, 36, {
      location: false,
      weather: LINE,
    });

    card._grid.applyGridDisclosureSafety();

    expect(weather.classList.contains('grid-event-detail-clipped')).toBe(false);
    expect(rungOf(disclosure)).toEqual(['grid-time-fits', 'grid-time-no-icon', 'grid-time-no-end']);
    expect(gridContentOverflows(content)).toBe(false);
  });

  it('leaves a block that was already overflowing exactly where it found it', () => {
    // A wrap offered to a block with no slack at all must change nothing about what the
    // withdrawal loop then does. Same fixture, same lane, opposite height verdict — this is
    // the `🎯 Sprint Review` control, which sits beside `🧪 QA Window` at the same width.
    const wrappable = block(46, 60, 90);
    wrappable.card._grid.applyGridDisclosureSafety();

    // The same block with a lane too narrow to wrap in, so the feature never fires.
    const unwrappable = block(WRAPPED - 1, 60, 90);
    unwrappable.card._grid.applyGridDisclosureSafety();

    expect(rungOf(wrappable.disclosure)).not.toContain('grid-time-wrap');
    expect(
      wrappable.location.classList.contains('grid-event-detail-clipped'),
      'whatever the loop does here, it must do with or without the wrap',
    ).toBe(unwrappable.location.classList.contains('grid-event-detail-clipped'));
  });

  it('never wraps a row whose end time is not drawn', () => {
    const { card, disclosure } = block(46, 90, 60);
    disclosure.querySelector('.time-end')!.remove();

    card._grid.applyGridDisclosureSafety();

    expect(rungOf(disclosure)).not.toContain('grid-time-wrap');
  });
});

/**
 * A folded countdown's words take a line of their own on the same terms as the wrap: where
 * the block can pay for it. Reported on a one-hour block: its "6:30 PM · in 2 days" became
 * "6:30 PM - 7:30 PM ·" with the words on a second line the block had no room for, and the
 * height pass then withdrew the whole time row.
 */
describe('grid disclosure countdown flow', () => {
  const ICON = 18;
  const START = 29.86;
  const END = 39.12;
  const DOT = 11.34;
  const WORDS = 52.02;
  const FULL = ICON + START + END + DOT + WORDS;
  const LINE = 14.4;
  const TITLE = 20;

  afterEach(() => vi.restoreAllMocks());

  /**
   * One block with a countdown folded into its time row, layout stubbed.
   *
   * The time row's height follows the classes the pass sets: one line for its time, one more
   * for the wrap, and one more again where the words do not fit after the time's last line.
   *
   * @param lane Content-box width of the time row
   * @param clientHeight Height the disclosed content has
   * @returns The card, its nodes, and the pass under test
   */
  function block(lane: number, clientHeight: number) {
    const card = document.createElement('calendar-card-pro-dev') as unknown as HTMLElement & {
      _grid: { applyGridDisclosureSafety(): void };
    };
    const root = card.attachShadow({ mode: 'open' });
    Object.defineProperty(card, 'renderRoot', { value: root });
    root.innerHTML = `
      <div class="grid-event">
        <div class="grid-event-disclosure">
          <div class="event-content">
            <div class="time"><span class="time-actual"><ha-icon></ha-icon><span class="time-text"><span>18:30<span class="time-end"> - 19:30</span></span><span class="time-countdown">in 2 days</span></span></span></div>
            <div class="location"><span>Office</span></div>
          </div>
        </div>
      </div>
    `;
    const disclosure = root.querySelector<HTMLElement>('.grid-event-disclosure')!;
    const content = root.querySelector<HTMLElement>('.event-content')!;
    const time = root.querySelector<HTMLElement>('.time')!;
    const location = root.querySelector<HTMLElement>('.location')!;
    const has = (name: string) => disclosure.classList.contains(name);

    const rect = (width: number) => ({ left: 0, right: width, width, height: 0 }) as DOMRect;
    // Sized to its content, the row is one line: wrapped, it is the wider of its two lines.
    time.getBoundingClientRect = () =>
      rect(has('grid-time-wrap') ? Math.max(START, END + DOT + WORDS) : FULL);
    root.querySelector<HTMLElement>('ha-icon')!.getBoundingClientRect = () => rect(ICON);
    root.querySelector<HTMLElement>('.time-end')!.getBoundingClientRect = () => rect(END);
    root.querySelector<HTMLElement>('.time-countdown')!.getBoundingClientRect = () =>
      rect(DOT + WORDS);
    vi.spyOn(Range.prototype, 'getBoundingClientRect').mockImplementation(function (this: Range) {
      return rect(this.toString().trim() === 'in 2 days' ? WORDS : START);
    });
    Object.defineProperty(time, 'clientWidth', { value: lane });

    const drawn = (row: HTMLElement) =>
      !row.classList.contains('grid-event-detail-clipped') &&
      (row !== time || has('grid-time-fits'));
    const timeLines = () => {
      if (!drawn(time)) return 0;
      const wrap = has('grid-time-wrap');
      const last = wrap
        ? END + DOT + WORDS
        : (has('grid-time-no-end') ? START : START + END) +
          DOT +
          WORDS +
          (has('grid-time-no-icon') ? 0 : ICON);
      return (wrap ? 2 : 1) + (!has('grid-time-no-countdown') && last > lane ? 1 : 0);
    };
    for (const row of [time, location]) {
      row.getClientRects = () =>
        drawn(row)
          ? ({ 0: {} as DOMRect, length: 1, item: () => null } as unknown as DOMRectList)
          : ({ length: 0 } as DOMRectList);
    }
    Object.defineProperties(content, {
      clientHeight: { value: clientHeight },
      scrollHeight: {
        get: () => TITLE + timeLines() * LINE + (drawn(location) ? LINE : 0),
      },
    });

    return { card, disclosure, content, time, location };
  }

  const rungOf = (disclosure: HTMLElement) =>
    [
      'grid-time-fits',
      'grid-time-no-icon',
      'grid-time-no-end',
      'grid-time-wrap',
      'grid-time-no-countdown',
    ].filter((name) => disclosure.classList.contains(name));
  /** Wide enough for the start time with its words, or the range alone; not the range with them. */
  const FLOWING = START + DOT + WORDS + 4;
  /** Wide enough for the start time and its separator, not for the words after them. */
  const START_ONLY = START + DOT + 4;

  it('lets the words take a line of their own where the block has one to spare', () => {
    const { card, disclosure, content, location } = block(FLOWING, TITLE + 3 * LINE);

    card._grid.applyGridDisclosureSafety();

    expect(rungOf(disclosure)).toEqual(['grid-time-fits', 'grid-time-no-icon']);
    expect(location.classList.contains('grid-event-detail-clipped')).toBe(false);
    expect(gridContentOverflows(content)).toBe(false);
  });

  it('gives the line back, keeping the start time with its words on one line', () => {
    const { card, disclosure, content, time, location } = block(FLOWING, TITLE + 2 * LINE);

    card._grid.applyGridDisclosureSafety();

    expect(rungOf(disclosure)).toEqual(['grid-time-fits', 'grid-time-no-icon', 'grid-time-no-end']);
    expect(time.classList.contains('grid-event-detail-clipped'), 'the time row').toBe(false);
    expect(location.classList.contains('grid-event-detail-clipped'), 'the location').toBe(false);
    expect(gridContentOverflows(content)).toBe(false);
  });

  it.each([
    ['the range keeps its words without it', START + END + DOT + WORDS + 4, true],
    ['the start time keeps its words', ICON + START + END + DOT + 2, false],
  ])(
    'draws the clock beside a range whose words flow, and gives it up first where %s',
    (_, lane, rangeFits) => {
      const tall = block(lane, TITLE + 3 * LINE);
      tall.card._grid.applyGridDisclosureSafety();
      expect(rungOf(tall.disclosure)).toEqual(['grid-time-fits']);
      expect(tall.location.classList.contains('grid-event-detail-clipped')).toBe(false);

      const short = block(lane, TITLE + 2 * LINE);
      short.card._grid.applyGridDisclosureSafety();
      expect(rungOf(short.disclosure)).toEqual(
        rangeFits
          ? ['grid-time-fits', 'grid-time-no-icon']
          : ['grid-time-fits', 'grid-time-no-icon', 'grid-time-no-end'],
      );
      expect(short.location.classList.contains('grid-event-detail-clipped')).toBe(false);
      expect(gridContentOverflows(short.content)).toBe(false);
    },
  );

  it('keeps the time without its countdown where the separator cannot follow the start time', () => {
    // "18:30 ·" does not fit, "18:30" does: v5.0.0 drew a wrap with the dot leading a line.
    const { card, disclosure, content, time, location } = block(START + 2, TITLE + 2 * LINE);

    card._grid.applyGridDisclosureSafety();

    expect(rungOf(disclosure)).toEqual([
      'grid-time-fits',
      'grid-time-no-icon',
      'grid-time-no-end',
      'grid-time-no-countdown',
    ]);
    expect(time.classList.contains('grid-event-detail-clipped')).toBe(false);
    expect(location.classList.contains('grid-event-detail-clipped')).toBe(false);
    expect(gridContentOverflows(content)).toBe(false);
  });

  it('leaves the countdown out rather than let its words cost the location its place', () => {
    // The words fit a line of their own, not beside any time, and the block has no line for
    // them: the countdown goes, and the time keeps its one line.
    const lane = WORDS + 2;
    const tall = block(lane, TITLE + 4 * LINE);
    tall.card._grid.applyGridDisclosureSafety();
    expect(rungOf(tall.disclosure)).toEqual([
      'grid-time-fits',
      'grid-time-no-icon',
      'grid-time-wrap',
    ]);

    const { card, disclosure, content, location } = block(lane, TITLE + 2 * LINE);
    card._grid.applyGridDisclosureSafety();
    expect(rungOf(disclosure)).toEqual([
      'grid-time-fits',
      'grid-time-no-icon',
      'grid-time-no-end',
      'grid-time-no-countdown',
    ]);
    expect(location.classList.contains('grid-event-detail-clipped')).toBe(false);
    expect(gridContentOverflows(content)).toBe(false);
  });

  it.each([
    ['the start time alone', START_ONLY],
    ['a wrap', Math.max(START, END + DOT) + 1],
  ])('leaves out words wider than the lane, beside %s, however tall the block', (_, lane) => {
    for (const lines of [2, 4]) {
      const { card, disclosure, content, time, location } = block(lane, TITLE + lines * LINE);

      card._grid.applyGridDisclosureSafety();

      expect(rungOf(disclosure)).toContain('grid-time-no-countdown');
      expect(rungOf(disclosure)).toContain('grid-time-fits');
      expect(time.classList.contains('grid-event-detail-clipped')).toBe(false);
      expect(location.classList.contains('grid-event-detail-clipped')).toBe(false);
      expect(gridContentOverflows(content)).toBe(false);
    }
  });
});

/**
 * Half of the layout fact the wrapped rung's height negotiation is built on.
 *
 * The demotion pass runs before the detail-row withdrawal loop, and the title-fit pass runs
 * after it. That ordering is only safe because a taller time row cannot move the title:
 * `.event-content` is a flex-start column, `.summary-row` is `flex: 0 0 auto`, and it
 * precedes every detail row -- so growing a later sibling leaves every box the title pass
 * reads exactly where it was. Nothing else enforces any of those three, and each is a
 * one-line edit away from being false.
 *
 * The first two are pinned here; the DOM-order half needs a rendered grid and is pinned in
 * `grid-dom.test.ts`, beside the other structural claims about that markup.
 *
 * Confirmed empirically as well as structurally, because a layout argument is exactly the
 * kind that reads as airtight and is not. On the live dashboard the wrap class was forced
 * on and off on one 46px block and every box `grid-title-fit.ts` reads was compared across
 * the two frames: the event box, the disclosure, `.summary`, `.summary-row` and
 * `.event-title` were identical to the thousandth of a pixel in top, height and width, and
 * the rendered title kept its text and its single line. The control in the same run --
 * `.time` itself -- moved by 14.39px, one line height, so the probe was demonstrably able
 * to see a change and the null is not a probe that measured nothing.
 */
describe('grid disclosure layout order', () => {
  it('stacks the disclosed column from the top, so the title never moves', () => {
    const grid = cardStyles.cssText;
    const rule = (selector: string) =>
      grid.slice(grid.indexOf(`${selector} {`) + selector.length + 2).split('}')[0];

    const content = rule('.grid-event-disclosure .event-content');
    expect(content).toContain('flex-direction: column;');
    // No `justify-content`, so items pack from the top and the first one never moves.
    expect(content).not.toContain('justify-content');
    expect(rule('.grid-event-disclosure .summary-row')).toContain('flex: 0 0 auto;');
  });
});

/**
 * The 2px a grid title keeps under its text, against the rows beneath it.
 *
 * The gap is spacing, so it gives way before any row or line does, and comes back wherever the
 * rows that stayed leave room for it. A one-hour block at `hour_height: 36px` has a 29px content
 * box, and a labeled title (15px), its gap and the time row (14.4px) need 31.4px of it: with the
 * gap the time row went, and the title was centered alone, where v5.0.1 drew both. An unlabeled
 * title carries the same 2px as its own padding and gives it up the same way.
 *
 * happy-dom has no layout, so the stub below stands in for the stylesheet: a title is 2px
 * taller unless its block carries `data-grid-title-gap="yielded"`, which is what the rules that
 * draw the gap exclude. `grid-inline-labels.test.ts` pins that exclusion in the rules.
 * Heights are rounded, as `scrollHeight` is.
 */
describe('grid disclosure title gap', () => {
  const TITLE = 15;
  const GAP = 2;
  const LINE = 14.4;
  const WIDTH = 300;

  /** Line rectangles per text node, so the title fitter can read the title and its label. */
  const RUNS = new WeakMap<Node, DOMRect[]>();

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  /**
   * One block with a title, a time row and an optional weather row, with layout stubbed.
   *
   * The title and its label are given rectangles inside the block, as the title fitter reads
   * them, so a block that keeps its rows stays in the normal title mode rather than falling
   * back to a compact or blank one the browser would not choose. `.grid-event` is
   * `padding: 2px 4px` and `box-sizing: border-box`, so its border box is the content box
   * plus 4px.
   *
   * @param clientHeight Height the disclosed content has
   * @param options Whether the title is labeled and has a weather row, and the title's height
   * @returns The card, its nodes, and a way to change the content's height
   */
  function block(
    clientHeight: number,
    { labeled = true, weather = false, title = TITLE, margin = false } = {},
  ) {
    const card = document.createElement('calendar-card-pro-dev') as unknown as HTMLElement & {
      _grid: { applyGridDisclosureSafety(blocks?: Iterable<HTMLElement>): void };
    };
    const root = card.attachShadow({ mode: 'open' });
    Object.defineProperty(card, 'renderRoot', { value: root });
    document.body.append(card);
    const label = labeled ? '<span class="calendar-label label-emoji">🏠</span>' : '';
    root.innerHTML = `
      <div class="grid-event" style="padding: 2px 4px; box-sizing: border-box">
        <div class="grid-event-disclosure">
          <div class="event-content">
            <div class="summary-row" style="--calendar-card-grid-title-eligible: 1"><div class="summary">${label}<span class="event-title">Long run</span></div></div>
            <div class="time-location"><div class="time">10:00 - 11:00</div></div>
            ${weather ? '<div class="event-weather">Sunny</div>' : ''}
          </div>
        </div>
      </div>
    `;
    const grid = root.querySelector<HTMLElement>('.grid-event')!;
    const content = root.querySelector<HTMLElement>('.event-content')!;
    let height = clientHeight;
    grid.style.height = `${height + 4}px`;
    vi.spyOn(grid, 'getBoundingClientRect').mockImplementation(
      () => new DOMRect(0, 0, WIDTH, height + 4),
    );
    // With `margin`, the gap is the summary's bottom margin, which a scrolling labeled or a cut
    // title keeps (backlog item 681): the row is that much taller, unless the gap is yielded or
    // no row is left below the title.
    const gap = () =>
      grid.dataset.gridTitleGap !== 'yielded' &&
      !(margin && grid.dataset.gridTitleAlone !== undefined)
        ? GAP
        : 0;
    vi.spyOn(
      root.querySelector<HTMLElement>('.summary-row')!,
      'getBoundingClientRect',
    ).mockImplementation(() => new DOMRect(4, 2, WIDTH - 8, title + (margin ? gap() : 0)));
    vi.spyOn(root.querySelector<HTMLElement>('.summary')!, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(4, 2, WIDTH - 8, title),
    );
    RUNS.set(root.querySelector('.event-title')!.firstChild!, [new DOMRect(30, 2, 60, TITLE)]);
    const emoji = root.querySelector('.calendar-label')?.firstChild;
    if (emoji) RUNS.set(emoji, [new DOMRect(4, 2, 20, TITLE)]);
    vi.spyOn(Range.prototype, 'getClientRects').mockImplementation(function (this: Range) {
      return (RUNS.get(this.startContainer) ?? []) as unknown as DOMRectList;
    });

    const rows = Array.from(content.querySelectorAll<HTMLElement>('.time, .event-weather'));
    const shown = (row: HTMLElement) => !row.classList.contains('grid-event-detail-clipped');
    for (const row of rows) {
      row.getClientRects = () =>
        shown(row)
          ? ({ 0: {} as DOMRect, length: 1, item: () => null } as unknown as DOMRectList)
          : ({ length: 0, item: () => null } as unknown as DOMRectList);
    }
    Object.defineProperties(content, {
      clientHeight: { get: () => height },
      scrollHeight: {
        get: () => Math.round(title + gap() + rows.filter(shown).length * LINE),
      },
    });
    const [time, weatherRow] = rows;
    const resize = (next: number) => {
      height = next;
      grid.style.height = `${height + 4}px`;
    };
    return { card, grid, time, weather: weatherRow, resize };
  }

  it('gives the gap up before the time row of a one-hour block at hour_height: 36px', () => {
    const { card, grid, time } = block(29);

    card._grid.applyGridDisclosureSafety();

    expect(time.classList, 'title and time end at 29.4px without the gap').not.toContain(
      'grid-event-detail-clipped',
    );
    expect(grid.dataset.gridTitleGap).toBe('yielded');
    expect(grid.dataset.gridTitleFit, 'the title stays in its normal mode').toBeUndefined();
  });

  it('keeps the gap wherever the block has room for it', () => {
    // hour_height: 37px, a 30px content box: 31.4px is within the pixel the fit test forgives.
    const { card, grid, time } = block(30);

    card._grid.applyGridDisclosureSafety();

    expect(time.classList).not.toContain('grid-event-detail-clipped');
    expect(grid.dataset.gridTitleGap).toBeUndefined();
    expect(grid.dataset.gridTitleFit).toBeUndefined();
  });

  it('takes an unlabeled title its own 2px out on the same terms', () => {
    // An unlabeled title carries the gap as its own padding. With it, title and time need
    // 30.8px of a 29px box, a one-hour block on the hour at hour_height: 36px, where one
    // starting at a quarter past has 31px and kept its time.
    const { card, grid, time } = block(29, { labeled: false, title: 14.4 });

    card._grid.applyGridDisclosureSafety();

    expect(time.classList, 'title and time end at 28.8px without the gap').not.toContain(
      'grid-event-detail-clipped',
    );
    expect(grid.dataset.gridTitleGap).toBe('yielded');
  });

  it('gives the gap up before any other row, not only the time', () => {
    // Title, time and weather end at 43.8px without the gap, in a 44px box.
    const { card, grid, time, weather } = block(44, { weather: true });

    card._grid.applyGridDisclosureSafety();

    expect(time.classList).not.toContain('grid-event-detail-clipped');
    expect(weather.classList).not.toContain('grid-event-detail-clipped');
    expect(grid.dataset.gridTitleGap).toBe('yielded');
    expect(grid.dataset.gridTitleFit).toBeUndefined();
  });

  it('hands the gap back once a withdrawn row leaves room for it', () => {
    // Weather does not fit either way; once it goes, title, gap and time fit the 30px box.
    const { card, grid, time, weather } = block(30, { weather: true });

    card._grid.applyGridDisclosureSafety();

    expect(weather.classList).toContain('grid-event-detail-clipped');
    expect(time.classList).not.toContain('grid-event-detail-clipped');
    expect(grid.dataset.gridTitleGap).toBeUndefined();
    expect(grid.dataset.gridTitleFit).toBeUndefined();
  });

  it('hands the gap back to a title too tall for its block, where it decides nothing', () => {
    const { card, grid } = block(29, { title: 40 });

    card._grid.applyGridDisclosureSafety();

    expect(grid.dataset.gridTitleGap).toBeUndefined();
  });

  it('takes the gap out where no row is left below the title, before centering it', () => {
    // A 20px box holds the title and its gap but not the time, so the title is alone and
    // centered. Where the gap is a margin under a scrolling labeled or a cut title, it would
    // make the row 2px taller and move the title 1px up, off center, with nothing below it to
    // keep apart from: a title alone is placed as it was before it had the gap.
    const shift = (margin: boolean) => {
      const { card, grid, time } = block(20, { margin });
      card._grid.applyGridDisclosureSafety();
      expect(time.classList).toContain('grid-event-detail-clipped');
      expect(grid.dataset.gridTitleFit).toBe('centered');
      expect(grid.dataset.gridTitleAlone).toBe('');
      const value = grid
        .querySelector<HTMLElement>('.summary-row')!
        .style.getPropertyValue('--calendar-card-grid-title-shift');
      document.body.replaceChildren();
      vi.restoreAllMocks();
      return value;
    };
    expect(shift(true)).toBe(shift(false));
  });

  it('reads every title before marking any title alone', () => {
    const first = block(20, { margin: true });
    const second = block(20, { margin: true });
    const grids = [first.grid, second.grid];
    const marked: number[] = [];
    const fits = GridTitleFit.normalGridTitleFits;
    vi.spyOn(GridTitleFit, 'normalGridTitleFits').mockImplementation((target) => {
      marked.push(grids.filter((grid) => grid.hasAttribute('data-grid-title-alone')).length);
      return fits(target);
    });

    first.card._grid.applyGridDisclosureSafety(grids);

    expect(marked).toEqual([0, 0]);
    expect(grids.map((grid) => grid.dataset.gridTitleAlone)).toEqual(['', '']);
    expect(grids.map((grid) => grid.dataset.gridTitleFit)).toEqual(['centered', 'centered']);
  });

  it('keeps the gap where a row is left below the title, and clears it on the next pass', () => {
    const { card, grid, time, resize } = block(40, { margin: true });
    card._grid.applyGridDisclosureSafety();
    expect(time.classList).not.toContain('grid-event-detail-clipped');
    expect(grid.dataset.gridTitleAlone).toBeUndefined();

    resize(20);
    card._grid.applyGridDisclosureSafety();
    expect(grid.dataset.gridTitleAlone).toBe('');

    resize(40);
    card._grid.applyGridDisclosureSafety();
    expect(grid.dataset.gridTitleAlone).toBeUndefined();
  });

  it('gives the gap back on the next pass once the block grows', () => {
    const { card, grid, resize } = block(29);
    card._grid.applyGridDisclosureSafety();
    expect(grid.dataset.gridTitleGap).toBe('yielded');

    resize(30);
    card._grid.applyGridDisclosureSafety();

    expect(grid.dataset.gridTitleGap).toBeUndefined();
  });
});

/**
 * A weather word wider than its block's line takes chips out of the row, condition first, and
 * then the row, rather than breaking the word: a tall block in a narrow lane drew "Partly cloudy"
 * as "Par / tly / clo / udy" (backlog item 592). The browser lays a chip as wide as its widest
 * word once the row may not break inside one, which is what each chip's rectangle stands for here.
 */
describe('grid disclosure weather fit', () => {
  /**
   * One block with an event weather row, layout stubbed.
   *
   * @param chips Each chip's width where it is laid out, the widest word with its separator
   * @param options `rtl` lays the chips from the line's right edge; `tooTall` keeps the content
   *   overflowing whatever is withdrawn, as a title taller than its block does
   * @returns The card, the row, the line's width to change, and what the row leaves out
   */
  function block(
    chips: { temp: number; uv?: number; condition?: number },
    options: { rtl?: boolean; tooTall?: boolean } = {},
  ) {
    const card = document.createElement('calendar-card-pro-dev') as unknown as HTMLElement & {
      _grid: { applyGridDisclosureSafety(): void };
    };
    const root = card.attachShadow({ mode: 'open' });
    Object.defineProperty(card, 'renderRoot', { value: root });
    root.innerHTML = `
      <div class="grid-event">
        <div class="grid-event-disclosure">
          <div class="event-content">
            <div class="time-location">
              <div class="event-weather"><ha-icon></ha-icon><span class="event-weather-text"><span>4°</span>${
                chips.uv === undefined ? '' : '<span class="weather-uv-index">UV3</span>'
              }${
                chips.condition === undefined
                  ? ''
                  : '<span class="weather-condition">Partly cloudy</span>'
              }</span></div>
            </div>
          </div>
        </div>
      </div>
    `;
    const content = root.querySelector<HTMLElement>('.event-content')!;
    const row = root.querySelector<HTMLElement>('.event-weather')!;
    const text = root.querySelector<HTMLElement>('.event-weather-text')!;
    const line = { width: 40 };
    const leftOut = () =>
      (row.getAttribute('data-grid-weather-fit') ?? '').split(' ').filter(Boolean);
    // The rules styles/grid.ts pins, which happy-dom does not apply.
    const drawn = (element: HTMLElement): boolean => {
      if (leftOut().includes('none') || row.classList.contains('grid-event-detail-clipped')) {
        return false;
      }
      if (element.matches('.weather-condition')) return !leftOut().includes('condition');
      if (element.matches('.weather-uv-index')) return !leftOut().includes('uv');
      return true;
    };
    const at = (width: number) =>
      options.rtl ? new DOMRect(line.width - width, 0, width, 14) : new DOMRect(0, 0, width, 14);
    text.getBoundingClientRect = () => new DOMRect(0, 0, line.width, 14);
    const widths = [chips.temp, chips.uv, chips.condition].filter(
      (width): width is number => width !== undefined,
    );
    Array.from(text.children).forEach((chip, index) => {
      (chip as HTMLElement).getClientRects = () =>
        (drawn(chip as HTMLElement) ? [at(widths[index])] : []) as unknown as DOMRectList;
    });
    row.getClientRects = () => (drawn(row) ? [new DOMRect()] : []) as unknown as DOMRectList;
    Object.defineProperties(content, {
      clientHeight: { value: 60 },
      scrollHeight: { get: () => (options.tooTall ? 200 : 40) },
    });

    return { card, row, line, leftOut };
  }

  it('leaves the condition out where one of its words is wider than the line', () => {
    // "Partly" or "cloudy" alone is wider than the 40px line, and "4° ·" is not.
    const { card, row, leftOut } = block({ temp: 22, condition: 55 });

    card._grid.applyGridDisclosureSafety();

    expect(leftOut()).toEqual(['condition']);
    expect(row.getClientRects()).toHaveLength(1);
  });

  it('gives up the UV index next, and keeps the temperature it shows without one', () => {
    const { card, leftOut } = block({ temp: 22, uv: 45, condition: 55 });

    card._grid.applyGridDisclosureSafety();

    expect(leftOut()).toEqual(['condition', 'uv']);
  });

  it('keeps a UV index that fits once the condition is out', () => {
    const { card, leftOut } = block({ temp: 22, uv: 30, condition: 55 });

    card._grid.applyGridDisclosureSafety();

    expect(leftOut()).toEqual(['condition']);
  });

  it('withdraws the row where the temperature alone is wider than the line, for good', () => {
    // The title overflows whatever happens, so the height pass hands back every row it
    // withdrew; a row too wide for its line is not one of those, and stays out.
    const { card, row, leftOut } = block({ temp: 45, condition: 30 }, { tooTall: true });

    card._grid.applyGridDisclosureSafety();

    expect(leftOut()).toEqual(['none']);
    expect(row.getClientRects()).toHaveLength(0);
  });

  it('reads a right-to-left row from the line it starts at', () => {
    const { card, leftOut } = block({ temp: 22, condition: 55 }, { rtl: true });

    card._grid.applyGridDisclosureSafety();

    expect(leftOut()).toEqual(['condition']);
  });

  it('withdraws a row whose line has no width at all', () => {
    // A block no wider than the icon's indent leaves the text no line: at 12px of content and the
    // default 18px indent, the row kept every chip, wrapped them three lines tall, and drew them
    // past the block's edge.
    const { card, row, line, leftOut } = block({ temp: 22, uv: 30, condition: 55 });
    line.width = 0;

    card._grid.applyGridDisclosureSafety();

    expect(leftOut()).toEqual(['none']);
    expect(row.getClientRects()).toHaveLength(0);
  });

  it('draws the whole row again once its words fit, and leaves a row that fits alone', () => {
    const { card, line, leftOut } = block({ temp: 22, uv: 30, condition: 55 });
    card._grid.applyGridDisclosureSafety();
    expect(leftOut()).toEqual(['condition']);

    line.width = 60;
    card._grid.applyGridDisclosureSafety();

    expect(leftOut()).toEqual([]);
  });
});
