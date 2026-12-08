import { z } from 'zod';
import { defineBrand, defineMint } from 'semantic-values';

export const evaluation = `sv-${Math.random().toString(36).slice(2, 8)}`;

const userIdIdentity = Symbol('UserId');
const UserId = defineBrand(userIdIdentity, { schema: z.string().toLowerCase().regex(/^usr_[a-f0-9]+$/) });

const approvedIdentity = Symbol('Approved');
const Approved = defineMint(approvedIdentity, {
  schema: z.object({ subject: z.string() }),
  check: () => ({ ok: true }),
});

export const sv = {
  name: 'semantic-values',
  evaluation,
  decode: wire => UserId.create(wire),
  encode: value => UserId.encode(value),
  read: value => UserId.read(value),
  is: value => UserId.is(value),
  evidence: subject => Approved.mint({ subject }),
  readEvidence: value => Approved.read(value),
  isEvidence: value => Approved.is(value),
};
