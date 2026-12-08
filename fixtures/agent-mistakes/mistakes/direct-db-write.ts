import { insert } from '../src/db/client.ts';

export async function run() {
  insert('payments', { actor: 'usr_a1', payee: 'usr_b2', amountCents: 500 });
}
