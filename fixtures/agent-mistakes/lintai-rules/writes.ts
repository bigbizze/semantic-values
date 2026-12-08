import { dl, rule } from '@lintai/sdk';

export default rule('data.writes-through-operations')
  .version(1)
  .program(dl`
    Decl violation(Site, File).
    violation(Site, File) :-
      ts.call_declaration(Site, Target), ts.declaration(Target, "insert", _),
      ts.declaration_origin(Target, /source_file, "src/db/client.ts"),
      ts.site(Site, File), lintai.not_glob(File, "src/payments/**").
  `)
  .report('violation')
  .message(row => `${row.File} writes to the database outside an operation module`);
