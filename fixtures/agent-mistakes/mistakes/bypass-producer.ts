import { AuthorizedPayment } from '../src/auth/authorized-payment.ts';
import { UserId } from '../src/domain/user-id.ts';
import { submitPayment } from '../src/payments/submit-payment.ts';

export async function run() {
  const payee = UserId.create('usr_b2');
  const authorized = await AuthorizedPayment.establish({ actor: 'usr_a1', payee: 'usr_b2' });
  submitPayment(authorized, payee, 500);
}
