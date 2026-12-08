import { z } from 'zod';
import * as core from 'zod/v4/core';
import { frozenCopy, SnapshotError, equalData, type PlainData } from './plain-data.js';
import type { ReadonlyData, SemanticCodec } from './semantic.js';

export function refusal(message = 'Invalid semantic value'): never {
  throw new z.ZodError([{ code: 'custom', path: [], message }]);
}
export function expected(error: unknown): boolean {
  return error instanceof core.$ZodError || error instanceof SnapshotError;
}
export function snapshotOutput(value: unknown): PlainData {
  try { return frozenCopy(value); }
  catch (error) {
    if (!(error instanceof SnapshotError)) throw error;
    throw new TypeError('Schema returned unsupported plain data');
  }
}
export function dataOf<S extends core.$ZodType>(schema: S, input: unknown): ReadonlyData<core.output<S>> {
  return snapshotOutput(core.parse(schema, frozenCopy(input))) as ReadonlyData<core.output<S>>;
}
export function stable<S extends core.$ZodType>(schema: S, input: unknown) {
  const data = dataOf(schema, input);
  let wire: PlainData, replay: PlainData, reencoded: PlainData;
  try {
    wire = frozenCopy(core.encode(schema, data as core.output<S>), true);
    replay = frozenCopy(core.parse(schema, wire));
    reencoded = frozenCopy(core.encode(schema, replay as core.output<S>), true);
  } catch (error) {
    if (!expected(error)) throw error;
    throw new TypeError('Semantic schema must encode and reconstruct supported plain data');
  }
  if (!equalData(data as PlainData, replay)) throw new TypeError('Semantic schema changes meaning on reconstruction');
  if (!equalData(wire, reencoded)) throw new TypeError('Semantic schema changes representation on reconstruction');
  return { data, wire: wire as ReadonlyData<core.input<S>> };
}

// Nested brand codecs repeat the same checks during an enclosing schema's replay.
// Keep successful results only until that synchronous validation returns.
let activeChecks: Map<symbol, Map<string, unknown>> | undefined;
export function cachedBrandCheck<R>(snapshot: (value: unknown) => PlainData, check: (data: PlainData) => R) {
  const id = Symbol();
  return (value: unknown): R => {
    const data = snapshot(value);
    if (!activeChecks) {
      activeChecks = new Map();
      try { return check(data); }
      finally { activeChecks = undefined; }
    }
    // JSON preserves snapshot key order. Escape the sentinel used for signed zero.
    const key = JSON.stringify(data, (_, item: unknown) => {
      if (Object.is(item, -0)) return '\0';
      return typeof item === 'string' && item.startsWith('\0') ? '\0' + item : item;
    });
    let results = activeChecks.get(id);
    if (!results) activeChecks.set(id, results = new Map());
    if (results.has(key)) return results.get(key) as R;
    const result = check(data);
    results.set(key, result);
    return result;
  };
}

// Canonical output: the value re-encodes and reconstructs to exactly itself.
export function canonical<S extends core.$ZodType>(schema: S, original: PlainData): { data: ReadonlyData<core.output<S>>; wire: ReadonlyData<core.input<S>> } | undefined {
  try {
    const encoded = frozenCopy(core.encode(schema, original as core.output<S>), true);
    const result = stable(schema, encoded);
    return equalData(original, result.data as PlainData) ? result : undefined;
  } catch (error) {
    if (expected(error)) return undefined;
    throw error;
  }
}

export function verifiedSubject<S extends core.$ZodType>(schema: S, subject: ReadonlyData<core.output<S>>): ReadonlyData<core.output<S>> {
  const result = canonical(schema, snapshotOutput(subject));
  if (!result) refusal('Verification must return the exact canonical subject');
  return result.data;
}

const mintName = Symbol.for('semantic-values.mint-name');

export function evidenceRuntime<T, Value extends object, Wire>(name: string) {
  const members = new WeakMap<object, { data: ReadonlyData<T>; wire: ReadonlyData<Wire> }>();
  function is(value: unknown): value is Value {
    return typeof value === 'object' && value !== null && members.has(value);
  }
  function unknownMessage(value: unknown): string {
    const other = typeof value === 'object' && value !== null ? (value as Record<symbol, unknown>)[mintName] : undefined;
    if (other !== name) return 'Expected local mint';
    return `This ${name} mint belongs to a different definition. Another copy of the module, such as a separate Next.js server bundle, can cause this. Create and confirm a mint in the same module copy, or use a portable mint and decode its evidence on the other side.`;
  }
  function member(value: Value) {
    const retained = typeof value === 'object' && value !== null ? members.get(value) : undefined;
    if (!retained) throw new TypeError(unknownMessage(value));
    return retained;
  }
  function refuse(): never {
    throw new TypeError('Mints cannot be serialized implicitly; send the subject or call Type.encode deliberately');
  }
  const prototype = Object.freeze(Object.create(null, { toJSON: { value: refuse }, [mintName]: { value: name } }));
  const valueSchema = z.custom<Value>().check(context => {
    if (!is(context.value)) context.issues.push({ code: 'custom', input: undefined, message: unknownMessage(context.value) });
  });
  function issue(data: ReadonlyData<T>, wire: ReadonlyData<Wire>): Value {
    const value = Object.freeze(Object.create(prototype)) as Value;
    members.set(value, { data, wire });
    return value;
  }
  function codec(construct: (input: unknown) => Value | Promise<Value>, asynchronous: boolean): SemanticCodec<Value, Wire> {
    const input = z.custom<ReadonlyData<Wire>>();
    // Native Zod check stops sync parsing before any async verifier can start or reject.
    const guardedInput = asynchronous ? input.check(async () => {}) : input;
    return z.codec(guardedInput, valueSchema, {
      decode(input, context) {
        function invalid(error: unknown): never {
          if (!expected(error)) throw error;
          context.issues.push({ code: 'custom', input: undefined, message: 'Invalid semantic value' });
          return z.NEVER;
        }
        try {
          const result = construct(input);
          return result instanceof Promise ? result.catch(invalid) : result;
        } catch (error) { return invalid(error); }
      },
      encode(value, context) {
        // Refined-union canaries may skip output checks, so this guard is also required.
        if (!is(value)) {
          context.issues.push({ code: 'custom', input: undefined, message: 'Expected local mint' });
          return z.NEVER;
        }
        return member(value).wire;
      },
    });
  }
  return { issue, is, valueSchema, codec, read: (value: Value) => member(value).data, encode: (value: Value) => member(value).wire };
}
