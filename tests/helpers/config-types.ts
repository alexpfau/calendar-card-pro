/** The members of the configuration's types, read off the source by TypeScript. */
import { resolve } from 'node:path';

import ts from 'typescript';

const root = process.cwd();

/** Each exported type's members, by name, and whether a member can hold an object. */
export function membersOf(
  files: ReadonlyArray<string>,
  names: ReadonlyArray<string>,
  at = root,
): Record<string, Record<string, 'object' | 'other'>> {
  const { config } = ts.readConfigFile(resolve(root, 'tsconfig.json'), ts.sys.readFile);
  const { options } = ts.parseJsonConfigFileContent(config, ts.sys, root);
  const paths = files.map((file) => resolve(at, file));
  const program = ts.createProgram(paths, { ...options, noEmit: true, types: [] });
  const checker = program.getTypeChecker();
  const out: Record<string, Record<string, 'object' | 'other'>> = {};
  for (const path of paths) {
    const module = checker.getSymbolAtLocation(program.getSourceFile(path)!)!;
    for (const symbol of checker.getExportsOfModule(module)) {
      if (!names.includes(symbol.name) || out[symbol.name]) continue;
      const type = checker.getDeclaredTypeOfSymbol(symbol);
      out[symbol.name] = Object.fromEntries(
        checker.getPropertiesOfType(type).map((member) => {
          const held = checker.getNonNullableType(checker.getTypeOfSymbol(member));
          const parts = held.isUnion() ? held.types : [held];
          const isObject = parts.some(
            (part) => part.flags & ts.TypeFlags.Object && !checker.isArrayType(part),
          );
          return [member.name, isObject ? 'object' : 'other'];
        }),
      );
    }
  }
  return out;
}
