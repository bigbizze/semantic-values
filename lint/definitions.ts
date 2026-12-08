import { z } from 'zod';
import { dl, rule } from '@lintai/sdk';
import { globRows, globs } from './globs.ts';

export const config = z.object({ definitionGlobs: globs });

export default rule<z.infer<typeof config>>('semantic.definitions')
  .version(1)
  .facts(({ env }) => ({ definition_glob: globRows(env.definitionGlobs) }))
  .program(dl`
    Decl definition_glob(Pattern) descr [extensional()].
    Decl allowed(File).
    allowed(File) :- ts.site(_, File), definition_glob(Pattern), lintai.glob(File, Pattern).
    Decl define_function(Name).
    define_function("defineBrand").
    define_function("defineMint").
    Decl violation(Site, File).
    violation(Site, File) :-
      ts.call_declaration(Site, Target), define_function(Name), ts.declaration(Target, Name, _),
      ts.declaration_origin(Target, /package, "semantic-values"),
      ts.site(Site, File), !allowed(File).
  `)
  .report('violation')
  .message(row => `${row.File} calls defineBrand or defineMint outside the configured definition modules`);
