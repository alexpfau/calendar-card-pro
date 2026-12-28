/**
 * Everything of a part of the card's body but the title in it: beside what holds the title, all else it
 * is made of. What a change of view moves where the title stands still.
 *
 * @param body - The part, which holds the title
 * @returns The pieces
 */
export function aroundTitle(body: Element): Element[] {
  const path = [body.querySelector('.card-header')!];
  while (path[0].parentElement !== body) path.unshift(path[0].parentElement!);
  return path.flatMap((held) => [...held.parentElement!.children].filter((each) => each !== held));
}
