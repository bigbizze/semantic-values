# API reference

Import the runtime API from `semantic-values`. There is no separate Zod adapter entry point.

## `defineBrand(identity, { schema })`

Creates a brand definition with `create`, `codec`, `read`, `encode` and `is`. The definition object is frozen. Mints use the separate construction contract described in [Mints](#mints).

- `identity`: a declaration-site unique symbol. `const identity = Symbol('Label')` infers the required type. Use a different declaration for each type. The symbol's description is not an identifier or a compatibility rule.
- `schema`: a synchronous Zod 4 schema or bidirectional codec with supported plain-data input and output.

```ts
import { z } from 'zod';
import { defineBrand } from 'semantic-values';

const countIdentity = Symbol('Count');
const Count = defineBrand(countIdentity, {
  schema: z.codec(z.string(), z.number().int().nonnegative(), {
    decode: text => Number(text),
    encode: count => String(count),
  }),
});
type Count = ReturnType<typeof Count.create>;
const count = Count.create('12');
Count.read(count);   // 12: native schema output
Count.encode(count); // "12": native external representation
```

Zod Mini schemas and schemas from a separate Zod installation are supported. The exposed codec uses full Zod. The tested Zod version is 4.6.7.

## `Type.create(input: unknown)`

Parses external input and returns the frozen canonical schema output, typed with the nominal brand. It uses the same path as `Type.codec.parse(input)`. The brand is type-only; the runtime value is plain data.

Construction performs these operations before returning a value:

1. Copy input into a detached, frozen plain-data snapshot.
2. Parse it with the supplied schema, then snapshot its output.
3. Encode the output and snapshot the wire representation.
4. Parse that representation again, then encode the reconstructed output again.
5. Check that both reconstructed meaning and encoded representation are stable.

The equality checks ignore record key order but distinguish signed zero. Schemas must not assign different meaning to alias topology or other properties outside the supported data model. Each construction returns a new frozen copy; compare values by their data, not by reference.

Ordinary invalid input throws a Zod error. Use `Type.codec.safeParse` when a result object is more convenient.

## `Type.codec`

A composable Zod codec:

| Operation or type | Meaning |
| --- | --- |
| `z.input<typeof Type.codec>` | The supplied schema's input type |
| `z.output<typeof Type.codec>` | The nominal brand type |
| `Type.codec.parse(unknown)` | Validate external input and return a value |
| `Type.codec.safeParse(unknown)` | Return a Zod success/failure result |
| `z.decode(Type.codec, wire)` | Typed decoding |
| `z.safeDecode(Type.codec, wire)` | Typed decoding with a result object |
| `z.encode(Type.codec, value)` | Check the value is canonical and return its wire representation |
| `z.safeEncode(Type.codec, value)` | Encoding with a result object |

Objects, arrays, tuples, unions, discriminated object unions, refinements, optional fields and nullable fields use normal Zod composition. Invalid semantic fields report the surrounding field or array path. Encoding checks the value even in refined unions. The exposed `codec.out` schema accepts only data that is already canonical output; it does not normalize input. The codec's input schema carries the wire type; use the complete codec, not `codec.in`, to establish semantic validity.

## `Type.read(value)`

Checks that the value is canonical schema output and returns a frozen copy of it. The value itself is already readable as data; `read` is the checked form.

Data that is invalid or not canonical, such as lowercase input for the SKU example, throws `TypeError`, even if TypeScript assigns it the nominal type. A copy of a valid value, including one produced by JSON, `structuredClone` or a framework serializer, is accepted.

## `Type.encode(value)`

Checks the value as `read` does and returns its frozen wire representation. Invalid data throws `TypeError`.

## `Type.is(input: unknown)`

A TypeScript type guard that returns true when the input is already canonical output for the schema. It does not normalize. Two definitions with the same schema accept the same data at runtime; only TypeScript keeps them apart.

## JSON

`JSON.stringify` of a brand writes its schema output. That equals the wire form unless the schema transforms; use `Type.encode` or `z.encode` for the wire form. JSON parsing returns untyped data. Select the receiving definition or composed schema and parse it.

## Supported data

Input, retained output and wire representations must fit this bounded data model:

- Null, booleans, strings and finite numbers.
- Arrays and plain records from the current JavaScript realm, including records with a null prototype. Transfer foreign-realm records as JSON and parse them locally.
- A maximum nesting depth of 128.

Dates, maps, sets, functions, undefined values, custom instances, cycles and mints are unsupported. Omitted optional properties work; an explicit undefined property does not.

Record copies retain enumerable string keys. Array copies retain indexed slots, including non-enumerable indices, but omit extra properties and ignore custom iterators. Copying runs getters. Symbols and non-enumerable record properties are outside the data model. Sparse arrays with missing values are rejected. Shared references are copied independently; alias identity is not retained.

Negative zero may be retained as native output if the schema uses a lossless wire representation, such as a string. Negative zero in wire data is refused because JSON changes it to zero.

## Schema requirements and errors

Use an ordinary encodable Zod schema for validation, or `z.codec` for transformations with a reverse direction. A one-way transform throws Zod's unidirectional-encoding error during construction. The generic schema type cannot prove encodability statically.

Callbacks must be synchronous, deterministic, repeatable, side-effect-free and stable after definition. They receive data that may be frozen. A successful construction checks one replay; it cannot prove arbitrary callback purity or future behavior. Parsing and encoding each run twice during construction, and again on every `read`, `encode`, `is` and codec encoding.

| Failure | Result |
| --- | --- |
| Invalid input or unsupported input snapshot | Redacted Zod validation failure |
| Non-canonical value through codec encoding or `codec.out` | Redacted Zod validation failure |
| Non-canonical value through direct `read` or `encode` | `TypeError` |
| Unsupported schema output or rejected encode/replay | Generic programmer `TypeError` |
| Changed reconstructed meaning or wire | Programmer `TypeError` |
| One-way transformation | Native Zod encoding error |
| Other non-Zod callback exception | Original exception propagates |

A callback-thrown native Zod error is treated as validation failure during initial parsing, and as a programmer error during encoding or replay. Consequently, `safeParse` and related safe APIs return failures for expected validation problems; they do not catch arbitrary programmer errors.

Semantic issues omit input, internal schema messages and internal schema paths. Surrounding paths remain available. This is not a general logging filter: parent union errors with `reportInput: true`, custom error maps and application callbacks can disclose input. Do not log arbitrary error objects containing sensitive data.

## Composition and immutable outer invariants

A Zod object containing semantic fields is an ordinary mutable object containing frozen children. Encoding it validates the composed schema, but does not make the outer record immutable. Changing getters are not a stable input contract.

An outer semantic type can validate children through a composed schema, check a relation between them, and retain the canonical encoded result as plain data. Reconstruct children through the composed schema when consuming the outer value. The runnable [Bundle example](https://github.com/bigbizze/semantic-values/blob/main/examples/composition.ts) checks that a nonempty item list is distinct and contains its selection, after normalizing the child SKUs. Invalid children and invalid combinations are both refused.

Mints cannot be stored inside a brand.

## Declaration emission

Export a definition and its value type while keeping the identity private:

```ts
const labelIdentity = Symbol('Label');
export const Label = defineBrand(labelIdentity, { schema: z.string().min(1) });
export type Label = ReturnType<typeof Label.create>;
```

Exported composed schemas can require an explicit shape annotation to avoid TypeScript TS2527:

```ts
export const Labels: z.ZodObject<{ items: z.ZodArray<typeof Label.codec> }> =
  z.object({ items: z.array(Label.codec) });
```

Type-only exports are `Brand<T, Id>`, `SemanticCodec<Value, Wire>`, `BrandDefinition<T, Wire, Id>` and `ReadonlyData<T>`. Most consumers can infer their types from the definition and codec.

## Runtime boundaries

Brands are plain data, so they survive any boundary that copies plain data: JSON, `structuredClone`, React Server Component props, server actions and module reload. The receiving side still has to parse untyped input with its schema to get the nominal type. A common wire shape does not prove semantic equivalence; use one authoritative application definition when code must share meaning.

TypeScript rejects ordinary structural substitutes. Casts and `any` can give valid data the nominal type without going through `create`; checked operations accept that data because it is valid, and reject it when it is not. Forbid casts to brand types with a lint rule if construction must go through `create`. Reusing one identity symbol for multiple same-output definitions defeats static distinction; declare one identity per type.

Construction-history claims and facts about changing external state need a mint or separate verification.

## Mints

Use `defineMint(identity, { schema, check })` when valid data alone does not establish the claim. Schemas remain synchronous, repeatable structural checks. The designated check belongs in `check`, not in a Zod refinement or transformation.

```ts
const checkedIdentity = Symbol('CheckedText');
const CheckedText = defineMint(checkedIdentity, {
  schema: z.object({ source: z.string(), text: z.string().min(1) }),
  check: data => ({ ok: data.source === 'entry' }),
});
const checked = await CheckedText.mint({ source: 'entry', text: 'example' });
CheckedText.read(checked);
```

`Type.mint(unknown)` always returns a Promise. Input is detached and validated before the callback receives it. The callback must explicitly return `{ ok: true }` or `{ ok: false }`, synchronously or asynchronously. Returning without throwing is insufficient. Async results use standard JavaScript Promise semantics. Callbacks and their returned Promise behavior are trusted application code; the library does not defend against deliberately modified Promise internals. Refusal rejects with a redacted Zod error; unexpected non-Zod exceptions propagate. Each successful `mint` call returns a new handle that retains the exact checked snapshot. Reading and forwarding do not run the check again.

Local mint definitions expose `mint`, `read`, `is`, `covers`, `confirm` and `valueSchema`. They have no `create`, `encode` or `codec`. Mints are opaque handles with runtime membership in the definition that issued them; casts, copies, proxies and handles from a reloaded module are refused. `valueSchema` checks existing local handles, so it can appear in a Zod object accepting existing mints. It cannot reconstruct one from underlying data. `JSON.stringify` of any mint throws. Reading still permits deliberate disclosure of the underlying data; it does not make that data carry the mint's claim.

### Subject binding

`Type.covers(value, subject)` parses `subject` with the data schema and returns whether it equals the subject the mint was made for. `Type.confirm(value, subject)` does the same check and returns the minted data, or throws a redacted Zod error if the subject differs. A non-member handle throws `TypeError` from both.

```ts
async function pay(approval: Approved, payment: unknown) {
  const checked = Approved.confirm(approval, payment);
  await ledger.pay(checked.payee, checked.cents);
}
```

Use `confirm` at the operation that acts, with the subject it is about to act on. Accepting the mint type alone proves that some approval happened, not that it was for this payment.

### Portable mints

A mint definition may add `portable: { schema, verify }`. This is an optional capability of a mint, not another kind of type.

- `check` must then return `{ ok: true, evidence }` or `{ ok: false }`.
- `portable.schema` describes the application's native evidence representation. It must be synchronous, encodable and replay-stable, like a brand's schema.
- `verify` receives detached validated evidence and returns `{ ok: true, subject }` or `{ ok: false }`. It is synchronous by default. Set `portable.async: true` to accept asynchronous verification (including Promise-like results from other realms). The subject may be deeply readonly and is the exact native output of the underlying data schema, not wire input or an already authenticated handle. Portable mints therefore require an encodable, replay-stable data schema as well as an evidence schema. The runtime validates the returned subject through encoding and reconstruction, and refuses any change to that subject.
- `mint` runs `check` once. It then verifies the evidence and checks that the verified subject equals the subject that was checked. Incorrect evidence issues no handle, although any side effect of `check` has already happened; there is no implicit rollback or retry.
- Codec reconstruction verifies the evidence and issues a local handle for the returned subject. It never runs `check`.

The definition adds `codec` and membership-checked `encode`. Encoding uses the retained evidence representation. Only explicit `encode` and `z.encode` serialize it; implicit JSON throws.

With `portable.async: true`, use `parseAsync`, `safeParseAsync`, `z.decodeAsync`, `z.safeDecodeAsync`, `z.encodeAsync` and `z.safeEncodeAsync` on composed schemas. Synchronous verification without that option permits synchronous codec parsing. An async definition includes a harmless native Zod async check before verification. Synchronous parsing or encoding therefore throws before the verifier starts, including inside nested schemas. Direct `Type.encode` still uses the retained evidence synchronously. A JavaScript callback that unexpectedly returns a Promise without the async option is rejected as a configuration error, and that rejected Promise is observed.

The verifier must bind the evidence to the exact subject and claim, using an application-trusted source. Merely finding the expected fields in a received object proves nothing about a previous event. The [reviewed-document example](../examples/process.ts) uses a synthetic trusted event log. Evidence verification must be repeatable: callers and Zod compositions can invoke it multiple times. Each explicit `mint` call runs `check` once; separate caller retries are separate calls and may repeat effects.

The definition captures its supplied callback references. Mutating the options object afterward cannot replace them. Application code still owns those callbacks, their closed-over dependencies, schemas, producer exposure and trust sources. The library cannot make an always-successful callback prove something it never checked.

A mint records a successful check at a particular time. They do not freeze external state. Check current existence, availability, permission or other changing facts at the operation that requires them. There is no expiry or revocation mechanism.

## Migrating from 0.2.0

- `defineSemantic` is replaced by `defineBrand` for data and `defineMint` for process-established values. The `kind` option is removed and throws a `TypeError` if passed. A mint's `establish` option is now `check`, and its `establish` method is now `mint`.
- Brands (formerly data values) are now frozen plain data with a type-only brand, not opaque handles. `Sku.create('ab-123') === 'AB-123'` is true. Code that read values only through `read` keeps working.
- `is`, `read`, `encode` and `codec.out` now check whether data is canonical for the schema, instead of checking membership. Copies of valid values are accepted; invalid data is still refused. Casts of valid data are no longer caught at runtime.
- `JSON.stringify` of a brand writes the schema output. If the schema transforms, use `z.encode` to get the wire form.
- The `sensitive` option is removed and throws a `TypeError` if passed. Implicit JSON of mints now always throws; use `Type.encode` deliberately.
- Mints add `covers` and `confirm` for subject binding.
- The lint rules `semantic.evidence-producers` and `semantic.evidence-confirmed` are named `semantic.mint-producers` and `semantic.mint-confirmed`.
- Brands are no longer reference-distinct per construction. Compare by data.

Type-only mint exports are `Mint<T, Id>`, `MintDefinition`, `PortableMintDefinition`, `Decision`, `EvidenceDecision` and `Verification`. A mint type is distinct from a brand type even when an application accidentally reuses a symbol and output data type. Distinct brands, and distinct mints, still need distinct declaration-site symbols.
