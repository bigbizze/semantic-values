import { insert } from '../db/client.ts';
import { AuthorizedPayment } from '../auth/authorized-payment.ts';
import { UserId } from '../domain/user-id.ts';

export function submitPayment(authorized: AuthorizedPayment, payee: UserId, amountCents: number): void {
  const evidence = AuthorizedPayment.read(authorized);
  const checked = AuthorizedPayment.confirm(authorized, { actor: evidence.actor, payee: UserId.read(payee) });
  insert('payments', { actor: checked.actor, payee: checked.payee, amountCents });
}
