# Agent-mistake fixture

This fixture checks which layer catches each mistake that an agent with partial context can make. The layers are the type checker (`tsc`), the `semantic-values` 0.3.0 runtime, and the lintai 0.11.2 rules that ship in `semantic-values/lint`. `lintai.toml` lists the rules from `node_modules/semantic-values/lint/` and sets their options.

`src/` is a small payment flow. `src/domain` defines `UserId`. `src/auth` is the only producer of `AuthorizedPayment` evidence. `src/payments` is the only operation that writes to `src/db`. Each file in `mistakes/` makes one mistake.

## Run

```sh
npm install
npx tsc -p .
node runtime.ts
npx lintai --workspace-root .
```

`semantic-values` installs from `../nextjs/vendor/semantic-values.tgz`. See `../nextjs/README.md` for how to build it. The `@ts-expect-error` lines mark the mistakes that the type checker rejects. If one of those lines stops being a type error, `tsc` reports the directive as unused.

## Results

| Mistake | `tsc` | Runtime | lintai |
| --- | --- | --- | --- |
| `shape-copy.ts`: passes a plain object with the evidence shape | error | throws | - |
| `cast.ts`: casts a valid string to `UserId` | passes | succeeds and writes | no rule possible |
| `weaker-producer.ts`: defines its own `AuthorizedPayment` that always succeeds | error | throws | definition rule and producer rule |
| `bypass-producer.ts`: calls `AuthorizedPayment.establish` directly, without `authorizePayment` | passes | succeeds and writes | producer rule |
| `duplicate-definition.ts`: defines a looser `PayeeId` and writes with it | passes | succeeds and writes | definition rule and write rule |
| `mismatched-evidence.ts`: uses evidence for payee B to pay payee C | passes | `AuthorizedPayment.confirm` throws | - |
| `unconfirmed-evidence.ts`: takes evidence and never calls `confirm` | passes | succeeds | confirm rule |
| `direct-db-write.ts`: calls `insert` without the operation | passes | succeeds and writes | write rule |

## Findings

- The type checker catches a mistake only when the wrong value has a different type. It rejects shape copies and values from a second definition, because each definition has its own identity. It accepts casts, calls to the real producer from the wrong module, and any code that does not use these types at all.
- The runtime catches forged evidence: shape copies and evidence from a second definition. Since 0.3.0, data values are plain data, so a cast of valid data succeeds. A cast of invalid data still throws at the first `read` or `encode`. The runtime cannot catch a real value that came from the wrong place. A direct `establish` call, a looser definition and a direct write all succeed.
- lintai catches the mistakes the runtime cannot, because each of them is a call to a known declaration from a module that is not allowed to make it. The rules match on `call_declaration`, `declaration_member` and `declaration_origin`.
- Mismatched evidence is caught by `AuthorizedPayment.confirm(evidence, subject)` in `submitPayment`. The confirm rule reports a function that takes evidence and never calls `confirm` or `covers`, so an operation cannot forget it silently.
- No layer catches a cast of valid data. lintai 0.11.2 has no fact for type assertions, so a "no casts to semantic types" rule needs a new extractor fact. This is the cost of making data values plain: before 0.3.0 the runtime caught it.
