/**
 * The kit's contract as the type checker sees it (backlog item 675): every declaration in
 * `src/todos/kit.ts`, and every declaration of this repository's own that one reaches through a
 * type, written or inferred, printed without comments, bodies, initializers or private members,
 * sorted by file and name, and hashed. The walk stops at the types each side takes from outside
 * (`OUT_OF_CONTRACT`), except for the members a `Pick` or an indexed access takes from one, which
 * are in it alone. Lit's and the standard library's own types are not followed.
 */

import { createHash } from 'node:crypto';
import { relative, resolve } from 'node:path';

import ts from 'typescript';

const ROOT = resolve(__dirname, '../..');
const KIT = resolve(ROOT, 'src/todos/kit.ts');

/**
 * Types each bundle takes from outside rather than from the other: the configuration as the user
 * writes it, and Home Assistant's own objects. Each side already copes with members it does not
 * know, so a new option is no mismatch, and the walk stops at them rather than raise the kit for
 * every option (backlog item 675). What the card makes of them, such as `ResolvedTodoList`'s own
 * members or `CalendarEventData`, is the card's and stays in the contract.
 */
export const OUT_OF_CONTRACT: ReadonlySet<string> = new Set([
  // The card's YAML: the whole card, a calendar's entry, the `todos:` block, a list's entry, and a
  // visibility condition as written.
  'src/config/types.ts#Config',
  'src/config/types.ts#EntityConfig',
  'src/config/types.ts#TodosConfig',
  'src/config/types.ts#TodoListConfig',
  'src/utils/visibility.ts#VisibilityCondition',
  // Home Assistant's: its `hass` object, and an event as its calendar sends it.
  'src/config/types.ts#Hass',
  'src/config/types.ts#SourceEvent',
]);

/** Whether a declaration is the repository's own, and so part of the contract. */
function ours(node: ts.Node): boolean {
  const file = node.getSourceFile().fileName;
  return file.startsWith(resolve(ROOT, 'src')) && !file.includes('node_modules');
}

/** The name a declaration is sorted by: its file, then its own name. */
function keyOf(node: ts.Declaration): string {
  const name = ts.getNameOfDeclaration(node);
  const file = relative(ROOT, node.getSourceFile().fileName).split('\\').join('/');
  // A member, reached alone through a `Pick` of a type outside the contract, by its type's name.
  const owner =
    ts.isPropertySignature(node) || ts.isPropertyDeclaration(node)
      ? ts.getNameOfDeclaration(node.parent as ts.Declaration)?.getText()
      : undefined;
  return `${file}#${owner ? `${owner}.` : ''}${name ? name.getText() : ts.SyntaxKind[node.kind]}`;
}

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
      node.type,
      undefined,
    );
  }
  if (ts.isVariableDeclaration(node)) {
    const type = checker.typeToString(
      checker.getTypeAtLocation(node.name),
      undefined,
      ts.TypeFormatFlags.NoTruncation | ts.TypeFormatFlags.UseFullyQualifiedType,
    );
    return f.createTypeAliasDeclaration(
      undefined,
      `typeof ${node.name.getText()}`,
      undefined,
      f.createTypeReferenceNode(type),
    );
  }
  if (ts.isClassDeclaration(node)) {
    const members = node.members
      .filter((member) => !isPrivate(member))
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
            member.type,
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
            member.type,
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
          const type =
            member.type ??
            f.createTypeReferenceNode(
              checker.typeToString(
                checker.getTypeAtLocation(member),
                undefined,
                ts.TypeFormatFlags.NoTruncation,
              ),
            );
          return f.updatePropertyDeclaration(
            member,
            member.modifiers,
            member.name,
            member.questionToken,
            type,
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
        ? `${property.name.getText().replace(/"/g, "'")}: ${jsonShape(property.initializer)}`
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
      if (ours(declaration) && !ts.isTypeLiteralNode(declaration)) found.push(declaration);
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
  for (const part of parts) found.push(...declarationsOfType(part, checker, seen));
  return found;
}

/** Whether a type node names a declaration outside the contract. */
function outsideContract(node: ts.TypeNode, checker: ts.TypeChecker): boolean {
  if (!ts.isTypeReferenceNode(node)) return false;
  const name = ts.isQualifiedName(node.typeName) ? node.typeName.right : node.typeName;
  let symbol = checker.getSymbolAtLocation(name);
  if (symbol && symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
  return (symbol?.declarations ?? []).some(
    (declaration) => ours(declaration) && OUT_OF_CONTRACT.has(keyOf(declaration)),
  );
}

/** The string literals a key type names: `'a'`, or `'a' | 'b'`. */
function literalKeys(node: ts.TypeNode): string[] {
  if (ts.isUnionTypeNode(node)) return node.types.flatMap(literalKeys);
  if (ts.isLiteralTypeNode(node) && ts.isStringLiteral(node.literal)) return [node.literal.text];
  return [];
}

/**
 * The member declarations a `Pick<T, …>` or a `T['…']` takes from a type outside the contract: the
 * contract holds what it picks, whatever the rest of that type does.
 */
function pickedMembers(node: ts.Node, checker: ts.TypeChecker): ts.Declaration[] {
  let from: ts.TypeNode | undefined;
  let keys: ts.TypeNode | undefined;
  if (ts.isIndexedAccessTypeNode(node)) {
    from = node.objectType;
    keys = node.indexType;
  } else if (
    ts.isTypeReferenceNode(node) &&
    node.typeName.getText() === 'Pick' &&
    node.typeArguments?.length === 2
  ) {
    [from, keys] = node.typeArguments;
  }
  if (!from || !keys || !outsideContract(from, checker)) return [];
  const type = checker.getTypeFromTypeNode(from);
  return literalKeys(keys).flatMap((key) =>
    (checker.getPropertyOfType(type, key)?.declarations ?? []).filter(ours),
  );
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
function reachedFrom(node: ts.Node, checker: ts.TypeChecker): ts.Declaration[] {
  const found: ts.Declaration[] = [];
  const visit = (each: ts.Node): void => {
    if (isBody(each)) return;
    if (ts.isClassElement(each) && isPrivate(each)) return;
    // A type only inferred is followed through what the checker infers, as a written one is.
    if ((ts.isPropertyDeclaration(each) || ts.isVariableDeclaration(each)) && !each.type) {
      found.push(...declarationsOfType(checker.getTypeAtLocation(each), checker));
    }
    // Members picked from a type outside the contract are in it, each alone.
    found.push(...pickedMembers(each, checker));
    let name: ts.Node | undefined;
    if (ts.isTypeReferenceNode(each)) name = each.typeName;
    else if (ts.isExpressionWithTypeArguments(each)) name = each.expression;
    else if (ts.isTypeQueryNode(each)) name = each.exprName;
    else if (ts.isImportTypeNode(each)) name = each.qualifier;
    if (name) {
      const right = ts.isQualifiedName(name)
        ? name.right
        : ts.isPropertyAccessExpression(name)
          ? name.name
          : name;
      let symbol = checker.getSymbolAtLocation(right);
      if (symbol && symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
      if (symbol && !(symbol.flags & ts.SymbolFlags.TypeParameter)) {
        for (const declaration of symbol.declarations ?? []) {
          if (ours(declaration)) found.push(declaration);
        }
      }
    }
    ts.forEachChild(each, visit);
  };
  visit(node);
  return found;
}

/**
 * The kit's contract: each declaration reached, printed as it promises, by key.
 *
 * @returns The printed declarations, sorted by file and name
 */
export function kitContract(): Array<[string, string]> {
  const config = ts.getParsedCommandLineOfConfigFile(
    resolve(ROOT, 'tsconfig.json'),
    {},
    { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} },
  );
  const program = ts.createProgram([KIT], { ...config!.options, noEmit: true });
  const checker = program.getTypeChecker();
  const kit = program.getSourceFile(KIT)!;
  const printer = ts.createPrinter({ removeComments: true });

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
  const printed = new Map<string, string[]>();
  while (queue.length) {
    const node = queue.shift()!;
    if (seen.has(node)) continue;
    seen.add(node);
    if (OUT_OF_CONTRACT.has(keyOf(node as ts.Declaration))) continue;
    const text = printer
      .printNode(ts.EmitHint.Unspecified, signatureOf(node, checker), node.getSourceFile())
      // A quote is a style, not a contract.
      .replace(/"([^"'\\\n]*)"/g, "'$1'");
    const key = keyOf(node as ts.Declaration);
    printed.set(key, [...(printed.get(key) ?? []), text]);
    queue.push(...reachedFrom(node, checker));
  }
  return [...printed]
    .map(([key, texts]): [string, string] => [key, texts.sort().join('\n')])
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

/**
 * The kit's contract, hashed.
 *
 * @returns The first 16 hex digits of its SHA-256
 */
export function kitShape(): string {
  const text = kitContract()
    .map(([key, body]) => `${key}\n${body}`)
    .join('\n\n');
  return createHash('sha256').update(text).digest('hex').slice(0, 16);
}
