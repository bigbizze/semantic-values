import { z } from 'zod';
import { defineBrand } from 'semantic-values';

const userIdIdentity = Symbol('UserId');
export const UserId = defineBrand(userIdIdentity, { schema: z.string().regex(/^usr_[a-f0-9]+$/) });
export type UserId = ReturnType<typeof UserId.create>;
