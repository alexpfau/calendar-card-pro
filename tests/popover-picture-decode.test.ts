/**
 * A panel's first paint waits for its pictures to be decoded, within a short wait (backlog item
 * 850, `rendering/picture.ts` › `picturesDecoded`): in Safari a Day Panel opened after a few layout
 * switches drew its faces after the rest of it, every picture already loaded. Every panel the card
 * opens through Home Assistant's dialog manager shares the shell this tests.
 */

import { html } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PICTURE_DECODE_WAIT_MS, picturesDecoded } from '../src/rendering/picture';
import * as Shell from '../src/rendering/popover-shell';

/** A panel with one picture, opened and closed as a real one is. */
class PictureProbe extends Shell.PopoverShell {
  protected readonly _logName = 'probe';
  protected readonly _panelWidth = 320;
  protected get _anchor() {
    return undefined;
  }
  protected _clear(): void {}
  open(): void {
    this._wantOpen = true;
    this.requestUpdate();
  }
  close(): void {
    this._finish();
  }
  protected render() {
    return html`<dialog class="popover">
      <div class="panel"><img src="/face.png" /></div>
    </dialog>`;
  }
}
customElements.define('ccp-test-picture-probe', PictureProbe);

/** Lets every promise settled so far run its callbacks, and the panel draw what they asked. */
async function settle(probe: PictureProbe): Promise<void> {
  for (let i = 0; i < 5; i++) await Promise.resolve();
  await probe.updateComplete;
}

describe('a panel’s pictures before it shows', () => {
  let showModal: ReturnType<typeof vi.spyOn>;
  let decoded: () => void;
  let probe: PictureProbe;

  beforeEach(async () => {
    showModal = vi.spyOn(HTMLDialogElement.prototype, 'showModal');
    probe = document.createElement('ccp-test-picture-probe') as PictureProbe;
    document.body.appendChild(probe);
    await probe.updateComplete;
  });

  afterEach(() => {
    probe.remove();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  /** Gives every picture a loaded size and a decode settled by `decoded`. */
  function loaded(): void {
    vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true);
    vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(256);
    vi.spyOn(HTMLImageElement.prototype, 'decode').mockImplementation(
      () => new Promise<void>((resolve) => (decoded = resolve)),
    );
  }

  it('shows once its loaded pictures are decoded', async () => {
    loaded();
    probe.open();
    await settle(probe);
    expect(showModal).not.toHaveBeenCalled();

    decoded();
    await settle(probe);
    expect(showModal).toHaveBeenCalledTimes(1);
  });

  it('shows after the wait where a decode takes longer', async () => {
    vi.useFakeTimers();
    loaded();
    probe.open();
    await settle(probe);
    await vi.advanceTimersByTimeAsync(PICTURE_DECODE_WAIT_MS - 1);
    expect(showModal).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    await settle(probe);
    expect(showModal).toHaveBeenCalledTimes(1);
  });

  it('shows at once where no picture has loaded yet', async () => {
    probe.open();
    await probe.updateComplete;
    expect(showModal).toHaveBeenCalledTimes(1);
  });

  it('does not show for a decode that lands after it was closed, and waits again when reopened', async () => {
    loaded();
    probe.open();
    await settle(probe);
    const first = decoded;
    probe.close();
    first();
    await settle(probe);
    expect(showModal).not.toHaveBeenCalled();

    probe.open();
    await settle(probe);
    expect(showModal).not.toHaveBeenCalled();
    decoded();
    await settle(probe);
    expect(showModal).toHaveBeenCalledTimes(1);
  });
  it('opens when put back after its pictures were decoded while it was taken away', async () => {
    loaded();
    probe.open();
    await settle(probe);
    probe.remove();
    decoded();
    await settle(probe);
    expect(showModal).not.toHaveBeenCalled();

    document.body.appendChild(probe);
    await settle(probe);
    expect(showModal).toHaveBeenCalledTimes(1);
  });
});

describe('picturesDecoded', () => {
  afterEach(() => vi.restoreAllMocks());

  it('reaches pictures in open shadow roots inside, and none still loading', async () => {
    const root = document.createElement('div');
    const inner = document.createElement('div');
    root.appendChild(inner);
    inner.attachShadow({ mode: 'open' }).innerHTML = '<img src="/inner.png">';
    root.insertAdjacentHTML('beforeend', '<img src="/outer.png"><img src="/loading.png">');
    vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true);
    vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockImplementation(function (
      this: HTMLImageElement,
    ) {
      return this.getAttribute('src') === '/loading.png' ? 0 : 256;
    });
    const asked: string[] = [];
    vi.spyOn(HTMLImageElement.prototype, 'decode').mockImplementation(function (
      this: HTMLImageElement,
    ) {
      asked.push(this.getAttribute('src')!);
      return Promise.reject(new Error('broken'));
    });

    await expect(picturesDecoded(root, PICTURE_DECODE_WAIT_MS)).resolves.toBeUndefined();
    expect(asked.sort()).toEqual(['/inner.png', '/outer.png']);
    expect(picturesDecoded(document.createElement('div'), PICTURE_DECODE_WAIT_MS)).toBeUndefined();
  });
});
