# API reference

Everything is imported from `semantic-values`. There is no separate entry point for Zod.

A few words used throughout this page:

- **Wire form** is what the data looks like when you send or store it, for example the string `"12"`.
- **Decoded form** is what your code works with after Zod parses it, for example the number `12`. When the schema doesn't transform anything, the two are the same.
- **Canonical** data is data that the schema would produce itself. If you encode it and parse it again, you get exactly the same data back. For the SKU in the README, `"AB-123"` is canonical and `"ab-123"` is not.

## `defineBrand(identity, { schema })`

Creates a brand definition. The definition has the methods `create`, `codec`, `read`, `encode` and `is`, and the definition object itself is frozen. Mints work differently; see [Mints](#mints).

- `identity` is a symbol that you declare once for this type, for example `const identity = Symbol('Label')`. TypeScript uses it to tell this brand apart from every other brand. Declare a new symbol for each type. The text inside `Symbol(...)` is only a label for debugging; it doesn't make two types the same.
- `schema` is a Zod 4 schema, or a `z.codec` if the data needs to be transformed. It must run synchronously, and its input and output must be [supported data](#supported-data).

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
Count.read(count);   // 12, the decoded form
Count.encode(count); // "12", the wire form
```

You can also use Zod Mini schemas, and schemas from a different copy of Zod. The `codec` the library gives back always uses full Zod. The tested Zod version is 4.6.7.

A brand's schema can't produce `null` or `undefined` at the top level. TypeScript can't attach a brand to `null`, so the type would be wrong. `defineBrand` rejects such a schema at the type level. Construction also throws a TypeError if the schema returns a top-level null or undefined. For a field that may be missing, use `Type.codec.nullable()` or `Type.codec.optional()` in the surrounding schema.

## `Type.create(input)`

Parses `input` and returns the decoded data, frozen, with the brand's type. It does the same thing as `Type.codec.parse(input)`. The brand exists only in TypeScript; at runtime the result is plain data.

Before it returns, `create` does these steps:

1. Copy the input into a new frozen object, so later changes to the input can't affect the result.
2. Parse the copy with the schema, and copy the output.
3. Encode the output to its wire form.
4. Parse that wire form again, and encode the result again.
5. Check that steps 2 and 4 gave the same decoded data, and that steps 3 and 4 gave the same wire form.

Step 5 catches schemas that don't give the same answer twice. The comparison ignores the order of keys in objects, but it treats `0` and `-0` as different. Each call returns a new frozen copy, so compare brands by their data, not with `===` on objects.

If the input is invalid, `create` throws a Zod error. Use `Type.codec.safeParse` if you want a result object instead.

## `Type.codec`

A Zod codec that you can use on its own or inside other Zod schemas:

| Operation or type | What it does |
| --- | --- |
| `z.input<typeof Type.codec>` | The schema's input type |
| `z.output<typeof Type.codec>` | The brand type |
| `Type.codec.parse(unknown)` | Check outside input and return a brand |
| `Type.codec.safeParse(unknown)` | The same, but returns a success or failure object |
| `z.decode(Type.codec, wire)` | Decode, with the input typed as the wire form |
| `z.safeDecode(Type.codec, wire)` | The same, with a result object |
| `z.encode(Type.codec, value)` | Check that the value is canonical and return its wire form |
| `z.safeEncode(Type.codec, value)` | The same, with a result object |

You can use brand codecs in objects, arrays, tuples, unions, refinements and optional or nullable fields. In a discriminated union, use an ordinary Zod literal for the discriminator and put brand codecs in the other fields. Zod cannot derive a discriminator from a brand codec, even when its schema is a literal. When a brand field is invalid, the error points to that field or array index. Encoding checks the value even inside refined unions.

`codec.out` only accepts data that is already canonical; it doesn't fix up input. `codec.in` only describes the wire type and checks nothing about the brand, so use the whole codec, not `codec.in`.

## `Type.read(value)`

Checks that the value is canonical and returns a frozen copy of it. You can already read a brand directly, because it is plain data; `read` is the version that checks it first.

If the data is invalid or not canonical, `read` throws a `TypeError`, even if TypeScript says the value has the brand's type. For the SKU example, `"ab-123"` would throw. A copy of a valid value is accepted, including one that went through JSON, `structuredClone` or a framework's serializer.

## `Type.encode(value)`

Checks the value in the same way as `read`, and returns its deeply frozen wire form. The return types of `Type.encode` and `z.encode(Type.codec, value)` mark the wire data readonly. Mutable wire inputs are still accepted for decoding. Invalid data throws a `TypeError`.

## `Type.is(input)`

Returns a boolean indicating whether the input currently contains canonical data. A mutable input can change after this call. Use `Type.codec.out.safeParse(input)` to obtain a detached, frozen brand from decoded data. Use `Type.create(input)` to construct one from wire data. It rejects accessors, hidden properties, symbol keys and extra array properties because copying those inputs can change what the caller reads. Two definitions with the same schema accept the same data at runtime; only TypeScript keeps them apart.

## JSON

`JSON.stringify` on a brand writes its decoded form. That is the same as the wire form unless the schema transforms the data; when it does, use `Type.encode` or `z.encode` to get the wire form. `JSON.parse` returns data with no type, so parse it with the right definition or schema on the receiving side.

## Supported data

The input, the decoded output and the wire form must all fit these limits:

- `null`, booleans, strings and finite numbers. (`null` is fine inside a brand's data, but not as the whole value of a brand.)
- Arrays, and plain objects created in the current JavaScript realm, including objects with a `null` prototype. An object from another realm, such as an iframe, must be sent as JSON and parsed locally.
- At most 128 levels of nesting.

These are not supported: `Date`, `Map`, `Set`, functions, `undefined` values, instances of classes, objects that refer to themselves, and mints. An optional property that is left out works; a property that is present with the value `undefined` doesn't.

When the library copies data, it keeps the enumerable string keys of objects. For arrays it keeps the numbered slots, including non-enumerable ones, and drops any extra properties and custom iterators. Copying runs getters. Symbol keys and non-enumerable object properties are not copied. Arrays with holes in them are rejected. If two places in the input point to the same object, the copy gets two separate objects.

`-0` can be kept in the decoded form if the wire form can represent it, for example as a string. `-0` in the wire form is rejected, because JSON turns it into `0`.

## Schema requirements and errors

Use an ordinary Zod schema when you only need validation. Use `z.codec` when you need a transformation, because a codec says how to convert in both directions. A one-way `transform` makes construction throw Zod's error about encoding in one direction only. TypeScript can't detect this ahead of time.

Your schema callbacks must be synchronous, and must return the same result every time for the same input, with no side effects. They may receive frozen data. The library checks one repeat during construction, but it can't prove that your callbacks will always behave.

The library runs your schema more than once. `create` and `codec.parse` parse and encode it twice to build the value, and Zod then checks the result once more. `read`, `encode` and `is` encode the value, then parse and encode it twice more. `z.encode` on the codec does that check before and inside the codec. During a synchronous brand check, nested brand codecs reuse results for identical snapshots. Each new top-level check runs the schema again.

| What went wrong | What you get |
| --- | --- |
| Invalid input, or input that isn't supported data | A Zod validation error with the input removed |
| Data that isn't canonical, through codec encoding or `codec.out` | A Zod validation error with the input removed |
| Data that isn't canonical, through `read` or `encode` | `TypeError` |
| The schema returned unsupported data, or failed to encode or parse its own output | `TypeError`, because this is a mistake in the schema |
| Parsing the schema's own output gave different data or a different wire form | `TypeError`, because this is a mistake in the schema |
| A one-way transformation | Zod's own encoding error |
| A callback threw some other error | That error is thrown unchanged |

A Zod error thrown by your callback counts as invalid input during the first parse, but as a mistake in the schema during encoding or the repeat. So `safeParse`, `is` and the other safe methods return a failure for invalid data, and they don't hide mistakes in your code: a `TypeError` from a broken schema is thrown, not turned into `false` or a failure result.

Error messages from the library leave out the input, the inner schema's messages and the inner schema's paths. The path to the surrounding field stays. This doesn't make errors safe to log in general: a parent union with `reportInput: true`, a custom error map, or your own callbacks can still include the input. Don't log whole error objects that may contain sensitive data.

## Brands made of other brands

A Zod object with brand fields is an ordinary object whose fields happen to be frozen. Encoding it checks the whole schema, but the outer object itself can still be changed. Don't rely on getters that return different values over time.

You can also make an outer brand whose schema contains brand fields and checks a rule about them together. The [Bundle example](https://github.com/bigbizze/semantic-values/blob/main/examples/composition.ts) normalizes a list of SKUs, then checks that the list is not empty, has no duplicates, and contains the selected SKU. Invalid SKUs and invalid combinations are both rejected. When you use the outer value, parse it through its schema to get the inner brands back.

A brand can't contain a mint.

## Exporting types

Export the definition and its type, and keep the symbol private:

```ts
const labelIdentity = Symbol('Label');
export const Label = defineBrand(labelIdentity, { schema: z.string().min(1) });
export type Label = ReturnType<typeof Label.create>;
```

If you export a Zod schema built from brands, TypeScript may need an explicit type to avoid error TS2527:

```ts
export const Labels: z.ZodObject<{ items: z.ZodArray<typeof Label.codec> }> =
  z.object({ items: z.array(Label.codec) });
```

The package also exports the types `Brand<T, Id>`, `SemanticCodec<Value, Wire>`, `BrandDefinition<T, Wire, Id>` and `ReadonlyData<T>`. Most code doesn't need them, because TypeScript can work out the types from the definition and its codec.

## Where brands can go

Brands are plain data, so they survive anything that copies plain data: JSON, `structuredClone`, React Server Component props, Next.js server actions and module reloads during development. The receiving side still has to parse the data with its schema to get the brand type back. Two definitions that use the same wire shape don't mean the same thing; when code in different places must agree on meaning, share one definition.

TypeScript rejects plain objects and strings where a brand is expected. Casts and `any` can still give valid data the brand type without calling `create`. The checking methods accept that data because it is valid, and reject it when it isn't. If every value must go through `create`, forbid casts to brand types with a lint rule. If two definitions share one symbol, TypeScript can't tell them apart, so declare one symbol per type.

Claims about how a value was made, and facts about things that change outside your program, need a mint or a separate check.

## Mints

Use `defineMint(identity, { schema, check })` when valid data isn't enough to support the claim. The schema still only checks the shape of the data. The real check goes in `check`, not in a Zod refinement or transform.

```ts
const checkedIdentity = Symbol('CheckedText');
const CheckedText = defineMint(checkedIdentity, {
  schema: z.object({ source: z.string(), text: z.string().min(1) }),
  check: data => ({ ok: data.source === 'entry' }),
});
const checked = await CheckedText.mint({ source: 'entry', text: 'example' });
CheckedText.read(checked);
```

`Type.mint(input)` always returns a Promise. The input is copied and validated with the schema before `check` sees it. `check` must return `{ ok: true }` or `{ ok: false }`, either directly or through a Promise. Returning without an error is not enough; it has to say `ok: true`. If `check` refuses, `mint` rejects with a Zod error that leaves out the input. Any other error that `check` throws is passed on unchanged. The library trusts your callbacks and the Promises they return, and doesn't defend against code that tampers with Promise internals.

Any module that can import a mint definition can call `.mint()` and run its check. If a wrapper performs an additional check, a direct call skips that step. Put requirements that must hold for every locally minted handle in the definition’s `check` callback.

Each successful `mint` call returns a new handle that holds the exact data that was checked. Reading the handle or passing it along doesn't run the check again.

A local mint definition has the methods `mint`, `read`, `is`, `covers`, `confirm` and `valueSchema`. It has no `create`, `encode` or `codec`. A mint is an opaque handle: a frozen object that the definition remembers issuing. Casts, copies, proxies, and handles from an older copy of a module after a reload are all rejected. `valueSchema` is a Zod schema that accepts existing handles, so you can put one in a Zod object; it can't make a new handle from data. `JSON.stringify` on any mint throws. You can still read the data out of a mint on purpose, but the plain data you get doesn't carry the mint's claim.

A mint is only valid in the copy of its definition module that made it. A bundler can load one module more than once in the same process. For example, Next.js can bundle a module separately for each server layer. A mint made by one copy is rejected by the other, and the error names the expected definition. This is on purpose: the only way to accept it would be a key that all code in the process can read, and then any code could make the mint. Make and confirm a mint in the same request, and don't keep mints in shared caches such as `globalThis`. If a mint must cross module copies, use a portable mint: encode it on one side and decode it on the other, which runs `verify` again.

### Checking that a mint is for this subject

`Type.covers(value, subject)` compares the decoded subject with the data retained by the mint. Parse external input before calling it. For example, if the schema decodes the string `"12"` to the number `12`, mint with `"12"` and confirm with `12`. `Type.confirm(value, subject)` does the same check and returns the minted data, or throws a Zod error if the subject is different. Both throw a `TypeError` if `value` isn't a handle from this definition.

```ts
async function pay(approval: Approved, payment: ReturnType<typeof Approved.read>) {
  const checked = Approved.confirm(approval, payment);
  await ledger.pay(checked.payee, checked.cents);
}
```

Call `confirm` in the operation that acts, with the subject it is about to act on. Accepting the mint type alone only proves that some approval happened, not that it was for this payment.

### Portable mints

A local mint can't leave the process that made it. If another process needs to receive it, add `portable: { schema, verify }` to the mint definition. The other process then checks evidence instead of running `check` again.

- `check` must now return `{ ok: true, evidence }` or `{ ok: false }`. The evidence is whatever your application can later verify, for example the ID of a recorded review event.
- `portable.schema` describes the evidence. Like a brand's schema, it must be synchronous, encodable, and give the same result when repeated.
- `verify` receives the evidence, already copied and validated, and returns `{ ok: true, subject }` or `{ ok: false }`. The subject is the data the evidence is about, in the decoded form of the mint's schema. `verify` is synchronous unless you set `portable.async: true`. Because the library checks the returned subject by encoding and parsing it again, the mint's own schema must also be encodable and repeatable. The library refuses the subject if this changes it. If the mint's schema itself is broken, you get a `TypeError`, not a refusal.
- `mint` runs `check` once. It then runs `verify` on the evidence and checks that the subject `verify` returns is the same as the data that was checked. If not, no handle is issued. Anything `check` already did, such as writing a record, isn't undone, and nothing is retried.
- Parsing a portable mint through its codec runs `verify` and issues a new local handle for the returned subject. It never runs `check`.

A portable mint definition also has `codec` and `encode`. `encode` checks that the handle belongs to the definition and returns the stored, deeply readonly evidence in wire form. Only `encode` and `z.encode` turn a mint into data; `JSON.stringify` still throws.

With `portable.async: true`, use the async Zod methods on any schema that contains the codec: `parseAsync`, `safeParseAsync`, `z.decodeAsync`, `z.safeDecodeAsync`, `z.encodeAsync` and `z.safeEncodeAsync`. If you use a synchronous method by mistake, Zod throws before `verify` starts, even inside nested schemas. `Type.encode` stays synchronous, because it only returns the stored evidence. Without the async option, `verify` must not return a Promise; if it does, the library rejects it as a configuration mistake.

`verify` must tie the evidence to this exact subject and claim, using a source your application trusts. Finding the expected fields in a received object proves nothing about an earlier event. The [reviewed-document example](https://github.com/bigbizze/semantic-values/blob/main/examples/process.ts) uses a made-up trusted event log. `verify` may be called several times for the same evidence, so it must give the same answer each time. Each `mint` call runs `check` once; if a caller retries, that is a new call and its effects may happen again.

The definition keeps the callbacks you pass in. Changing the options object later doesn't replace them. You are still responsible for those callbacks, the things they use, the schemas, which modules can call `mint`, and the sources of trust. The library can't make a `check` that always says yes prove anything.

A mint records that a check passed at one moment. It doesn't freeze anything outside your program. If an operation needs something to be true right now, such as a record existing or a permission being in place, check that in the operation. Mints have no expiry or revocation.

The package also exports the types `Mint<T, Id>`, `MintDefinition`, `PortableMintDefinition`, `Decision`, `EvidenceDecision` and `Verification`. A mint type is always different from a brand type, even if an application reuses the same symbol and data type by mistake. Two brands, or two mints, still each need their own symbol.

## Migrating from 0.2.0

- `defineSemantic` is replaced by two functions: `defineBrand` for data and `defineMint` for values that a check must produce. The `kind` option is gone, and passing it throws a `TypeError`. The mint option `establish` is now `check`, and the method `establish` is now `mint`.
- Brands (called data values before) are now frozen plain data with a type-only brand, not opaque handles. `Sku.create('ab-123') === 'AB-123'` is `true`. Code that only read values through `read` keeps working.
- `is`, `read`, `encode` and `codec.out` now check whether the data is canonical, instead of checking whether the handle was issued by the definition. Copies of valid values are now accepted, and invalid data is still rejected. A cast of valid data is no longer caught at runtime.
- `JSON.stringify` on a brand writes its decoded form. If the schema transforms the data, use `z.encode` to get the wire form.
- The `sensitive` option is gone, and passing it throws a `TypeError`. `JSON.stringify` on a mint now always throws; use `Type.encode` on purpose instead.
- Mints have new `covers` and `confirm` methods for checking the subject.
- A brand whose schema produces `null` or `undefined` at the top level is now a type error.
- Primitive brands compare by value. Each construction of an object or array brand returns a separate frozen copy.
