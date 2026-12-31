interface HeadingPart {
  readonly element: HTMLElement;
  readonly frames: ReadonlyArray<Keyframe>;
}

/**
 * Describes a blend of two already-positioned heading copies on the caller's clock.
 * Matching ink stays native. On reversal, the caller supplies the two sampled opacities.
 */
export function blendHeading(
  outgoing: HTMLElement,
  incoming: HTMLElement,
  [outgoingOpacity, incomingOpacity]: readonly [number, number] = [1, 0],
): readonly HeadingPart[] | undefined {
  if (outgoing.textContent?.trim() === incoming.textContent?.trim()) return undefined;
  return [
    { element: outgoing, frames: [{ opacity: outgoingOpacity }, { opacity: 0 }] },
    { element: incoming, frames: [{ opacity: incomingOpacity }, { opacity: 1 }] },
  ];
}
