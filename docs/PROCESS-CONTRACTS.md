# Mint construction contracts

This page explains what each kind of definition promises, works through three examples of claims you might want to enforce, and compares the library with writing the same protections by hand in a class.

## What each kind of definition can do

The package has two functions that create definitions. `defineBrand` is for data that a schema can check. `defineMint` is for values that only a particular check function can produce. Neither one gives you a way to build a value that skips its checks.

| Kind | How you make one | How you use one, with checks | How another process gets one |
| --- | --- | --- | --- |
| Brand | `create`, `codec` | `read`, `encode`, `is` | Parse the sent data with the schema |
| Local mint | `mint` | `read`, `is`, `covers`, `confirm`, `valueSchema` | It can't; the other process must call `mint` itself |
| Portable mint | `mint`, or parse with its `codec`, which checks the evidence | `read`, `encode`, `is`, `covers`, `confirm`, `valueSchema` | Parse the sent evidence with the `codec`, which verifies it and checks the subject it returns |

`valueSchema` accepts handles that already exist. It never makes one from plain data. Mint definitions have no `create`, and brand definitions have no `mint`.

## Three example claims

### A dependency graph

`DependencyGraph` in `examples/domains.ts` is a brand. A value of this type means that the node names are all different and that every edge connects two different nodes that exist. Changing the original input object afterward, or changing something you read out of the value, can't change the stored graph. It doesn't mean the graph has no cycles, says nothing about the order to run things in, and says nothing about whether any outside resource is available.

```ts
import { DependencyGraph } from './examples/domains.ts';

const graph = DependencyGraph.create({ nodes: ['source', 'result'], edges: [['source', 'result']] });
const wire = DependencyGraph.encode(graph);
const received = DependencyGraph.codec.parse(wire);
DependencyGraph.read(received);
```

### A request that passed the entry checks

Suppose you want a local mint type that means: **these exact fields passed the application's entry checks at the moment the mint was made**. It doesn't mean the action is still allowed now.

The small `CheckedRequest` test fixture checks that the text is not empty and that `source === 'entry'`. Any caller can pass that string, so the fixture proves neither where the request came from nor that the application approved it. It only exists to test how mints are built. Don't copy it as a real access check.

In a real application, the module that owns the definition plugs in the checks the application already has:

```ts
import { z } from 'zod';
import { defineMint } from 'semantic-values';

const RequestContext = z.object({ action: z.string(), target: z.string() });
type RequestContext = z.output<typeof RequestContext>;
const checkedIdentity = Symbol('CheckedRequest');

// Called once by the application's startup code, with its existing trusted check.
function configureCheckedRequest(
  runEntryChecks: (context: Readonly<RequestContext>) => Promise<boolean>,
) {
  return defineMint(checkedIdentity, {
    schema: RequestContext,
    check: async context => ({ ok: await runEntryChecks(context) }),
  });
}

async function example(runEntryChecks: (context: Readonly<RequestContext>) => Promise<boolean>) {
  const CheckedRequest = configureCheckedRequest(runEntryChecks);
  type CheckedRequest = Awaited<ReturnType<typeof CheckedRequest.mint>>;
  function consume(request: CheckedRequest) {
    return CheckedRequest.read(request).target;
  }
  const request = await CheckedRequest.mint({ action: 'inspect', target: 'document' });
  return consume(request);
}
```

Configure the definition once, in the module that owns it, and export only the methods other code needs. Don't let ordinary callers pass in a different check. Each call to the configure function creates a separate definition, and a handle from one is rejected by the others. A different mint type needs its own symbol.

If the existing checks throw an error to refuse, call them, and return `{ ok: true }` only after they finish without an error. Errors they throw that aren't Zod errors are passed on. If the checks return a "no" result instead, pass that on as `{ ok: false }`; a function finishing without an error is not the same as approval. Don't accept a `checked: true` flag from the caller instead of running the checks.

The data passed to `mint` must include every field the check actually uses. If the check depends on other facts, such as the current user's roles, the application is responsible for tying those facts to the request and for how long they stay valid. The package doesn't replace the checks an operation must do when it runs, and it doesn't control which modules can call `mint`. An application can restrict direct calls to producer modules. See the [lintai integration example](LINT.md).

### A reviewed document

The made-up review service in `examples/process-domain.ts` records each accepted document under an event ID. `ReviewedDocument` is a portable mint that means: **the verifier found a recorded review-completed event for this exact title and body**.

```ts
import { z } from 'zod';
import { reviewService } from './examples/process-domain.ts';
import { reviewedDocument } from './examples/process.ts';

const service = reviewService();
const Sender = reviewedDocument(service, true);
const Receiver = reviewedDocument(service, true);
const value = await Sender.mint({ title: 'Example', body: 'Review this document' });
const Outgoing = z.object({ document: Sender.codec });
const Incoming = z.object({ document: Receiver.codec });
const wire = await z.encodeAsync(Outgoing, { document: value });
const received = await Incoming.parseAsync(JSON.parse(JSON.stringify(wire)));
Receiver.read(received.document);
```

`mint` runs the review once, verifies the evidence it returns, and checks that the subject the verifier returns is the same document that was reviewed. On the receiving side, parsing only runs the verifier, not the review. Evidence with the right shape is not enough: the service also checks that the event was recorded, and that it was for this claim and this document. Changing the document after it is received can't change what the recorded review was about.

The made-up service is not a real source of trust. In another environment, the verifier needs access to a trusted record of review events. Sharing that record between processes is different from sharing mint handles, and no global registry is needed.

## Sending values between processes and frameworks

Since 0.3.0, brands are plain frozen data. They survive anything that copies plain data, including JSON, React Server Component props, Next.js server actions and module reloads during development.

Mints are local handles. Each definition remembers only the handles it issued, so a module that is loaded again doesn't accept handles from its earlier copy. `JSON.stringify` on a mint always throws. A portable mint can only be sent through `encode` or `z.encode`, and the receiver verifies it again. A local mint can't be sent at all; the receiving side must call `mint` itself.

The Next.js fixture in `fixtures/nextjs` tests these cases against Next.js 16.

A verifier that returns a Promise needs `portable.async: true` and the async Zod methods. If you use a synchronous method by mistake, it fails before the verifier starts. Callbacks follow normal JavaScript Promise behavior. Promises that have been tampered with, and callbacks that are replaced on purpose to do something else, are not covered.

## Compared with writing a class by hand

You can get the same protection with a class that uses module-private tokens and JavaScript private fields (`#field`), so that only code in its module can construct it. That gives real control over construction at runtime. The class example in `examples/native-process.ts` only handles flat string fields, which are easy to copy and freeze. A class like that doesn't replace the library's general code for copying data and checking that it parses the same way twice.

Both approaches can enforce the three example claims. What the library saves you from writing again for every type is: opaque storage, deep copies, checked reading and encoding, checks that a handle was issued by this definition, Zod error handling, guards against one-way transforms, comparing evidence to its subject, and the rules about serialization. You still write the real checks, the review process, the evidence format and the verifier.

This is a real saving, not just moving callbacks into a configuration object. But it isn't a stronger source of trust than a correctly written class. For a single type with flat fields, the class can stay simpler. When several types need the same protections, sharing one implementation makes building and using them more consistent.

The library adds no dependencies and no second schema system. The core source in `src/` is 320 lines. The two library definitions in `examples/process.ts` are 22 lines, and the hand-written class version in `examples/native-process.ts` is 81 lines. Both use the shared domain code in `examples/process-domain.ts`, which is not counted. These numbers describe the cost; they don't show that the two approaches cover the same cases or that one is worth more.

## What the tests cover, and the recommendation

The tests cover: checks that refuse, definitions that have no way to construct a value, fake and foreign handles, input that is changed after it was passed in, evidence for a different subject, the check not running again when a portable mint is received, async Zod behavior, `JSON.stringify` refusing mints, keeping types with the same data apart, and the type declarations the package emits for each kind. Separate test programs install the packed package and use it from other modules and another process. Older tests still cover parsing the same way twice, frozen copies, Zod Mini, separate copies of Zod, and encoding inside refined unions.

A verifier can return a deeply readonly subject, including arrays, and the installed-declaration test covers that case. Tests that tamper with Promise internals in many ways are not included.

0.3.0 splits the old `defineSemantic` function, which used a `kind` option, into `defineBrand` and `defineMint`. Brands became plain data, so the two kinds no longer share a runtime representation, and separate names make it clear which guarantee a type gives. A larger framework for processes would add more concepts without solving a problem anyone has shown. Mints are worth using where code repeatedly needs values that only a check can produce, and needs to rebuild them from evidence. A small application can still use classes. Decide based on how often you need these protections, not on line counts, and not on a claim that classes can't do this.

The package doesn't need its own features for freshness, revocation, authorization, module ownership or transport. Using it in a real application would give more evidence for adopting it, but that isn't needed to show the construction guarantees described here.
