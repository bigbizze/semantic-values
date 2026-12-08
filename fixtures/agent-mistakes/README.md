# Agent-mistake fixture

An AI agent that sees only part of a codebase makes predictable mistakes. It copies the shape of a value instead of finding where real values come from, or it calls a function from a module that isn't supposed to call it. This fixture makes each of those mistakes on purpose, and records which check catches it. There are three checks:

- the TypeScript type checker (`tsc`),
- the `semantic-values` 0.3.0 runtime,
- the lintai 0.11.2 rules that ship in `semantic-values/lint`. `lintai.toml` lists them from `node_modules/semantic-values/lint/` and sets their options.

`src/` is a small payment flow. `src/domain` defines the `UserId` brand. `src/auth` is the only module that may produce the `AuthorizedPayment` mint. `src/payments` is the only operation that may write to the database code in `src/db`. Each file in `mistakes/` makes one mistake.

## Run

```sh
npm install
npx tsc -p .
node runtime.ts
npx lintai --workspace-root .
```

`semantic-values` is installed from `../nextjs/vendor/semantic-values.tgz`; `../nextjs/README.md` explains how to build that file. Lines marked `@ts-expect-error` are the mistakes the type checker rejects. If one of them stops being a type error, `tsc` reports that the marker is no longer needed, so the table can't silently go out of date.

## Results

| Mistake | `tsc` | Runtime | lintai |
| --- | --- | --- | --- |
| `shape-copy.ts`: passes a plain object that has the same shape as the mint | error | throws | - |
| `cast.ts`: casts a valid string to `UserId` | passes | succeeds and writes | no rule is possible yet |
| `weaker-producer.ts`: defines its own `AuthorizedPayment` whose check always succeeds | error | throws | definition rule and producer rule |
| `bypass-producer.ts`: calls `AuthorizedPayment.mint` directly, skipping `authorizePayment` | passes | succeeds and writes | producer rule |
| `duplicate-definition.ts`: defines a looser `PayeeId` and writes with it | passes | succeeds and writes | definition rule and write rule |
| `mismatched-evidence.ts`: uses an approval for payee B to pay payee C | passes | `AuthorizedPayment.confirm` throws | - |
| `unconfirmed-evidence.ts`: takes a mint and never calls `confirm` | passes | succeeds | confirm rule |
| `direct-db-write.ts`: calls `insert` directly, without the payment operation | passes | succeeds and writes | write rule |

## Findings

- The type checker only catches a mistake when the wrong value has a different type. It rejects shape copies and values from a second definition, because each definition has its own type. It accepts casts, calls to the real producer from the wrong module, and any code that doesn't use these types at all.
- The runtime catches fake mints: shape copies, and mints from a second definition. Since 0.3.0 brands are plain data, so a cast of valid data succeeds. A cast of invalid data still throws at the first `read` or `encode`. The runtime can't tell that a real value came from the wrong place, so a direct `mint` call, a looser definition and a direct write all succeed.
- lintai catches the mistakes the runtime can't. Each of them is a call to a known function from a module that isn't allowed to make it, and lintai can see which function a call resolves to and where that function is declared.
- An approval for the wrong payee is caught by `AuthorizedPayment.confirm(mint, subject)` in `submitPayment`. The confirm rule reports any function that takes a mint and never calls `confirm` or `covers`, so an operation can't forget that check without a lint error.
- Nothing catches a cast of valid data. lintai 0.11.2 has no facts about type casts, so a rule that forbids casts to brand types needs lintai to add them first. This is the cost of making brands plain data: before 0.3.0, the runtime caught these casts.
