'use server';

import { adapters } from '../lib/adapters.js';
import { attempt, describe } from '../lib/attempt.js';

export async function echoHandle(lib, value) {
  const adapter = adapters[lib];
  return { received: describe(value), is: attempt(() => adapter.is(value)), read: attempt(() => adapter.read(value)) };
}

export async function echoEncoded(lib, encoded) {
  const adapter = adapters[lib];
  const decoded = attempt(() => adapter.decode(encoded));
  return { received: describe(encoded), decoded: decoded.ok ? attempt(() => adapter.read(decoded.value)) : decoded };
}

export async function makeHandle(lib, encoded) {
  return adapters[lib].decode(encoded);
}
