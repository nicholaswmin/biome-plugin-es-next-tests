# Biome Node Test Plugin

This package checks Node test conventions from the [es.next Testing guide][guide].
[README.md](README.md) describes usage and matching limits.
Use the existing implementation and [Biome's JavaScript plugin docs][plugins] for
structure and idioms; use authoritative Biome and Node docs for API behavior.

## Follow the working principles

- Understand the relevant flows before designing changes.
  Read the affected source, tests, and docs in full.
- Keep code and tests uniform, symmetric, and consistent.
  Preserve the surrounding patterns, ordering, and rhythm.
- Adjust existing paths before adding structures or parallel flows.
  Extend shared mechanics only when the affected rules actually reuse them.
- Keep the requested scope small. Avoid unrequested features, needless
  complexity, speculative fallbacks, and guards for implausible cases.
- Rewrite affected sections when their responsibility or behavior changes.
  Remove structures made obsolete by those changes instead of piling on patches.
- Establish test precedent for the operation being changed.
  Put new cases in its existing context and remove stale or redundant cases.
- Double-check findings for correctness and relevance before reporting them.
  Distinguish an incorrect diagnostic from a documented matching limit.
- Stop for clarification when requirements conflict or remain ambiguous.

## Preserve the existing patterns

These established patterns have concrete uses in this package.

| Pattern | Existing use |
|:--------|:-------------|
| Kind queries | Each rule's `defineRule` queries syntax kinds; its `run` decides and reports |
| Registry | `biome-manifest.json` explicitly maps rule names to rule files and lists the preset |
| Separation of concerns | The manifest assembles the plugin; utilities recognize APIs; rules decide and report violations |
| Table-driven tests | Rule files use `RuleTester.run()` with declarative `valid` and `invalid` arrays |
| Test fixtures and hooks | Ordinary Node tests prepare shared fixtures with `t.beforeEach` and assert with `t.assert` |
| Per-call state | Mutable rule state is created inside `run()` |

The parallel source, test, and documentation trees are a project convention.
The `RuleTester` in `tests/utils/biome.js` is another; it mirrors ESLint's API,
lints each case with the Biome CLI, and registers the cases with `node:test`.

## Keep source, tests, and docs aligned

Use the same rule name and filename stem across all three trees.
The existing `useTodoReason` rule illustrates the layout:

```text
biome-manifest.json                  # rule registry and recommended preset
src/
├── util.js                          # shared binding and callback recognition
└── rules/
    └── useTodoReason.js             # one exported rule and its query
tests/
├── plugin.test.js                   # manifest and consumer configuration
├── util.test.js                     # shared recognition
├── rules/
│   └── useTodoReason.test.js        # rule cases and diagnostic expectations
└── utils/
    └── biome.js                     # Linter and RuleTester over the Biome CLI
docs/
└── rules/
    └── useTodoReason.md             # behavior, examples, and matching limits
```

- Keep the separate trees; other rules follow the same filename relationship.
- Keep registration and presets in `biome-manifest.json`.
  Do not introduce another rule manifest or discovery mechanism.
- Keep shared recognition in `src/util.js` and violation predicates in rules.
  Preserve this separation when correcting existing flows.
- Keep package behavior tests in `tests/plugin.test.js` and shared mechanic
  tests in `tests/util.test.js`.

## Preserve rule and configuration contracts

Follow the [JavaScript plugin][plugins] and [package manifest][manifest] APIs.

- Use plain ESM `.js` and the declared Biome peer, with no build step.
  Biome runs the rule files, so they import only `@biomejs/runtime/plugin`
  and `src/util.js`; the tests use Node built-ins.
- Export one rule per rule file with `defineRule`, named like the file.
- Name rules `no<Concept>` or `use<Concept>`, as Biome names its own rules.
- Keep diagnostic text in the rule; report with `registerDiagnostic` at
  `error` severity and the smallest useful node.
- Plugins take no options. The current rules provide diagnostics without fixes.
- Resolve bindings and callback ownership through Biome's semantic model,
  queried with `{ semantic: true }`. Respect shadowing and distinguish
  TestContext from SuiteContext. Do not parse the source again or replace
  API identity with name matching.
- Node handles have no identity; compare them with `same` from `src/util.js`.
- Parentheses are transparent, as in ESLint; unwrap nodes with `bare` and
  read call arguments with `argumentsOf`.
- Keep mutable analysis state local to a call or resolution.
  Keep each rule independent of other rules being enabled.
- List recommended rules in `presets.recommended`.
  Consumers select file scope through the plugin's `includes`.
- Keep rule documentation in `docs/rules/`.
  Preserve each guideline's meaning, force, conditions, and exceptions.
- Add no new rules, options, fixes, dependencies, or frameworks without an
  agreed requirement. General formatting and browser checks remain outside scope.

## Extend the existing test cases

Follow the existing `RuleTester` format and neighboring case structure.

- Keep one `RuleTester` instance and one `run()` call in each rule test file.
- Keep inputs small and expected diagnostics explicit. Invalid cases assert
  messages, exact diagnostic counts, and start and end locations.
- Preserve accepted behavior, exceptions, and unrelated non-matching inputs.
  Place regression cases next to the operation or form they exercise.
- Reorder or rewrite cases when needed to keep the suite coherent.
  Do not accumulate duplicate cases or introduce a test-count quota.
- Use ordinary `node:test` tests for package integration and shared mechanics.
  Keep shared fixtures on `t`, use its assertions, and await nested tests.
- Keep the Biome CLI adapter in `tests/utils/biome.js`.
  Do not add an assertion wrapper or another test runner.

## Verify behavior through public APIs

`RuleTester` parses and lints its input snippets; it does not execute their
test bodies. A passing fixture is not proof that a Node API behaves as assumed.

- Verify relevant [Node API behavior][node] with isolated runtime probes.
  Keep disposable probes in a task directory under `/tmp/`.
- Check suspected violations against the guide and the rule's matching limits.
  Do not strengthen conventions or guess unresolved runtime behavior.
- Run `npm test` after behavioral changes. The existing command discovers all
  `.test.js` files and sets a per-test timeout.
- The JavaScript plugin API is a developer preview. Recheck node kinds and
  APIs when changing the Biome version.
- Review affected source, tests, and docs together before concluding.

[guide]: https://github.com/nicholaswmin/styleguide#testing
[plugins]: https://biomejs.dev/reference/javascript-plugins/
[manifest]: https://biomejs.dev/guides/publish-packages/
[node]: https://nodejs.org/docs/latest-v24.x/api/test.html
