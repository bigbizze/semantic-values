import { authorizePayment } from '../src/auth/authorized-payment.ts';
import { UserId } from '../src/domain/user-id.ts';
import { submitPayment } from '../src/payments/submit-payment.ts';

export async function run() {
  const actor = UserId.create('usr_a1');
  const authorized = await authorizePayment(actor, UserId.create('usr_b2'));
  submitPayment(authorized, UserId.create('usr_c3'), 500);
}
