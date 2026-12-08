import { z } from 'zod';
import { defineSemantic } from 'semantic-values';
import { UserId } from '../domain/user-id.ts';

const roles: Record<string, string[]> = { usr_a1: ['payments:send'] };

const authorizedPaymentIdentity = Symbol('AuthorizedPayment');
export const AuthorizedPayment = defineSemantic(authorizedPaymentIdentity, {
  kind: 'process',
  schema: z.object({ actor: z.string(), payee: z.string() }),
  establish: ({ actor }) => ({ ok: roles[actor]?.includes('payments:send') ?? false }),
});
export type AuthorizedPayment = Awaited<ReturnType<typeof AuthorizedPayment.establish>>;

export function authorizePayment(actor: UserId, payee: UserId): Promise<AuthorizedPayment> {
  return AuthorizedPayment.establish({ actor: UserId.read(actor), payee: UserId.read(payee) });
}
