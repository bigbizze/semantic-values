import { dl, rule } from '@lintai/sdk';

export default rule('semantic.definitions-in-declared-modules')
  .version(1)
  .program(dl`
    Decl violation(Site, File).
    violation(Site, File) :-
      ts.call_declaration(Site, Target), ts.declaration(Target, "defineSemantic", _),
      ts.declaration_origin(Target, /package, "semantic-values"),
      ts.site(Site, File), lintai.not_glob(File, "src/domain/**"), lintai.not_glob(File, "src/auth/**").
  `)
  .report('violation')
  .message(row => `${row.File} defines a semantic type outside src/domain or src/auth`);
