# Using lintai with semantic-values

Suppose your application exposes `authorizePayment()` and keeps its mint producers in `src/auth/`. Any module that imports the definition can call `.mint()` directly. To report those calls during development, add a rule to the application.

Install the tools in the application workspace:

```sh
npm install --save-dev @lintai/cli@0.11.2 @lintai/sdk@0.11.2
```

Save this example as `rules/mint-producers.ts`. Change the path pattern to match the modules that may call `.mint()`.

```ts
import { dl, rule } from '@lintai/sdk';

export default rule('app.mint-producers')
  .version(1)
  .program(dl`
    Decl violation(Site, File).
    violation(Site, File) :-
      ts.call_declaration(Site, Member), ts.declaration_member(Member, Owner, "mint"),
      ts.declaration_origin(Owner, /package, "semantic-values"),
      ts.site(Site, File), !lintai.glob(File, "src/auth/**").
  `)
  .report('violation')
  .message(row => `${row.File} calls mint outside src/auth/`);
```

Register the rule in the application's `lintai.toml` and run `npx lintai --workspace-root .`.

```toml
[rules]
entries = ["rules/mint-producers.ts"]
```

This rule checks direct calls that TypeScript can resolve. Keep required runtime checks in the mint definition itself.
