import { dl, rule } from '@lintai/sdk';

export default rule('semantic.evidence-producers')
  .version(1)
  .program(dl`
    Decl violation(Site, File).
    violation(Site, File) :-
      ts.call_declaration(Site, Member), ts.declaration_member(Member, Owner, "establish"),
      ts.declaration_origin(Owner, /package, "semantic-values"),
      ts.site(Site, File), lintai.not_glob(File, "src/auth/**").
  `)
  .report('violation')
  .message(row => `${row.File} establishes evidence outside src/auth`);
