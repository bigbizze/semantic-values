import assert from 'node:assert/strict';
import { test } from 'node:test';
import { z } from 'zod';
import * as mini from 'zod/mini';
import { defineBrand } from 'semantic-values';
import { Identifier, Sku, DependencyGraph } from '../examples/domains.ts';
import { Order, Bundle, readBundle } from '../examples/composition.ts';

// Regression: native normalization and composed reconstruction must retain local membership and wire shapes.
test('native representations and nested schema composition', () => {
  const value = Order.parse({ owner: 'alice', items: ['ab-123', 'cd-456'] });
  assert.equal(Sku.read(value.items[0]!), 'AB-123');
  const wire = z.encode(Order, value);
  assert.deepEqual(wire, { owner: 'alice', items: ['AB-123', 'CD-456'] });
  assert.deepEqual(JSON.parse(JSON.stringify(value)), wire);
  assert.ok(Sku.is(Order.parse(wire).items[0]));
});

// Regression: data values must survive framework copies (RSC props, server actions, reload), and checked
// operations must refuse data that is not canonical for the schema, even when TypeScript was told otherwise.
test('data values are plain canonical data', () => {
  const value = Sku.create('ab-123');
  const graph = DependencyGraph.create({ nodes: ['a', 'b'], edges: [['a', 'b']] });
  for (const copy of [structuredClone(graph), JSON.parse(JSON.stringify(graph))]) {
    assert.ok(DependencyGraph.is(copy));
    assert.deepEqual(DependencyGraph.read(copy), graph);
  }
  assert.equal(value, 'AB-123');
  assert.ok(Object.isFrozen(graph));
  const refined = z.union([Sku.codec, Identifier.codec]).refine(() => true);
  for (const forged of ['ab-123', ' AB-123', 'nope', { value: 'AB-123' }]) {
    assert.equal(Sku.is(forged), false);
    assert.equal(Sku.codec.out.safeParse(forged).success, false);
    assert.throws(() => Sku.read(forged as typeof value), TypeError);
    assert.throws(() => Sku.encode(forged as typeof value), TypeError);
  }
  assert.equal(z.safeEncode(refined, { bad: true } as never).success, false);
  assert.throws(() => DependencyGraph.read({ nodes: ['a'], edges: [['a', 'x']] } as never), TypeError);
  assert.equal(z.encode(refined, value), 'AB-123');
});

// Regression: input aliases and observations must not mutate retained meaning or encoding.
test('detached snapshots and structured invariants', () => {
  const input = { nodes: ['a', 'b'], edges: [['a', 'b']] };
  const graph = DependencyGraph.create(input);
  input.nodes.length = 0;
  assert.deepEqual(DependencyGraph.encode(graph), { nodes: ['a', 'b'], edges: [['a', 'b']] });
  assert.throws(() => (DependencyGraph.read(graph).nodes as string[]).push('x'));
});

// Regression: invalid nested data must be Zod failures with useful outer paths and no schema-provided secrets.
test('error paths, redaction, Mini and programmer errors', () => {
  const id = Symbol();
  const Mini = defineBrand(id, { schema: mini.string().check(mini.minLength(2)) });
  assert.equal(Mini.codec.safeParse('x').success, false);
  assert.equal(Mini.read(Mini.create('xx')), 'xx');
  const broken = defineBrand(id, { schema: z.string().refine(() => { throw new Error('bug'); }) });
  assert.throws(() => broken.codec.safeParse('x'), /bug/);
  assert.throws(() => Sku.create({ get value() { throw new Error('getter bug'); } }), /getter bug/);
});

// Regression: one-way transforms, unsupported outputs and meaning-changing replay must never mint portable values.
test('encodability and replay are checked before minting', () => {
  const id = Symbol();
  const oneWay = defineBrand(id, { schema: z.string().transform(x => x.toUpperCase()) });
  assert.throws(() => oneWay.create('abc'), /unidirectional transform/);
  const drift = defineBrand(id, { schema: z.codec(z.number(), z.number(), { decode: x => x + 1, encode: x => x }) });
  assert.throws(() => drift.create(1), /changes meaning/);
  const unsupported = defineBrand(id, { schema: z.codec(z.string(), z.date(), { decode: () => new Date(), encode: () => 'date' }) });
  assert.throws(() => unsupported.create('date'), /supported plain data/);
  const invalidWire = defineBrand(id, { schema: z.codec(z.string().min(1), z.string(), { decode: x => x, encode: () => '' }) });
  assert.throws(() => invalidWire.create('x'), /encode and reconstruct/);
});

// Regression: retaining plain child wires must still establish the outer relation after canonicalization.
test('outer invariant checks canonical child meanings', () => {
  const bundle = Bundle.create({ selected: 'ab-123', items: ['ab-123', 'cd-456'] });
  assert.deepEqual(readBundle(bundle).items.map(Sku.read), ['AB-123', 'CD-456']);
  assert.throws(() => Bundle.create({ selected: 'ab-123', items: ['ab-123', 'AB-123'] }), z.ZodError);
});

// Regression: output custom checks must not attach rejected inputs even when reporting input is requested.
test('Zod errors keep semantic leaf input redacted', () => {
  const invalid = 'example-private';
  const schema = z.object({ nested: z.array(Sku.codec) });
  const nested = z.safeEncode(schema, { nested: [invalid as never] }, { reportInput: true });
  const decoded = z.safeDecode(z.object({ nested: z.array(Sku.codec) }), { nested: [invalid] }, { reportInput: true });
  const output = Sku.codec.out.safeParse(invalid, { reportInput: true });
  for (const result of [nested, decoded, output]) {
    assert.equal(result.success, false);
    if (!result.success) assert.equal(JSON.stringify(result.error).includes(invalid), false);
  }
  if (!nested.success) assert.deepEqual(nested.error.issues[0]!.path, ['nested', 0]);
  if (!decoded.success) assert.deepEqual(decoded.error.issues[0]!.path, ['nested', 0]);
});

// Regression: snapshots must use array indices, not an iterator that substitutes different validation input.
test('array snapshots ignore overridden iterators', () => {
  const id = Symbol();
  const type = defineBrand(id, { schema: z.array(z.literal('accepted')) });
  const input = ['rejected'];
  input[Symbol.iterator] = () => ['accepted'].values();
  assert.equal(type.codec.safeParse(input).success, false);
});

// Regression: signed zero needs a lossless application wire, and key-order-sensitive encoders must stabilize.
test('JSON number loss and unstable canonical encoding cannot mint', () => {
  const id = Symbol();
  const negative = defineBrand(id, { schema: z.number().refine(x => Object.is(x, -0)) });
  assert.throws(() => negative.create(-0), /supported plain data/);
  const lossless = defineBrand(id, { schema: z.codec(z.literal('-0'), z.number(), {
    decode: () => -0, encode: () => '-0' as const,
  }) });
  const value = lossless.create('-0');
  assert.ok(Object.is(lossless.read(lossless.create(JSON.parse(JSON.stringify(lossless.encode(value))))), -0));
  const changed = defineBrand(id, { schema: z.codec(z.string(), z.number(), {
    decode: text => text === 'negative' ? -0 : 0, encode: () => 'positive',
  }) });
  assert.throws(() => changed.create('negative'), /changes meaning/);
  const reordered = defineBrand(id, { schema: z.codec(z.string(), z.record(z.string(), z.number()), {
    decode: text => text === 'ab' ? { b: 1, a: 1 } : { a: 1, b: 1 },
    encode: record => Object.keys(record).join(''),
  }) });
  assert.throws(() => reordered.create('ab'), /changes representation/);
});

// Regression: callback bugs during reverse encoding and replay must preserve the original exception.
test('encoder and replay programmer exceptions propagate', () => {
  const id = Symbol();
  const bug = new Error('callback bug');
  const encoder = defineBrand(id, { schema: z.codec(z.string(), z.string(), {
    decode: x => x, encode: () => { throw bug; },
  }) });
  assert.throws(() => encoder.codec.safeParse('x'), error => error === bug);
  const replay = defineBrand(id, { schema: z.codec(z.string(), z.string(), {
    decode: text => { if (text === 'wire') throw bug; return text; }, encode: () => 'wire',
  }) });
  assert.throws(() => replay.codec.safeParse('x'), error => error === bug);
});

// Regression: checking existing data must not turn a broken schema into a quiet false or a validation refusal.
test('programmer TypeErrors propagate from checks of existing data', () => {
  const typeBug = new TypeError('callback bug');
  let broken = false;
  const textIdentity = Symbol("Text");
  const Text = defineBrand(textIdentity, { schema: z.codec(z.string(), z.string(), {
    decode: x => x, encode: x => { if (broken) throw typeBug; return x; },
  }) });
  const value = Text.create('x');
  broken = true;
  assert.throws(() => Text.is(value), error => error === typeBug);
  assert.throws(() => Text.codec.out.safeParse(value), error => error === typeBug);
  assert.throws(() => z.safeEncode(Text.codec, value), error => error === typeBug);
});

test('checking canonical objects rejects fields a snapshot would omit or invoke', () => {
  const identity = Symbol('Item');
  const Item = defineBrand(identity, { schema: z.object({ note: z.string().optional() }) });
  for (const input of [Object.defineProperty({}, 'note', { value: 42 }), { get note() { return 'changes'; } }]) {
    assert.equal(Item.is(input), false);
    assert.equal(Item.codec.out.safeParse(input).success, false);
  }
  const input = { note: 'accepted' };
  const parsed = Item.codec.out.parse(input);
  input.note = 'changed';
  assert.equal(parsed.note, 'accepted');
  assert.ok(Object.isFrozen(parsed));
});

test('composed brand validation bounds repeated checks within one operation', () => {
  const id = Symbol('Leaf');
  let calls = 0;
  const Leaf = defineBrand(id, { schema: z.string().refine(() => { calls++; return true; }) });
  const middle = Symbol('Middle');
  const Middle = defineBrand(middle, { schema: z.object({ x: Leaf.codec }) });
  const outer = Symbol('Outer');
  const Outer = defineBrand(outer, { schema: z.object({ x: Middle.codec }) });
  Outer.create({ x: { x: 'a' } });
  assert.ok(calls > 0 && calls < 100, `leaf callback ran ${calls} times`);
});

test('safe brand checks redact decoder refusals when checking a candidate output', () => {
  const identity = Symbol('Even');
  const Even = defineBrand(identity, { schema: z.codec(z.string(), z.number().int(), {
    decode(text, ctx) {
      const value = Number(text);
      if (value % 2 === 0) return value;
      ctx.issues.push({ code: 'custom', input: text, message: 'private decoder detail' });
      return z.NEVER;
    },
    encode: String,
  }) });
  assert.equal(Even.create('2'), 2);
  assert.equal(Even.is(3), false);
  for (const result of [Even.codec.out.safeParse(3), z.safeEncode(Even.codec, 3 as never)]) {
    assert.equal(result.success, false);
    assert.doesNotMatch(result.error.message, /private decoder detail/);
  }
  assert.throws(() => Even.read(3 as never), TypeError);
});

test('canonical checks report unsupported encoder output as a schema error', () => {
  const id = Symbol('Broken');
  const Broken = defineBrand(id, { schema: z.codec(z.unknown(), z.string(), {
    decode: String, encode: () => new Date(),
  }) });
  assert.throws(() => Broken.is('value'), TypeError);
  assert.throws(() => Broken.codec.out.safeParse('value'), TypeError);
});
