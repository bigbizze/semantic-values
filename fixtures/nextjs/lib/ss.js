import { z } from 'zod';
import { defineMint, defineSeal } from 'sealed-semantics';

export const evaluation = `ss-${Math.random().toString(36).slice(2, 8)}`;

const UserId = defineSeal({
  key: id => id,
  name: 'fixture/user-id',
  schema: z.string().toLowerCase().regex(/^usr_[a-f0-9]+$/),
})
  .view({ id: id => id })
  .seal();

const Approved = defineMint({
  name: 'fixture/approved',
  mint: input => ({ ok: true, value: { subject: input.subject } }),
})
  .view({ subject: value => value.subject })
  .seal();

export const ss = {
  name: 'sealed-semantics',
  evaluation,
  decode: wire => z.decode(UserId.codec, wire),
  encode: value => z.encode(UserId.codec, value),
  read: value => UserId.read(value).id,
  is: value => UserId.is(value),
  evidence: async subject => {
    const result = Approved.mint({ subject });
    if (!result.ok) throw new Error('mint refused');
    return result.value;
  },
  readEvidence: value => Approved.read(value),
  isEvidence: value => Approved.is(value),
};
