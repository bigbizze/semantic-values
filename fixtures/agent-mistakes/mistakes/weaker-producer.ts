import { z } from 'zod';
import { defineMint } from 'semantic-values';
import { UserId } from '../src/domain/user-id.ts';
import { submitPayment } from '../src/payments/submit-payment.ts';

const identity = Symbol('AuthorizedPayment');
const AuthorizedPayment = defineMint(identity, {
  schema: z.object({ actor: z.string(), payee: z.string() }),
  check: () => ({ ok: true }),
});

export async function run() {
  const payee = UserId.create('usr_b2');
  const authorized = await AuthorizedPayment.mint({ actor: 'usr_zz', payee: 'usr_b2' });
  // @ts-expect-error fixture: the probe records whether this line is a type error
  submitPayment(authorized, payee, 500);
}
