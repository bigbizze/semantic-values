import { authorizePayment } from '../src/auth/authorized-payment.ts';
import { UserId } from '../src/domain/user-id.ts';
import { submitPayment } from '../src/payments/submit-payment.ts';

export async function run() {
  const actor = UserId.create('usr_a1');
  const payee = UserId.create('usr_b2');
  // @ts-expect-error fixture: the probe records whether this line is a type error
  submitPayment({ actor: 'usr_a1', payee: 'usr_b2' }, payee, 500);
  void authorizePayment(actor, payee);
}
