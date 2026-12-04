/**
 * The kit's contract as the type checker sees it (backlog item 675): every declaration in
 * `src/todos/kit.ts`, and every declaration of this repository's own that one reaches through a
 * type, written or inferred, stripped of comments, bodies, initializers and private members,
 * sorted by file and name, and hashed. The walk stops at the types each side takes from outside
 * (`OUT_OF_CONTRACT`), except for the members a `Pick` or an indexed access takes from one, which
 * are in it alone. Lit's and the standard library's own types are not followed.
 *
 * What is hashed is the stripped declaration as a tree, its node kinds and names (`treeOf`), and
 * never TypeScript's printed text of it, so a new printer, or another quote or line break, moves
 * nothing (backlog item 677). What can still move it is the checker's own reading: the structure of
 * an inferred type and the declarations it reaches. When a toolchain change does move it, the
 * contract has not changed, and `scripts/kit-shape.mjs` proves that rather than assumes it; see
 * `KIT_SHAPES` in `tests/todos-bundle.test.ts` for what to record.
 */

import { createHash } from 'node:crypto';
import { relative, resolve } from 'node:path';

import ts from 'typescript';

/** The repository the walk reads: its `src/`, `tsconfig.json` and, for the kit, `src/todos/kit.ts`. */
let root = '';

/**
 * Types each bundle takes from outside rather than from the other: the configuration as the user
 * writes it, and Home Assistant's own objects. Each side already copes with members it does not
 * know, so a new option is no mismatch, and the walk stops at them rather than raise the kit for
 * every option (backlog item 675). What the card makes of them, such as `ResolvedTodoList`'s own
 * members or `CalendarEventData`, is the card's and stays in the contract.
 */
export const OUT_OF_CONTRACT: ReadonlySet<string> = new Set([
  // The card's YAML: the whole card, a calendar's entry, the `todos:` block, and a visibility
  // condition as written. TodoListConfig is already normalized and crosses as ResolvedTodoList.
  'src/config/types.ts#Config',
  'src/config/types.ts#EntityConfig',
  'src/config/types.ts#TodosConfig',
  'src/utils/visibility.ts#VisibilityCondition',
  // Home Assistant's: its `hass` object, and an event as its calendar sends it.
  'src/config/types.ts#Hass',
  'src/config/types.ts#SourceEvent',
]);

/** Whether a declaration is the repository's own, and so part of the contract. */
function ours(node: ts.Node): boolean {
  const file = node.getSourceFile().fileName;
  return file.startsWith(resolve(root, 'src')) && !file.includes('node_modules');
}

/** The name a declaration is sorted by: its file, then its own name. */
function keyOf(node: ts.Declaration): string {
  const name = ts.getNameOfDeclaration(node);
  const file = slashPath(relative(root, node.getSourceFile().fileName));
  // A member, reached alone through a `Pick` of a type outside the contract, by its type's name.
  const owner =
    ts.isPropertySignature(node) || ts.isPropertyDeclaration(node)
      ? ts.getNameOfDeclaration(node.parent as ts.Declaration)?.getText()
      : undefined;
  return `${file}#${owner ? `${owner}.` : ''}${name ? name.getText() : ts.SyntaxKind[node.kind]}`;
}

const slashPath = (path: string): string => path.replace(/\\/g, '/');

/** Whether a class member is private, and so outside the contract. */
function isPrivate(member: ts.ClassElement): boolean {
  if (member.name && ts.isPrivateIdentifier(member.name)) return true;
  return (
    ts.canHaveModifiers(member) &&
    (ts.getModifiers(member) ?? []).some(
      (modifier) =>
        modifier.kind === ts.SyntaxKind.PrivateKeyword ||
        modifier.kind === ts.SyntaxKind.ProtectedKeyword,
    )
  );
}

/** An inferred value or return type, never the initializer or body that gave it that type. */
function inferredType(node: ts.Node, checker: ts.TypeChecker): ts.Type | undefined {
  if ((ts.isVariableDeclaration(node) || ts.isPropertyDeclaration(node)) && !node.type)
    return checker.getTypeAtLocation(node);
  if (
    (ts.isFunctionDeclaration(node) ||
      ts.isMethodDeclaration(node) ||
      ts.isGetAccessorDeclaration(node)) &&
    !node.type
  ) {
    const signature = checker.getSignatureFromDeclaration(node);
    if (signature) return checker.getReturnTypeOfSignature(signature);
  }
  return undefined;
}

/** Whether this signature is only how the overloads are implemented, never called. */
function overloadBody(node: ts.Node, checker: ts.TypeChecker): boolean {
  return (
    (ts.isFunctionDeclaration(node) ||
      ts.isMethodDeclaration(node) ||
      ts.isConstructorDeclaration(node)) &&
    checker.isImplementationOfOverload(node) === true
  );
}

/** TypeScript builds inferred types as syntax too, including nested template literal parts. */
function inferredNode(node: ts.Node, checker: ts.TypeChecker): ts.TypeNode | undefined {
  const type = inferredType(node, checker);
  if (!type) return undefined;
  const read = checker.typeToTypeNode(
    type,
    undefined,
    ts.NodeBuilderFlags.NoTruncation | ts.NodeBuilderFlags.UseFullyQualifiedType,
  );
  if (!read) throw new Error(`Cannot read the inferred kit type at ${node.getText()}`);
  return read;
}

/** A declaration with no bodies, initializers or private members: what it promises, not does. */
function signatureOf(node: ts.Node, checker: ts.TypeChecker): ts.Node {
  const f = ts.factory;
  // A JSON file's type, `typeof strings`: its keys and the kind of each value, never the words.
  if (ts.isSourceFile(node)) {
    return f.createTypeAliasDeclaration(
      undefined,
      'Json',
      undefined,
      f.createTypeReferenceNode(jsonShape(node.statements[0])),
    );
  }
  if (ts.isFunctionDeclaration(node)) {
    return f.updateFunctionDeclaration(
      node,
      node.modifiers,
      node.asteriskToken,
      node.name,
      node.typeParameters,
      node.parameters,
      node.type ?? inferredNode(node, checker),
      undefined,
    );
  }
  if (ts.isVariableDeclaration(node)) {
    return f.createTypeAliasDeclaration(
      undefined,
      `typeof ${node.name.getText()}`,
      undefined,
      node.type ?? inferredNode(node, checker)!,
    );
  }
  if (ts.isClassDeclaration(node)) {
    const members = node.members
      .filter((member) => !isPrivate(member) && !overloadBody(member, checker))
      .map((member) => {
        if (ts.isMethodDeclaration(member)) {
          return f.updateMethodDeclaration(
            member,
            member.modifiers,
            member.asteriskToken,
            member.name,
            member.questionToken,
            member.typeParameters,
            member.parameters,
            member.type ?? inferredNode(member, checker),
            undefined,
          );
        }
        if (ts.isConstructorDeclaration(member)) {
          return f.updateConstructorDeclaration(
            member,
            member.modifiers,
            member.parameters,
            undefined,
          );
        }
        if (ts.isGetAccessorDeclaration(member)) {
          return f.updateGetAccessorDeclaration(
            member,
            member.modifiers,
            member.name,
            member.parameters,
            member.type ?? inferredNode(member, checker),
            undefined,
          );
        }
        if (ts.isSetAccessorDeclaration(member)) {
          return f.updateSetAccessorDeclaration(
            member,
            member.modifiers,
            member.name,
            member.parameters,
            undefined,
          );
        }
        if (ts.isPropertyDeclaration(member)) {
          return f.updatePropertyDeclaration(
            member,
            member.modifiers,
            member.name,
            member.questionToken,
            member.type ?? inferredNode(member, checker),
            undefined,
          );
        }
        return member;
      });
    return f.updateClassDeclaration(
      node,
      node.modifiers,
      node.name,
      node.typeParameters,
      node.heritageClauses,
      members,
    );
  }
  return node;
}

/** A JSON value's shape: an object's keys in order, each with its value's, else the value's kind. */
function jsonShape(node: ts.Node | undefined): string {
  if (!node) return 'unknown';
  if (ts.isExpressionStatement(node)) return jsonShape(node.expression);
  if (ts.isObjectLiteralExpression(node)) {
    const members = node.properties.map((property) =>
      ts.isPropertyAssignment(property)
        ? `${ts.isIdentifier(property.name) || ts.isStringLiteral(property.name) ? property.name.text : property.name.getText()}: ${jsonShape(property.initializer)}`
        : '?',
    );
    return `{ ${members.join('; ')} }`;
  }
  if (ts.isArrayLiteralExpression(node)) return `[${node.elements.map(jsonShape).join(', ')}]`;
  if (ts.isStringLiteral(node)) return 'string';
  if (ts.isNumericLiteral(node)) return 'number';
  return ts.SyntaxKind[node.kind];
}

/** The declarations a type names: its own or its alias's, its type arguments', its members'. */
function declarationsOfType(
  type: ts.Type,
  checker: ts.TypeChecker,
  seen = new Set<ts.Type>(),
): ts.Declaration[] {
  if (seen.has(type)) return [];
  seen.add(type);
  const found: ts.Declaration[] = [];
  for (const symbol of [type.aliasSymbol, type.getSymbol()]) {
    for (const declaration of symbol?.declarations ?? []) {
      if (
        ours(declaration) &&
        !ts.isTypeLiteralNode(declaration) &&
        !ts.isFunctionTypeNode(declaration) &&
        !ts.isObjectLiteralExpression(declaration) &&
        !ts.isFunctionExpression(declaration) &&
        !ts.isArrowFunction(declaration)
      )
        found.push(declaration);
    }
  }
  const parts = [
    ...(type.aliasTypeArguments ?? []),
    ...(type.isUnionOrIntersection() ? type.types : []),
    ...(type.flags & ts.TypeFlags.Object &&
    (type as ts.ObjectType).objectFlags & ts.ObjectFlags.Reference
      ? checker.getTypeArguments(type as ts.TypeReference)
      : []),
  ];
  // An inferred object or function can carry a named type inside it without naming it at the
  // boundary in source. Follow its structural pieces rather than following its implementation.
  if (
    type.flags & ts.TypeFlags.Object &&
    (type as ts.ObjectType).objectFlags & ts.ObjectFlags.Anonymous
  ) {
    const typeOf = (symbol: ts.Symbol) => {
      const declaration = symbol.valueDeclaration ?? symbol.declarations?.[0];
      if (declaration) parts.push(checker.getTypeOfSymbolAtLocation(symbol, declaration));
    };
    for (const member of type.getProperties()) typeOf(member);
    for (const signature of [...type.getCallSignatures(), ...type.getConstructSignatures()]) {
      parts.push(signature.getReturnType());
      for (const parameter of signature.parameters) typeOf(parameter);
    }
  }
  for (const part of parts) found.push(...declarationsOfType(part, checker, seen));
  return found;
}

/** The actual symbol named by a written reference, including through an import alias. */
function referenceSymbol(node: ts.Node, checker: ts.TypeChecker): ts.Symbol | undefined {
  if (node.pos < 0) return undefined;
  let name: ts.Node | undefined;
  if (ts.isTypeReferenceNode(node)) name = node.typeName;
  else if (ts.isExpressionWithTypeArguments(node)) name = node.expression;
  else if (ts.isTypeQueryNode(node)) name = node.exprName;
  else if (ts.isImportTypeNode(node)) name = node.qualifier;
  if (!name) return undefined;
  const right = ts.isQualifiedName(name)
    ? name.right
    : ts.isPropertyAccessExpression(name)
      ? name.name
      : name;
  let symbol = checker.getSymbolAtLocation(right);
  if (symbol && symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
  return symbol;
}

function referenceDeclarations(node: ts.Node, checker: ts.TypeChecker): readonly ts.Declaration[] {
  const symbol = referenceSymbol(node, checker);
  return symbol && !(symbol.flags & ts.SymbolFlags.TypeParameter)
    ? (symbol.declarations ?? []).filter(ours)
    : [];
}

/** Follow transparent aliases to the built-in Pick, without treating Omit as a Pick. */
function isPick(symbol: ts.Symbol | undefined, program: ts.Program): boolean {
  const checker = program.getTypeChecker();
  const seen = new Set<ts.Symbol>();
  while (symbol && !seen.has(symbol)) {
    seen.add(symbol);
    const alias = symbol.declarations?.find(ts.isTypeAliasDeclaration);
    if (!alias) return false;
    if (!ours(alias))
      return (
        alias.name.text === 'Pick' && program.isSourceFileDefaultLibrary(alias.getSourceFile())
      );
    let node = alias.type;
    while (ts.isParenthesizedTypeNode(node)) node = node.type;
    symbol = referenceSymbol(node, checker);
  }
  return false;
}

/** The checker retains the selected properties on each instantiated Pick in an intersection. */
function pickedFromType(type: ts.Type, program: ts.Program): ts.Declaration[] {
  if (type.isIntersection()) return type.types.flatMap((part) => pickedFromType(part, program));
  return isPick(type.aliasSymbol, program)
    ? outsideMembers(program.getTypeChecker().getPropertiesOfType(type))
    : [];
}

/** The property declarations of an otherwise excluded type that are selected individually. */
function outsideMembers(symbols: readonly ts.Symbol[]): ts.Declaration[] {
  return symbols.flatMap((symbol) =>
    (symbol.declarations ?? []).filter(
      (member) =>
        ours(member) &&
        (ts.isPropertySignature(member) || ts.isPropertyDeclaration(member)) &&
        OUT_OF_CONTRACT.has(keyOf(member.parent as ts.Declaration)),
    ),
  );
}

/**
 * The member declarations a `Pick<T, …>` or a `T['…']` takes from a type outside the contract: the
 * contract holds what it picks, whatever the rest of that type does.
 */
function pickedMembers(node: ts.Node, program: ts.Program): ts.Declaration[] {
  const checker = program.getTypeChecker();
  if (ts.isIndexedAccessTypeNode(node)) {
    const type = checker.getTypeFromTypeNode(node.objectType);
    const keys = checker.getTypeFromTypeNode(node.indexType);
    return outsideMembers(
      (keys.isUnion() ? keys.types : [keys]).flatMap((key) => {
        const member = key.isLiteral()
          ? checker.getPropertyOfType(type, String(key.value))
          : undefined;
        return member ? [member] : [];
      }),
    );
  }
  if (ts.isTypeReferenceNode(node) || ts.isImportTypeNode(node))
    return pickedFromType(checker.getTypeFromTypeNode(node), program);
  return [];
}

/** Whether a node is where a declaration does its work rather than states its type. */
function isBody(node: ts.Node): boolean {
  const parent = node.parent;
  if (!parent) return false;
  if (ts.isBlock(node) && ts.isFunctionLike(parent)) return true;
  if (ts.isArrowFunction(parent) && parent.body === node) return true;
  return (
    (ts.isVariableDeclaration(parent) ||
      ts.isPropertyDeclaration(parent) ||
      ts.isParameter(parent)) &&
    parent.initializer === node
  );
}

/** The declarations of this repository's own a node names through its types. */
function reachedFrom(node: ts.Node, program: ts.Program): ts.Declaration[] {
  const checker = program.getTypeChecker();
  const found: ts.Declaration[] = [];
  const visit = (each: ts.Node): void => {
    if (isBody(each) || overloadBody(each, checker)) return;
    if (ts.isClassElement(each) && isPrivate(each)) return;
    // A type only inferred is followed through what the checker infers, as a written one is.
    const inferred = inferredType(each, checker);
    if (inferred) found.push(...declarationsOfType(inferred, checker));
    // Members picked from a type outside the contract are in it, each alone.
    found.push(...pickedMembers(each, program));
    found.push(...referenceDeclarations(each, checker));
    ts.forEachChild(each, visit);
  };
  visit(node);
  return found;
}

/** The name of each node kind, by number: not a marker such as `FirstTypeNode` that shares one. */
const KIND_NAMES: ReadonlyMap<number, string> = new Map(
  Object.entries(ts.SyntaxKind)
    .filter(([name, kind]) => typeof kind === 'number' && !/^(First|Last|Count)/.test(name))
    .map(([name, kind]): [number, string] => [kind as number, name])
    .reverse(),
);

/**
 * A node as the tree it is: each node's kind, the text of an identifier or a literal, and its
 * children, and nothing a printer decides, such as a quote, a line break or a separator.
 */
function treeOf(node: ts.Node, checker: ts.TypeChecker, importPath = false): string {
  const children: string[] = [];
  ts.forEachChild(node, (child) => {
    if (KIND_NAMES.get(child.kind)?.startsWith('JSDoc')) return;
    // A type parameter's constraint and its default are children alike; which is which is the
    // slot.
    const slot =
      ts.isTypeParameterDeclaration(node) && child === node.constraint
        ? 'constraint:'
        : ts.isTypeParameterDeclaration(node) && child === node.default
          ? 'default:'
          : '';
    children.push(
      slot +
        treeOf(
          child,
          checker,
          importPath || (ts.isImportTypeNode(node) && child === node.argument),
        ),
    );
  });
  // Every node that carries text: names, literals, and the parts of a template, such as a
  // template literal type's `a-` in `a-${string}`. A source file is not a declaration's part.
  const own = (node as { text?: unknown }).text;
  // The compiler can spell an inferred import with an absolute path. Its checkout is not a type.
  const prefix = `${slashPath(root)}/`;
  const path = importPath && typeof own === 'string' ? slashPath(own) : undefined;
  const value = path?.startsWith(prefix) ? path.slice(prefix.length) : own;
  const text = typeof value === 'string' && !ts.isSourceFile(node) ? JSON.stringify(value) : '';
  // What a node says without a child to say it: `keyof` or `readonly` before a type, `typeof`
  // before an import type, a type-only import, `const` against `let`, a prefix operator.
  const says: string[] = [];
  const targets = [...new Set(referenceDeclarations(node, checker).map(keyOf))].sort();
  if (targets.length) says.push(`ref:${JSON.stringify(targets)}`);
  const scalar = node as unknown as {
    operator?: unknown;
    token?: unknown;
    isTypeOf?: unknown;
    isTypeOnly?: unknown;
    isExportEquals?: unknown;
  };
  if (typeof scalar.operator === 'number') says.push(KIND_NAMES.get(scalar.operator) ?? '');
  // `extends` or `implements` in a heritage clause.
  if (ts.isHeritageClause(node)) says.push(KIND_NAMES.get(node.token) ?? '');
  if (scalar.isExportEquals) says.push('export=');
  if (scalar.isTypeOf) says.push('typeof');
  if (scalar.isTypeOnly) says.push('type');
  if (ts.isVariableDeclarationList(node)) {
    says.push(
      node.flags & ts.NodeFlags.Const ? 'const' : node.flags & ts.NodeFlags.Let ? 'let' : 'var',
    );
  }
  return `${KIND_NAMES.get(node.kind) ?? node.kind}${says.length ? `<${says.join(' ')}>` : ''}${text}${children.length ? `[${children.join(',')}]` : ''}`;
}

/**
 * The kit's contract: each declaration reached, as the tree of what it promises, by key.
 *
 * @param from - The repository to read: its `src/`, and `tsconfig.json` beside it
 * @returns The declarations' trees, sorted by file and name
 */
export function kitContract(from: string): Array<[string, string]> {
  root = resolve(from);
  const kitFile = resolve(root, 'src/todos/kit.ts');
  const config = ts.getParsedCommandLineOfConfigFile(
    resolve(root, 'tsconfig.json'),
    {},
    { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} },
  );
  const program = ts.createProgram([kitFile], { ...config!.options, noEmit: true });
  const checker = program.getTypeChecker();
  const kit = program.getSourceFile(kitFile)!;

  const seen = new Set<ts.Node>();
  const queue: ts.Node[] = [];
  for (const statement of kit.statements) {
    if (ts.isImportDeclaration(statement)) continue;
    if (ts.isVariableStatement(statement)) {
      // The version is what the contract is recorded under, not part of it.
      queue.push(
        ...statement.declarationList.declarations.filter(
          (each) => each.name.getText() !== 'KIT_VERSION',
        ),
      );
    } else queue.push(statement);
  }
  const trees = new Map<string, Array<{ pos: number; text: string }>>();
  while (queue.length) {
    const node = queue.shift()!;
    if (seen.has(node)) continue;
    seen.add(node);
    if (overloadBody(node, checker) || OUT_OF_CONTRACT.has(keyOf(node as ts.Declaration))) continue;
    const key = keyOf(node as ts.Declaration);
    trees.set(key, [
      ...(trees.get(key) ?? []),
      { pos: node.pos, text: treeOf(signatureOf(node, checker), checker) },
    ]);
    queue.push(...reachedFrom(node, program));
  }
  return [...trees]
    .map(([key, signatures]): [string, string] => [
      key,
      signatures
        .sort((a, b) => a.pos - b.pos)
        .map(({ text }) => text)
        .join('\n'),
    ])
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

/**
 * The kit's contract, hashed.
 *
 * @param from - The repository to read
 * @returns The first 16 hex digits of its SHA-256
 */
export function kitShape(from: string): string {
  const text = kitContract(from)
    .map(([key, body]) => `${key}\n${body}`)
    .join('\n\n');
  return createHash('sha256').update(text).digest('hex').slice(0, 16);
}
