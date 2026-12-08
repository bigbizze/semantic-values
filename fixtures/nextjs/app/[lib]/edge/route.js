import { adapters, wire } from '../../../lib/adapters.js';
import { attempt } from '../../../lib/attempt.js';

export const runtime = 'edge';

export async function GET(request, { params }) {
  const { lib } = await params;
  const loaded = await attempt(async () => {
    const adapter = adapters[lib];
    const value = adapter.decode(wire);
    return { is: adapter.is(value), read: adapter.read(value), json: attempt(() => JSON.stringify({ value })) };
  });
  return Response.json({ weakRef: typeof WeakRef, loaded });
}
