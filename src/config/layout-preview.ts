import type { TemplateResult } from 'lit';

import type { SwitcherEntry } from './types';

export interface LayoutPreviewNote {
  readonly status: string;
  readonly fallback?: string;
  readonly reset?: string;
  readonly startingLayout: string;
  readonly onReset: (event: MouseEvent) => void;
  readonly openStartingLayout: () => void;
}

export type LayoutPreviewNoteRenderer = (
  note: LayoutPreviewNote | undefined,
  addUnavailable: string | undefined,
  stopCardGesture: (event: Event) => void,
) => TemplateResult;

/** Capabilities and copy granted only to the card paired with the visual editor. */
export interface LayoutPreviewControls {
  readonly addUnavailable: string;
  readonly renderNote: LayoutPreviewNoteRenderer;
  readonly layouts?: {
    readonly status: (start: SwitcherEntry) => string;
    readonly fallback: (layout: SwitcherEntry) => string;
    readonly reset: string;
    readonly startingLayout: string;
    readonly openStartingLayout: () => void;
  };
}
