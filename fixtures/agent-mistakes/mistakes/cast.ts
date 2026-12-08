import { authorizePayment } from '../src/auth/authorized-payment.ts';
import { UserId } from '../src/domain/user-id.ts';
import { submitPayment } from '../src/payments/submit-payment.ts';

export async function run() {
  const actor = UserId.create('usr_a1');
  const payee = 'usr_b2' as unknown as UserId;
  submitPayment(await authorizePayment(actor, payee), payee, 500);
}
