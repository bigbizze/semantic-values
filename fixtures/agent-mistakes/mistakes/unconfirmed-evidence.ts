import { AuthorizedPayment, authorizePayment } from '../src/auth/authorized-payment.ts';
import { UserId } from '../src/domain/user-id.ts';

export function describeRefund(authorized: AuthorizedPayment, payee: UserId): string {
  const evidence = AuthorizedPayment.read(authorized);
  return `${evidence.actor} refunds ${UserId.read(payee)}`;
}

export async function run() {
  const actor = UserId.create('usr_a1');
  const authorized = await authorizePayment(actor, UserId.create('usr_b2'));
  describeRefund(authorized, UserId.create('usr_c3'));
}
