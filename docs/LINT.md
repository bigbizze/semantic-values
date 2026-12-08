# Lint rules

Types and the runtime check values. They can't check which module made a call. An AI agent that sees only part of a codebase can make mistakes that compile and run without any error:

- It can call the real `mint` directly from the wrong module, and skip the function that was supposed to do the checks first.
- It can write its own, looser definition of a type instead of finding the existing one.
- It can call the database write function directly, instead of going through the operation that checks the business rules.

`semantic-values` ships four rules for [lintai](https://www.npmjs.com/package/@lintai/cli), a linter for TypeScript projects, that report these calls. The rules are in the `lint/` folder of the package. They need `@lintai/cli` and `@lintai/sdk` 0.11.2 or newer. Both are optional; the rest of the package doesn't use them.

## Setup

List the rules in `lintai.toml` at the root of your workspace, and set their options. Each entry is a file path inside the workspace, so point it into `node_modules`:

```toml
[rules]
entries = [
  "node_modules/semantic-values/lint/definitions.ts",
  "node_modules/semantic-values/lint/mint-producers.ts",
  "node_modules/semantic-values/lint/mint-confirmed.ts",
  "node_modules/semantic-values/lint/writes-through-operations.ts",
]

[rule."semantic.definitions"]
options = { definitionGlobs = ["src/domain/**", "src/auth/**"] }

[rule."semantic.mint-producers"]
options = { producerGlobs = ["src/auth/**"] }

[rule."semantic.writes-through-operations"]
options = { writes = [{ file = "src/db/client.ts", name = "insert" }], operationGlobs = ["src/payments/**"] }
```

Then run `npx lintai --workspace-root .`. Leave out any rule you don't want. To report a rule's findings without failing the run, set `severity = "warning"` in that rule's table.

## Rules

| Rule | What it reports | Options |
| --- | --- | --- |
| `semantic.definitions` | A `defineBrand` or `defineMint` call outside the modules that are allowed to define types | `definitionGlobs`: the files that may define types |
| `semantic.mint-producers` | A `mint` call outside the modules that are allowed to produce mints | `producerGlobs`: the files that may call `mint` |
| `semantic.mint-confirmed` | A function that takes a mint as a parameter and never calls `confirm` or `covers` | `exemptGlobs`: files to skip; none by default |
| `semantic.writes-through-operations` | A call to one of your listed write functions from outside the operation modules | `writes`: each write function as `{ file, name }`, or each write method as `{ file, type, member }`; `operationGlobs`: the files that may call them |

`semantic.writes-through-operations` checks each entry in `writes` on its own. If an entry can't be found as an exported function declaration in that file, for example because the function was renamed or moved, the run fails. That way, renaming a write function can't quietly switch the rule off for it. Write functions must be declared with `function`. An exported arrow function, such as `export const insert = () => ...`, also fails the run, because lintai links calls to the arrow function and not to the variable, so the rule couldn't see its callers.

If your code writes through an object, such as an injected `writes.insert(...)`, list the method as `{ file, type, member }`. `type` is an exported interface or class in `file`, and `member` is the method name. The rule then reports calls to that method through any value of that type, when TypeScript resolves the call to the configured declaration. For calls through a concrete class that implements an interface, add a separate entry for the class method. If the type or the member can't be found, the run fails.

`semantic.mint-confirmed` finds mint parameters by their type. A parameter counts if its type is a `Mint`, or if it holds a mint in a union (`p?: Approved`, `Approved | null`), an array, a tuple or an inline object type (`{ approval: Approved }`). A function that only passes a mint on to another function still has to call `confirm` or `covers`, or be in an exempt file.

## What the rules don't catch

- A cast of valid data, such as `'usr_a1' as UserId`. lintai 0.11.2 has no facts about type casts, so no rule can report them yet.
- Calls that TypeScript can't resolve, for example calls through `any`. The rules only see calls that TypeScript links to a declaration.
- Whether the check in a producer is correct. Test the producers.
- Some cases in `semantic.mint-confirmed`, because of the facts lintai 0.11.2 provides:
  - A mint inside a named interface or class type is not checked, because lintai doesn't list the members of those types. Use an inline object type, or pass the mint as its own parameter.
  - A function that takes two mints passes if it calls `confirm` or `covers` once, even if it never checks the second mint.
  - The `confirm` call must be in the function's own body. A call inside a callback, such as `items.map(item => Approved.confirm(p, item))`, belongs to the callback, so the outer function is reported. Move the call out of the callback, or exempt the file.

The [agent-mistake fixture](../fixtures/agent-mistakes) runs each of these mistakes through `tsc`, the runtime and these rules, and records which one catches it.
