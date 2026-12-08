import { z } from 'zod';
import { defineSemantic } from 'semantic-values';

export const evaluation = `sv-${Math.random().toString(36).slice(2, 8)}`;

const userIdIdentity = Symbol('UserId');
const UserId = defineSemantic(userIdIdentity, { schema: z.string().toLowerCase().regex(/^usr_[a-f0-9]+$/) });

const approvedIdentity = Symbol('Approved');
const Approved = defineSemantic(approvedIdentity, {
  kind: 'process',
  schema: z.object({ subject: z.string() }),
  establish: () => ({ ok: true }),
});

export const sv = {
  name: 'semantic-values',
  evaluation,
  decode: wire => UserId.create(wire),
  encode: value => UserId.encode(value),
  read: value => UserId.read(value),
  is: value => UserId.is(value),
  evidence: subject => Approved.establish({ subject }),
  readEvidence: value => Approved.read(value),
  isEvidence: value => Approved.is(value),
};
