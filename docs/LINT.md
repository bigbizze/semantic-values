# Lint rules

Types and the runtime check values. They cannot check which module made a call. An agent that sees only part of a codebase can call the real producer from the wrong place, define a second, looser version of a type, or write to the database without going through the operation that checks the rules. Each of those compiles and runs.

`semantic-values` ships four [lintai](https://www.npmjs.com/package/@lintai/cli) rules in `lint/` that report these calls. They need `@lintai/cli` and `@lintai/sdk` 0.11.2 or newer. Both are optional; the rest of the package does not use them.

## Setup

List the rules in `lintai.toml` at the workspace root and set their options. Entries are file paths inside the workspace, so point them into `node_modules`:

```toml
[rules]
entries = [
  "node_modules/semantic-values/lint/definitions.ts",
  "node_modules/semantic-values/lint/evidence-producers.ts",
  "node_modules/semantic-values/lint/evidence-confirmed.ts",
  "node_modules/semantic-values/lint/writes-through-operations.ts",
]

[rule."semantic.definitions"]
options = { definitionGlobs = ["src/domain/**", "src/auth/**"] }

[rule."semantic.evidence-producers"]
options = { producerGlobs = ["src/auth/**"] }

[rule."semantic.writes-through-operations"]
options = { writes = [{ file = "src/db/client.ts", name = "insert" }], operationGlobs = ["src/payments/**"] }
```

Then run `npx lintai --workspace-root .`. Leave out any rule you don't want. Set `severity = "warning"` in a rule's table to report without failing.

## Rules

| Rule | Reports | Options |
| --- | --- | --- |
| `semantic.definitions` | a `defineSemantic` call outside the definition modules | `definitionGlobs`: files that may define types |
| `semantic.evidence-producers` | an `establish` call outside the producer modules | `producerGlobs`: files that may produce evidence |
| `semantic.evidence-confirmed` | a function with an evidence parameter that never calls `confirm` or `covers` | `exemptGlobs`: files to skip, default none |
| `semantic.writes-through-operations` | a call to a listed write function outside the operation modules | `writes`: `{ file, name }` of each write function; `operationGlobs`: files that may call them |

`semantic.writes-through-operations` fails with a premise error when no listed write function is found, so a renamed function or a moved file does not turn the rule off silently.

`semantic.evidence-confirmed` finds evidence parameters by type: any parameter whose type is a `kind: 'process'` value. A function that only passes evidence on to another function still has to call `confirm` or `covers`, or be in an exempt file.

## What the rules do not catch

- Casts of valid data, such as `'usr_a1' as UserId`. lintai 0.11.2 has no fact for type assertions, so no rule can report them yet.
- Calls the type checker cannot resolve, for example through `any`. The rules match resolved declarations only.
- Whether a producer's check is correct. Test the producers.

The [agent-mistake fixture](../fixtures/agent-mistakes) runs each mistake through `tsc`, the runtime and these rules.
