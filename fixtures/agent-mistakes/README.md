# Agent-mistake fixture

This fixture checks which layer catches each mistake that an agent with partial context can make. The layers are the type checker (`tsc`), the `semantic-values` 0.2.0 runtime, and lintai 0.11.2 rules.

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
| `cast.ts`: casts a string to `UserId` | passes | throws on the first `read` | no rule possible |
| `weaker-producer.ts`: defines its own `AuthorizedPayment` that always succeeds | error | throws | definition rule and producer rule |
| `bypass-producer.ts`: calls `AuthorizedPayment.establish` directly, without `authorizePayment` | passes | succeeds and writes | producer rule |
| `duplicate-definition.ts`: defines a looser `PayeeId` and writes with it | passes | succeeds and writes | definition rule and write rule |
| `mismatched-evidence.ts`: uses evidence for payee B to pay payee C | passes | the operation's subject check throws | - |
| `direct-db-write.ts`: calls `insert` without the operation | passes | succeeds and writes | write rule |

## Findings

- The type checker catches a mistake only when the wrong value has a different type. It rejects shape copies and values from a second definition, because each definition has its own identity. It accepts casts, calls to the real producer from the wrong module, and any code that does not use these types at all.
- The runtime catches every forged value: casts, shape copies and values from a second definition. It cannot catch a real value that came from the wrong place. A direct `establish` call, a looser definition and a direct write all succeed.
- lintai catches the mistakes the runtime cannot, because each of them is a call to a known declaration from a module that is not allowed to make it. The three rules in `lintai-rules/` match on `call_declaration`, `declaration_member` and `declaration_origin`.
- Mismatched evidence is caught only because `submitPayment` compares the evidence subject with its arguments. No layer does this for you. The library should bind evidence to its subject so that an operation cannot forget this check.
- No layer catches a cast at the cast. lintai 0.11.2 has no fact for type assertions, so a "no casts to semantic types" rule needs a new extractor fact. Until then the runtime catches the cast later, at the first `read` or `encode`.
