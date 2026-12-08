import { z } from 'zod';
import type * as core from 'zod/v4/core';
import { cachedBrandCheck, canonical, dataOf, evidenceRuntime, expected, refusal, stable, verifiedSubject } from './runtime.js';
import { canonicalCopy, frozenCopy, equalData, SnapshotError, type PlainData } from './plain-data.js';

declare const nominal: unique symbol;
// Object spread copies public fields. Keep the nominal marker out of the spread type.
declare class Nominal<T, Id extends symbol, Kind> {
  protected readonly [nominal]: readonly [T, Id, Kind];
}
export type ReadonlyData<T> = T extends Nominal<unknown, symbol, unknown> ? T : { readonly [K in keyof T]: ReadonlyData<T[K]> };
// A brand is its frozen canonical data plus a type-only tag. A mint is an opaque local handle.
export type Brand<T, Id extends symbol> = ReadonlyData<T> & Nominal<T, Id, 'brand'>;
export type Mint<T, Id extends symbol> = Nominal<T, Id, 'mint'>;
export type SemanticCodec<Value, Wire> = z.ZodCodec<z.ZodCustom<ReadonlyData<Wire>, ReadonlyData<Wire>>, z.ZodCustom<Value, Value>>;
type MaybePromise<T> = T | PromiseLike<T>;
export type Decision = { ok: true } | { ok: false };
export type EvidenceDecision<E> = { ok: true; evidence: E } | { ok: false };
export type Verification<S> = { ok: true; subject: ReadonlyData<S> } | { ok: false };
export type BrandOptions<S extends core.$ZodType> = { schema: S };
export type LocalMintOptions<S extends core.$ZodType> = {
  schema: S; portable?: never;
  check(data: ReadonlyData<core.output<S>>): MaybePromise<Decision>;
};
export type PortableMintOptions<S extends core.$ZodType, E extends core.$ZodType> = {
  schema: S;
  check(data: ReadonlyData<core.output<S>>): MaybePromise<EvidenceDecision<core.input<E>>>;
  portable: {
    schema: E;
  } & (
    { async?: false; verify(evidence: ReadonlyData<core.output<E>>): Verification<core.output<S>> }
    | { async: true; verify(evidence: ReadonlyData<core.output<E>>): MaybePromise<Verification<core.output<S>>> }
  );
};
export interface BrandDefinition<T, Wire, Id extends symbol> {
  readonly codec: SemanticCodec<Brand<T, Id>, Wire>;
  create(input: unknown): Brand<T, Id>;
  read(value: Brand<T, Id>): ReadonlyData<T>;
  encode(value: Brand<T, Id>): ReadonlyData<Wire>;
  is(input: unknown): boolean;
}
export interface MintDefinition<T, Id extends symbol> {
  mint(input: unknown): Promise<Mint<T, Id>>;
  read(value: Mint<T, Id>): ReadonlyData<T>;
  is(input: unknown): input is Mint<T, Id>;
  covers(value: Mint<T, Id>, subject: ReadonlyData<T>): boolean;
  confirm(value: Mint<T, Id>, subject: ReadonlyData<T>): ReadonlyData<T>;
  readonly valueSchema: z.ZodCustom<Mint<T, Id>, Mint<T, Id>>;
}
export interface PortableMintDefinition<T, Wire, Id extends symbol> extends MintDefinition<T, Id> {
  readonly codec: SemanticCodec<Mint<T, Id>, Wire>;
  encode(value: Mint<T, Id>): ReadonlyData<Wire>;
}

type Identity<Id extends symbol> = symbol extends Id ? never : Id;
function removed(options: object) {
  if ('sensitive' in options) throw new TypeError('The sensitive option was removed in 0.3.0');
  if ('kind' in options) throw new TypeError('The kind option was removed in 0.3.0; use defineBrand or defineMint');
}
type NonNullableOutput<S extends core.$ZodType> = null extends core.output<S> ? never : undefined extends core.output<S> ? never : S;
export function defineBrand<S extends core.$ZodType, Id extends symbol>(identity: Identity<Id>, options: BrandOptions<NonNullableOutput<S>>): BrandDefinition<core.output<S>, core.input<S>, Id> {
  void identity;
  removed(options);
  if ('check' in options || 'portable' in options || 'establish' in options) throw new TypeError('Brands have no check; use defineMint');
  return dataDefinition<S, Id>(options.schema);
}
export function defineMint<S extends core.$ZodType, E extends core.$ZodType, Id extends symbol>(identity: Identity<Id>, options: PortableMintOptions<S, E>): PortableMintDefinition<core.output<S>, core.input<E>, Id>;
export function defineMint<S extends core.$ZodType, Id extends symbol>(identity: Identity<Id>, options: LocalMintOptions<S>): MintDefinition<core.output<S>, Id>;
export function defineMint<S extends core.$ZodType, E extends core.$ZodType, Id extends symbol>(identity: Id, options: LocalMintOptions<S> | PortableMintOptions<S, E>) {
  removed(options);
  if (typeof options.check !== 'function') throw new TypeError('defineMint requires a check function');
  return mintDefinition<S, E, Id>(identity.description ?? 'unnamed', options);
}

function dataDefinition<S extends core.$ZodType, Id extends symbol>(schema: S) {
  type Value = Brand<core.output<S>, Id>;
  const decode = cachedBrandCheck(frozenCopy, input => {
    const { data } = stable(schema, input);
    if (data === null) throw new TypeError('Brand schema returned null');
    return data;
  });
  const check = cachedBrandCheck(canonicalCopy, data => canonical(schema, data));
  function inspect(value: unknown) {
    if (value === null) return undefined;
    try { return check(value); }
    catch (error) { if (error instanceof SnapshotError) return undefined; throw error; }
  }
  const valueSchema = z.custom<Value>().check(context => {
    const result = inspect(context.value);
    if (result) context.value = result.data as unknown as Value;
    else context.issues.push({ code: 'custom', input: undefined, message: 'Expected canonical brand data' });
  });
  function checked(value: unknown) {
    const result = inspect(value);
    if (!result) throw new TypeError('Expected canonical brand data');
    return result;
  }
  const codec: SemanticCodec<Value, core.input<S>> = z.codec(z.custom<ReadonlyData<core.input<S>>>(), valueSchema, {
    decode(input, context) {
      try { return decode(input) as unknown as Value; }
      catch (error) {
        if (!expected(error)) throw error;
        context.issues.push({ code: 'custom', input: undefined, message: 'Invalid brand value' });
        return z.NEVER;
      }
    },
    encode(value, context) {
      const result = inspect(value);
      if (!result) { context.issues.push({ code: 'custom', input: undefined, message: 'Expected canonical brand data' }); return z.NEVER; }
      return result.wire;
    },
  });
  return Object.freeze({
    codec,
    create: (input: unknown) => codec.parse(input),
    read: (value: Value) => checked(value).data,
    encode: (value: Value) => checked(value).wire,
    is: (input: unknown): boolean => inspect(input) !== undefined,
  });
}

function succeeded<T extends Decision>(result: T): result is Extract<T, { ok: true }> {
  const ok = result?.ok;
  if (ok !== true && ok !== false) throw new TypeError('Check must return an explicit decision');
  return ok;
}
function mintDefinition<S extends core.$ZodType, E extends core.$ZodType, Id extends symbol>(name: string, options: LocalMintOptions<S> | PortableMintOptions<S, E>) {
  const { schema, check, portable } = options;
  type Value = Mint<core.output<S>, Id>;
  const values = evidenceRuntime<core.output<S>, Value, core.input<E>>(name);
  function covers(value: Value, subject: unknown): boolean {
    const data = values.read(value);
    try { return equalData(data as PlainData, canonicalCopy(subject)); }
    catch (error) { if (expected(error)) return false; throw error; }
  }
  function confirm(value: Value, subject: unknown) {
    if (!covers(value, subject)) refusal('Mint does not cover this subject');
    return values.read(value);
  }
  const access = { read: values.read, is: values.is, valueSchema: values.valueSchema, covers, confirm };
  if (!portable) {
    return Object.freeze({ ...access, async mint(input: unknown): Promise<Value> {
      try {
        const data = dataOf(schema, input);
        if (!succeeded(await check(data))) refusal('Check refused');
        return values.issue(data, undefined as unknown as ReadonlyData<core.input<E>>);
      } catch (error) { if (expected(error)) refusal(); throw error; }
    } });
  }
  // Capture trusted callbacks once; mutating the options object cannot replace them.
  const { schema: evidenceSchema, verify, async: asynchronous = false } = portable;
  function reconstruct(input: unknown) {
    const { data: evidence, wire } = stable(evidenceSchema, input);
    function verified(result: Verification<core.output<S>>) {
      if (!succeeded(result)) refusal('Evidence refused');
      return { data: verifiedSubject(schema, result.subject), wire };
    }
    const result = verify(evidence);
    if (asynchronous) return (async () => verified(await result))();
    if (typeof (result as Partial<PromiseLike<unknown>>)?.then === 'function') {
      void Promise.resolve(result).catch(() => {});
      throw new TypeError('Async verification requires portable.async: true');
    }
    return verified(result as Verification<core.output<S>>);
  }
  const codec = values.codec(input => {
    const result = reconstruct(input);
    return result instanceof Promise ? result.then(({ data, wire }) => values.issue(data, wire)) : values.issue(result.data, result.wire);
  }, asynchronous);
  return Object.freeze({ ...access, codec, encode: values.encode, async mint(input: unknown): Promise<Value> {
    try {
      const data = dataOf(schema, input);
      const result = await check(data);
      if (!succeeded(result)) refusal('Check refused');
      if (!('evidence' in result)) throw new TypeError('A successful portable check must return evidence');
      const verified = await reconstruct(result.evidence);
      if (!equalData(data as PlainData, verified.data as PlainData)) refusal('Evidence subject differs from the minted subject');
      return values.issue(data, verified.wire);
    } catch (error) { if (expected(error)) refusal(); throw error; }
  } });
}
