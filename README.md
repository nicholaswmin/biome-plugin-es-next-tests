# biome-plugin-es-next-tests

A Biome plugin for sane unit tests, following [es.next's Node conventions][guide].

- Node 24+; Biome 2.6 [JavaScript plugins][plugins], a developer preview; plain ESM; no build step.

## Quickstart

Install dependencies and establish the test baseline.

```sh
npm ci
npm test
```

## Add a rule

One rule name ties together three files and a manifest entry.

```text
biome-manifest.json                # rule registry and recommended preset
src/
├── util.js                        # shared API recognition
└── rules/<ruleName>.js            # export const <ruleName> = defineRule(...)
tests/
├── plugin.test.js                 # manifest and consumer configuration
├── util.test.js                   # shared recognition
├── rules/<ruleName>.test.js       # valid/invalid cases
└── utils/biome.js                 # Linter and RuleTester over the Biome CLI
docs/rules/<ruleName>.md           # behavior, examples, matching limits
```

- Minimal reference: [source][rule-example], [tests][test-example],
  [docs][doc-example].
- Keep the same name in filenames, the export, `tester.run()`, the manifest, and the doc title.
- Name rules `no<Concept>` or `use<Concept>`, as Biome names its own rules.
- Rules report at `error` severity; listing a rule in `presets.recommended` includes it in the preset.
- Existing rules have no fixes.

### Shared recognition

Reuse these helpers when a rule needs Node API identity or callback ownership.

| Helper | Result |
|:-------|:-------|
| `resolve(model, node)` | `root`, `path`, optional `callback`/`callable`; or `null` |
| `registration(model, call)` | `kind`, `method`, `variant`, `options`, `callback`; or `null` |
| `enclosing(model, node)` | `'context'`, `'suite-context'`, or `null` |
| `property(object, key)` | Value node; `null` if absent; `undefined` if unresolved |
| `argumentsOf(call)` | Call arguments, without parentheses |
| `bare(node)` | Node without parentheses |
| `string(node)` | String literal value; or `undefined` |
| `same(first, second)` | Whether two node handles are the same node |

```js
// Inside noProcessExit's run(node, { model })
const api = resolve(model, node.callee)

if (api?.root === 'process' && api.path.join('.') === 'exit')
  registerDiagnostic(bare(node.callee), 'error',
    'Let the test runner exit after cleanup.')
```

- Shared recognition stays in `src/util.js`; rule-specific predicates stay in rules.
- Mutable rule state belongs inside `run()`; module scope is shared across calls.
- Node handles have no identity; compare nodes with `same`.
- Parentheses are transparent, as in ESLint; unwrap nodes with `bare`.
- Recognition covers ESM imports, immutable aliases, and inline callbacks.
- Dynamic members, mutable aliases, wrappers, and named callbacks remain unresolved.
- Put matching limits and the enforced guideline in the rule's docs.

### Register

Add the rule to `biome-manifest.json`, and to the preset to recommend it.

```diff
     "rules": [{
+      "<ruleName>": "./src/rules/<ruleName>.js",
       // ... existing rules
     }],
     "presets": {
       "recommended": [
+        "<ruleName>",
         // ... existing rules
```

### Test

Use one `RuleTester.run()` call with explicit messages and source spans.

```js
import { RuleTester } from '../utils/biome.js'

const rule = new URL('../../src/rules/<ruleName>.js', import.meta.url)
const message = '<message>'
const tester = new RuleTester()

tester.run('<ruleName>', rule, {
  valid: ['<valid-code>'],
  invalid: [{
    code: '<invalid-code>',
    errors: [{
      message,
      line: <line>, column: <column>,
      endLine: <end-line>, endColumn: <end-column>
    }]
  }]
})
```

- Cover the violation, accepted forms, and unrelated non-matching inputs.
- Put regression cases beside the form they exercise; rewrite stale cases.
- Verify Node API assumptions separately: RuleTester does not execute snippets.

## Verify

Run one rule's cases, then run the package suite.

```sh
node --test --test-timeout=5000 tests/rules/<ruleName>.test.js
npm test
```

- `tests/plugin.test.js` checks manifest completeness and matching test/doc files.
- Recognition cases go in `tests/util.test.js`.

## Existing rules

Use these as references for the behavior nearest to the new rule.

| Rule | Checks |
|:-----|:-------|
| [noProcessExit](docs/rules/noProcessExit.md) | Forced shutdown |
| [noUnhandledRejectionHandler](docs/rules/noUnhandledRejectionHandler.md) | Custom rejection handlers |
| [useContextAssert](docs/rules/useContextAssert.md) | Imported assertions inside tests and hooks |
| [noContextPassing](docs/rules/noContextPassing.md) | Context passed directly to calls |
| [useTodoReason](docs/rules/useTodoReason.md) | Active todo markings without reasons |

## Consumer configuration

The recommended preset enables its rules as errors; consumers own file scope.

```json
{
  "plugins": [{
    "path": "biome-plugin-es-next-tests/presets/recommended",
    "includes": ["**/*.test.js", "**/test/utils/setup.js"]
  }]
}
```

- Select actual setup paths, or enable individual rules as `biome-plugin-es-next-tests/<ruleName>`.
- General JavaScript formatting and browser checks remain outside this plugin.

[guide]: https://github.com/nicholaswmin/styleguide#testing
[plugins]: https://biomejs.dev/reference/javascript-plugins/
[rule-example]: src/rules/noProcessExit.js
[test-example]: tests/rules/noProcessExit.test.js
[doc-example]: docs/rules/noProcessExit.md
