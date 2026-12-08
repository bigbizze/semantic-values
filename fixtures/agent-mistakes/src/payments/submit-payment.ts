import { insert } from '../db/client.ts';
import { AuthorizedPayment } from '../auth/authorized-payment.ts';
import { UserId } from '../domain/user-id.ts';

export function submitPayment(authorized: AuthorizedPayment, payee: UserId, amountCents: number): void {
  const evidence = AuthorizedPayment.read(authorized);
  if (evidence.payee !== UserId.read(payee)) throw new Error('Evidence covers a different payee');
  insert('payments', { actor: evidence.actor, payee: evidence.payee, amountCents });
}
