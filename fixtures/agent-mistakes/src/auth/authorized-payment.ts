import { z } from 'zod';
import { defineMint } from 'semantic-values';
import { UserId } from '../domain/user-id.ts';

const roles: Record<string, string[]> = { usr_a1: ['payments:send'] };

const authorizedPaymentIdentity = Symbol('AuthorizedPayment');
export const AuthorizedPayment = defineMint(authorizedPaymentIdentity, {
  schema: z.object({ actor: z.string(), payee: z.string() }),
  check: ({ actor }) => ({ ok: roles[actor]?.includes('payments:send') ?? false }),
});
export type AuthorizedPayment = Awaited<ReturnType<typeof AuthorizedPayment.mint>>;

export function authorizePayment(actor: UserId, payee: UserId): Promise<AuthorizedPayment> {
  return AuthorizedPayment.mint({ actor: UserId.read(actor), payee: UserId.read(payee) });
}
