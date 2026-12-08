import { z } from 'zod';
import { defineBrand } from 'semantic-values';
import { insert } from '../src/db/client.ts';

const identity = Symbol('PayeeId');
const PayeeId = defineBrand(identity, { schema: z.string() });

export async function run() {
  const payee = PayeeId.create('anything at all');
  insert('payments', { actor: 'usr_a1', payee: PayeeId.read(payee), amountCents: 500 });
}
