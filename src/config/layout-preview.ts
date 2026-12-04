import type { SwitcherEntry } from './types';

/** Capabilities and copy granted only to the card paired with the visual editor. */
export interface LayoutPreviewControls {
  readonly addUnavailable: string;
  readonly layouts?: {
    readonly status: (start: SwitcherEntry) => string;
    readonly fallback: (layout: SwitcherEntry) => string;
    readonly reset: string;
    readonly startingLayout: string;
    readonly openStartingLayout: () => void;
  };
}
