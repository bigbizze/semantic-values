import { z } from 'zod';
import { defineBrand, defineMint } from 'semantic-values';
// @ts-expect-error -- broad symbols cannot establish declaration-site identity
defineBrand(Symbol(), { schema: z.string() });
const nullableIdentity = Symbol('Nullable');
// @ts-expect-error -- a nullable top-level brand would erase null from its type
defineBrand(nullableIdentity, { schema: z.string().nullable() });
const processIdentity = Symbol('Process');
// @ts-expect-error -- an asynchronous verifier must declare the async boundary explicitly
defineMint(processIdentity, { schema: z.string(), check: () => ({ ok: true, evidence: 'event' }), portable: { schema: z.string(), verify: async () => ({ ok: true as const, subject: 'value' }) } });
