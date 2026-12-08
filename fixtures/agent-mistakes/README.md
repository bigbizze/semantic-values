# Agent-mistake fixture

This payment flow uses a `UserId` brand and an `AuthorizedPayment` mint. Each example shows what TypeScript accepts and what happens when the payment code runs.

## Run

Build the package tarball as described in the [Next.js fixture setup](../nextjs/README.md#run). From this directory, run:

```sh
npm install
npx tsc -p .
node runtime.ts
```

The type checker verifies each expected compile error with `@ts-expect-error`. The runtime probe prints the outcome and any database writes for each example.

## Results

| Mistake | `tsc` | Runtime |
| --- | --- | --- |
| `shape-copy.ts`: passes a plain object that has the same shape as the mint | error | throws |
| `cast.ts`: casts a valid string to `UserId` | passes | succeeds and writes |
| `weaker-producer.ts`: defines its own `AuthorizedPayment` whose check always succeeds | error | throws |
| `bypass-producer.ts`: calls `AuthorizedPayment.mint` directly, skipping `authorizePayment` | passes | succeeds and writes |
| `duplicate-definition.ts`: defines a looser `PayeeId` and writes with it | passes | succeeds and writes |
| `mismatched-evidence.ts`: uses an approval for payee B to pay payee C | passes | `AuthorizedPayment.confirm` throws |
| `unconfirmed-evidence.ts`: takes a mint and never calls `confirm` | passes | succeeds |
| `direct-db-write.ts`: calls `insert` directly, without the payment operation | passes | succeeds and writes |

`submitPayment` calls `confirm` with the intended payee. An approval for a different payee fails there. A direct call to `AuthorizedPayment.mint` still runs the definition's check. A direct database write skips the payment operation entirely.
