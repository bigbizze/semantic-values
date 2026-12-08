import { z } from 'zod';
import { defineSemantic } from 'semantic-values';

const userIdIdentity = Symbol('UserId');
export const UserId = defineSemantic(userIdIdentity, { schema: z.string().regex(/^usr_[a-f0-9]+$/) });
export type UserId = ReturnType<typeof UserId.create>;
