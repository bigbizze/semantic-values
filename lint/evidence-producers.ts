import { z } from 'zod';
import { dl, rule } from '@lintai/sdk';
import { globRows, globs } from './globs.ts';

export const config = z.object({ producerGlobs: globs });

export default rule<z.infer<typeof config>>('semantic.evidence-producers')
  .version(1)
  .facts(({ env }) => ({ producer_glob: globRows(env.producerGlobs) }))
  .program(dl`
    Decl producer_glob(Pattern) descr [extensional()].
    Decl allowed(File).
    allowed(File) :- ts.site(_, File), producer_glob(Pattern), lintai.glob(File, Pattern).
    Decl violation(Site, File).
    violation(Site, File) :-
      ts.call_declaration(Site, Member), ts.declaration_member(Member, Owner, "establish"),
      ts.declaration_origin(Owner, /package, "semantic-values"),
      ts.site(Site, File), !allowed(File).
  `)
  .report('violation')
  .message(row => `${row.File} calls establish outside the configured evidence producers`);
