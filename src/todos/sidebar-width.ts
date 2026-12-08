/** The accepted fixed widths, in CSS pixels. */
export const SIDEBAR_MIN_WIDTH = 256;
export const SIDEBAR_MAX_WIDTH = 440;

/** Reads a fixed width from YAML; a missing or malformed value leaves it automatic. */
export function fixedSidebarWidth(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(SIDEBAR_MIN_WIDTH, Math.min(SIDEBAR_MAX_WIDTH, Math.floor(value)))
    : undefined;
}
