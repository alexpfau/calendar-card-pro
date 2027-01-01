/**
 * A length the stylesheet writes, in pixels: its `var()`s substituted from `vars` (or their
 * fallbacks), its `em`s at `em` pixels, and its `calc()`, `max()` and `min()` worked out. Throws on
 * a custom property neither declared nor given a fallback, and on anything left that is not
 * arithmetic, so a value it cannot read never passes as a number.
 *
 * @param value - The declared value, such as `max(0px, var(--a) - var(--b))`
 * @param vars - The custom properties in reach, by name, as declared
 * @param em - The font size the value resolves against, in pixels
 * @returns The length in pixels
 */
export function cssPixels(
  value: string,
  vars: Readonly<Record<string, string>>,
  em: number,
): number {
  let text = value;
  for (let round = 0; text.includes('var('); round += 1) {
    if (round > 50) throw new Error(`Cannot resolve ${value}`);
    text = text.replace(
      /var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*?))?\s*\)/,
      (_match, name: string, fallback?: string) => {
        const found = vars[name] ?? fallback;
        if (found === undefined) throw new Error(`${name} is not declared, in ${value}`);
        return `(${found})`;
      },
    );
  }
  const script = text
    .replace(/\bmax\(/g, 'Math.max(')
    .replace(/\bmin\(/g, 'Math.min(')
    .replace(/\bcalc\(/g, '(')
    .replace(/(\d*\.?\d+)px\b/g, '$1')
    .replace(/(\d*\.?\d+)em\b/g, `($1*${em})`);
  if (!/^[\d.\s+\-*/(),]*$/.test(script.replace(/Math\.(?:max|min)/g, ''))) {
    throw new Error(`Not a length: ${value} (read as ${script})`);
  }
  return Function(`return (${script});`)() as number;
}
