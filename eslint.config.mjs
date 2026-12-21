import { FlatCompat } from '@eslint/eslintrc';
import tsPlugin from '@typescript-eslint/eslint-plugin';
import tsParser from '@typescript-eslint/parser';
import prettierPlugin from 'eslint-plugin-prettier';
import { importX } from 'eslint-plugin-import-x';
import { createTypeScriptImportResolver } from 'eslint-import-resolver-typescript';
import prettierConfig from 'eslint-config-prettier';
import ts from 'typescript';

const compat = new FlatCompat();

// Sibling imports (`./x`) come before parent imports (`../x`), each alphabetized. Since
// eslint-plugin-import-x 4.18 `alphabetize` compares `../x` and `./x` as whole strings and
// wants parents first, so the pathGroup ranks every parent import just after the sibling
// group, which keeps the convention the source already follows.
const PARENT_AFTER_SIBLING = [
  {
    pattern: '{../,../../,../../../,../../../../,../../../../../}**',
    group: 'sibling',
    position: 'after',
  },
];

// The card's one funnel for wall clocks and calendar days (backlog item 900, #1496): every local
// field of a `Date` is read and built through `src/utils/zone.ts`, so the card can draw in Home
// Assistant's server time zone from a browser in another. A reading anywhere else would read the
// browser's zone, and only for the few users whose profile asks for the server's, only near
// midnight, which no test written for the default path would see. So this rule finds them by
// type rather than by spelling: a local getter, setter or `toLocale*String` on anything typed
// `Date`, the local constructor or a string parse through anything typed `DateConstructor`, and an
// `Intl.DateTimeFormat` built without a zone. `zone.ts`, `zone-loader.ts` and `src/zone/` are the
// funnel and are not linted by it. A deliberate exception elsewhere takes
// `// eslint-disable-next-line zone/local-time -- zone: <why>`, and `tests/zone-lint.test.ts`
// fails on a disable without that reason.
const LOCAL_MEMBERS = new Set([
  'getFullYear',
  'getYear',
  'getMonth',
  'getDate',
  'getDay',
  'getHours',
  'getMinutes',
  'getSeconds',
  'getMilliseconds',
  'getTimezoneOffset',
  'setFullYear',
  'setYear',
  'setMonth',
  'setDate',
  'setHours',
  'setMinutes',
  'setSeconds',
  'setMilliseconds',
  'toDateString',
  'toTimeString',
  'toString',
  'toLocaleString',
  'toLocaleDateString',
  'toLocaleTimeString',
]);

/** Whether a declaration is TypeScript's own, in its `lib` files. */
function inLib(declaration) {
  const file = declaration.getSourceFile();
  return file.hasNoDefaultLib || /[\\/]typescript[\\/]lib[\\/]/.test(file.fileName);
}

/** Whether a type is a string, or a union of strings. */
function isStringy(type) {
  if (type.isUnion?.()) return type.types.some(isStringy);
  return (type.flags & ts.TypeFlags.StringLike) !== 0;
}

const zoneRule = {
  meta: {
    type: 'problem',
    docs: {
      description: "Read and build wall clocks through src/utils/zone.ts, in the card's zone",
    },
    schema: [],
  },
  create(context) {
    const services = context.sourceCode.parserServices;
    const checker = services.program.getTypeChecker();
    const typeOf = (node) => checker.getTypeAtLocation(services.esTreeNodeToTSNodeMap.get(node));
    const report = (node, message) => context.report({ node, message });

    /**
     * Whether `name` on a value of `type` is the lib's own member of `owner` (`Date`,
     * `DateConstructor`, `DateTimeFormatConstructor`): declared there, whatever the value's type
     * is called, so a subclass counts and a class of our own named `Date` does not.
     */
    const native = (type, name, owner) => {
      const types = type.isUnion?.() ? type.types : [checker.getNonNullableType(type)];
      return types.some((each) => {
        const property = checker.getPropertyOfType(checker.getApparentType(each), name);
        return !!property?.declarations?.some(
          (declaration) => inLib(declaration) && declaration.parent?.name?.text === owner,
        );
      });
    };

    /** Whether a value is the lib's constructor of `owner`, however it is reached. */
    const isConstructor = (node, owner) => {
      const symbol = typeOf(node).getSymbol?.();
      return !!symbol?.declarations?.some(
        (declaration) => inLib(declaration) && declaration.name?.text === owner,
      );
    };

    /** A member's name: written, or a constant key the checker knows the value of. */
    const memberName = (node) => {
      if (!node.computed && node.property.type === 'Identifier') return node.property.name;
      const key = typeOf(node.property);
      return key.isStringLiteral?.() ? key.value : undefined;
    };

    const checkConstruction = (node) => {
      if (!isConstructor(node.callee, 'DateConstructor')) return;
      if (node.type === 'CallExpression') {
        report(node, "Date() reads the browser's zone. Use a Date instant and src/utils/zone.ts.");
      } else if (node.arguments.length > 1) {
        report(node, "new Date(y, m, …) builds in the browser's zone. Use Zone.at(y, m, …).");
      } else if (node.arguments.length === 1 && isStringy(typeOf(node.arguments[0]))) {
        report(
          node,
          "new Date(string) reads a wall time with no zone in the browser's zone. Use Zone.parse(string).",
        );
      }
    };

    /** Whether a formatter's options name a zone: a defined `timeZone`, or `Zone.intl(…)`. */
    const zoned = (options) => {
      if (!options) return false;
      if (
        options.type === 'CallExpression' &&
        ((options.callee.type === 'MemberExpression' && memberName(options.callee) === 'intl') ||
          (options.callee.type === 'Identifier' && options.callee.name === 'intl'))
      ) {
        return true;
      }
      const type = typeOf(options);
      const property = checker.getPropertyOfType(type, 'timeZone');
      if (!property) return false;
      const value = checker.getTypeOfSymbolAtLocation(
        property,
        services.esTreeNodeToTSNodeMap.get(options),
      );
      const parts = value.isUnion?.() ? value.types : [value];
      return parts.every(
        (part) => (part.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Void)) === 0,
      );
    };

    const checkFormat = (node) => {
      if (!isConstructor(node.callee, 'DateTimeFormatConstructor')) return;
      // Asking which zone the browser runs in reads no wall clock.
      const parent = node.parent;
      if (parent?.type === 'MemberExpression' && memberName(parent) === 'resolvedOptions') return;
      if (!zoned(node.arguments[1])) {
        report(
          node,
          "Intl.DateTimeFormat without a timeZone reads the browser's zone. Build its options with Zone.intl(options), or name a timeZone.",
        );
      }
    };

    /** A member read off a value: a local field of a `Date`, or `Date.parse`. */
    const checkMember = (node, objectType, name) => {
      if (LOCAL_MEMBERS.has(name) && native(objectType, name, 'Date')) {
        report(node, `Date.${name} reads or sets the browser's zone. Use src/utils/zone.ts.`);
      } else if (name === 'parse' && native(objectType, name, 'DateConstructor')) {
        report(node, "Date.parse reads a wall time in the browser's zone. Use Zone.parse(string).");
      }
    };

    return {
      MemberExpression(node) {
        const name = memberName(node);
        if (name !== undefined) checkMember(node, typeOf(node.object), name);
      },
      VariableDeclarator(node) {
        if (node.id.type !== 'ObjectPattern' || !node.init) return;
        const type = typeOf(node.init);
        for (const property of node.id.properties) {
          if (property.type !== 'Property') continue;
          const name =
            property.key.type === 'Identifier' && !property.computed
              ? property.key.name
              : property.key.value;
          if (typeof name === 'string') checkMember(property, type, name);
        }
      },
      NewExpression(node) {
        checkConstruction(node);
        checkFormat(node);
      },
      CallExpression(node) {
        checkConstruction(node);
        checkFormat(node);
      },
    };
  },
};

/**
 * Files still reading the browser's zone directly, each until the change that routes it through
 * `src/utils/zone.ts`. The list only shrinks, and it is empty before the card honors Home
 * Assistant's server zone (`SERVER_ZONE` in `src/utils/zone-loader.ts`): `tests/zone-lint.test.ts`
 * fails otherwise.
 */
export const ZONE_PENDING = [
  'src/calendar-card-pro.ts',
  'src/config/config.ts',
  'src/config/view.ts',
  'src/interaction/add-event.ts',
  'src/interaction/day-actions.ts',
  'src/interaction/event-times.ts',
  'src/interaction/grid-draft.ts',
  'src/interaction/grid-move.ts',
  'src/interaction/popover-model.ts',
  'src/interaction/rrule.ts',
  'src/rendering/editor/calendar-days.ts',
  'src/rendering/editor/quick-setup.ts',
  'src/rendering/editor/split-review.ts',
  'src/rendering/event-popover.ts',
  'src/rendering/grid-accessibility.ts',
  'src/rendering/grid.ts',
  'src/rendering/leaves.ts',
  'src/rendering/month.ts',
  'src/rendering/presentation.ts',
  'src/rendering/render.ts',
  'src/todos/add-row.ts',
  'src/todos/add.ts',
  'src/todos/calendar.ts',
  'src/todos/due.ts',
  'src/todos/model.ts',
  'src/todos/move.ts',
  'src/todos/popover.ts',
  'src/todos/project.ts',
  'src/todos/search.ts',
  'src/todos/store.ts',
  'src/todos/text.ts',
  'src/todos/today.ts',
  'src/todos/view.ts',
  'src/todos/writes.ts',
  'src/utils/events.ts',
  'src/utils/format.ts',
  'src/utils/grid.ts',
  'src/utils/helpers.ts',
  'src/utils/live-calendars.ts',
  'src/utils/month-day.ts',
  'src/utils/month-layout.ts',
  'src/utils/paging.ts',
  'src/utils/search.ts',
  'src/utils/start-date.ts',
  'src/utils/start-window.ts',
  'src/utils/weather.ts',
  'src/utils/week.ts',
];

export default [
  {
    // Tests are linted with the same rules as src. They are devDependency-only and
    // never enter the bundle (rollup follows the import graph from src/calendar-card-pro.ts),
    // but they import from src, so they benefit from the same type-aware checks.
    files: ['src/**/*.ts', 'tests/**/*.ts'],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        ecmaVersion: 2021,
        sourceType: 'module',
        project: './tsconfig.json',
        tsconfigRootDir: import.meta.dirname,
      },
    },
    plugins: {
      '@typescript-eslint': tsPlugin,
      prettier: prettierPlugin,
      'import-x': importX,
    },
    rules: {
      ...tsPlugin.configs.recommended.rules,
      ...prettierConfig.rules,
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/explicit-function-return-type': 'off',
      'import-x/order': [
        'warn',
        {
          groups: ['builtin', 'external', 'internal', ['sibling', 'parent'], 'index', 'unknown'],
          'newlines-between': 'always',
          alphabetize: { order: 'asc', caseInsensitive: true },
          pathGroups: PARENT_AFTER_SIBLING,
          distinctGroup: false,
        },
      ],
      'prettier/prettier': ['error'],
      'sort-imports': [
        'error',
        {
          ignoreCase: false,
          ignoreDeclarationSort: true,
          ignoreMemberSort: false,
          memberSyntaxSortOrder: ['none', 'all', 'multiple', 'single'],
          allowSeparatedGroups: true,
        },
      ],
    },
    settings: {
      'import-x/resolver-next': [
        createTypeScriptImportResolver({
          project: './tsconfig.json',
          alwaysTryTypes: true,
        }),
      ],
    },
  },
  {
    // The rendering layer must not turn config values into JS numbers.
    //
    // `day_spacing` and `day_font_size` are documented as CSS length *strings*. They were
    // honored raw where passed straight to a custom property, but every *derived* length
    // went through `parseFloat(...) + 'px'`, which silently discards the author's unit:
    // `day_spacing: 2em` drew its separators at 2px, and `calc()` parsed to `NaN` and
    // emitted the literal string `NaNpx`. Both defect sites lived in this directory
    // (`render.ts` twice, `styles.ts` once) and both shipped in v3.6.0, surviving twelve
    // review passes — every default is a px value, so the bug and the tests agreed.
    //
    // Nothing mechanical prevented a new derived-length site from reintroducing it, hence
    // this rule. Scale lengths with `ViewConfig.scaleLength`, which keeps the unit and
    // defers `calc()`/`var()` to the browser; coerce editor form input with
    // `Config.toValidNumber`. Genuine counts belong in the config or utils layer, which is
    // why this is scoped to `src/rendering/` and not to `src/`.
    files: ['src/rendering/**/*.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'CallExpression[callee.name=/^parse(Float|Int)$/]',
          message:
            'Do not parse config values into numbers in the rendering layer — it discards CSS units (v3.6.0 drew `2em` separators at 2px, and `calc()` became `NaNpx`). Scale lengths with ViewConfig.scaleLength(); coerce editor input with Config.toValidNumber().',
        },
        {
          selector:
            "CallExpression[callee.object.name='Number'][callee.property.name=/^parse(Float|Int)$/]",
          message:
            'Do not parse config values into numbers in the rendering layer — it discards CSS units (v3.6.0 drew `2em` separators at 2px, and `calc()` became `NaNpx`). Scale lengths with ViewConfig.scaleLength(); coerce editor input with Config.toValidNumber().',
        },
      ],
    },
  },
  {
    // These six files import every parent before any sibling, the reverse of the convention
    // above. The pathGroup ranks siblings just after the parent group, so alphabetize still
    // checks them, externals included, without moving an import.
    files: [
      'src/rendering/editor/schemas/{actions,content,day-header,entity,events}.ts',
      'src/rendering/editor/views/quick-setup.ts',
    ],
    rules: {
      'import-x/order': [
        'warn',
        {
          groups: ['builtin', 'external', 'internal', ['sibling', 'parent'], 'index', 'unknown'],
          'newlines-between': 'always',
          alphabetize: { order: 'asc', caseInsensitive: true },
          pathGroups: [{ pattern: './**', group: 'parent', position: 'after' }],
          distinctGroup: false,
        },
      ],
    },
  },
  {
    // These eight files mix parents and siblings, so no single alphabetical order accepts
    // them. Group order and blank lines between groups are still checked; the order within
    // the relative group, and among the externals, is not.
    files: [
      'src/rendering/editor/schemas/{card,separators}.ts',
      'tests/{accent-bar,editor-audit,editor-language-files,event-gap,todos-bundle,view-scope-inert}.test.ts',
    ],
    rules: {
      'import-x/order': [
        'warn',
        {
          groups: ['builtin', 'external', 'internal', ['sibling', 'parent'], 'index', 'unknown'],
          'newlines-between': 'always',
        },
      ],
    },
  },
  {
    // The time-zone funnel; see `zoneRule` above.
    files: ['src/**/*.ts'],
    ignores: ['src/utils/zone.ts', 'src/utils/zone-loader.ts', 'src/zone/**', ...ZONE_PENDING],
    plugins: { zone: { rules: { 'local-time': zoneRule } } },
    rules: { 'zone/local-time': 'error' },
  },
  {
    // The build/CI tooling. These are plain Node ESM, not TypeScript, so they get the
    // default parser and none of the type-aware rules — but they do gate every PR, and
    // a bug here is invisible to `tsc` and to the test suite. Y22 shipped from this
    // layer. Formatting is enforced for the same reason it is in src: three of these
    // files had drifted out of prettier style while nothing was watching.
    //
    // Only core rules that need no `globals` declaration are enabled, so `no-undef` is
    // deliberately absent — these files legitimately use Node globals, and declaring
    // them would mean depending on a package that is not a direct devDependency.
    files: ['scripts/**/*.mjs'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
    },
    plugins: {
      prettier: prettierPlugin,
      'import-x': importX,
    },
    rules: {
      ...prettierConfig.rules,
      'prettier/prettier': ['error'],
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'no-dupe-keys': 'error',
      'no-dupe-args': 'error',
      'no-unreachable': 'error',
      'no-constant-condition': 'error',
      'no-self-compare': 'error',
      'import-x/order': [
        'warn',
        {
          groups: ['builtin', 'external', 'internal', ['sibling', 'parent'], 'index', 'unknown'],
          'newlines-between': 'always',
          alphabetize: { order: 'asc', caseInsensitive: true },
          pathGroups: PARENT_AFTER_SIBLING,
          distinctGroup: false,
        },
      ],
    },
  },
];
