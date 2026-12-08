# semantic-values

Use Zod schemas to define brands and mints in TypeScript. A brand holds validated, frozen data. A mint is a local handle that records a successful check for a specific subject.

Install on Node.js 22 or newer:

```sh
npm install semantic-values zod
```

```ts
import { z } from 'zod';
import { defineBrand } from 'semantic-values';

const skuIdentity = Symbol('Sku');
const Sku = defineBrand(skuIdentity, {
  schema: z.string().toUpperCase().regex(/^[A-Z]{2}-[0-9]{3}$/),
});
type Sku = ReturnType<typeof Sku.create>;

const sku = Sku.create('ab-123'); // 'AB-123'
Sku.is(sku);                      // true
```

Use `defineMint` when an operation needs evidence that a check ran. Call `confirm(mint, subject)` before acting on the subject. To send a mint between processes, define how to encode and verify its evidence.

See the [API reference](docs/API.md) for construction, codecs and migration from 0.2.0. For an example of restricting mint calls in an application, see [Using lintai with semantic-values](docs/LINT.md).
