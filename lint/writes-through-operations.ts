import { z } from 'zod';
import { dl, rule } from '@lintai/sdk';
import { globRows, globs } from './globs.ts';

export const config = z.object({
  writes: z.array(z.object({ file: z.string().min(1), name: z.string().min(1) })).min(1),
  operationGlobs: globs,
});

export default rule<z.infer<typeof config>>('semantic.writes-through-operations')
  .version(1)
  .facts(({ env }) => ({
    write_decl: env.writes.map(write => [write.file, write.name]),
    operation_glob: globRows(env.operationGlobs),
  }))
  .program(dl`
    Decl write_decl(File, Name) descr [extensional()].
    Decl operation_glob(Pattern) descr [extensional()].
    Decl allowed(File).
    allowed(File) :- ts.site(_, File), operation_glob(Pattern), lintai.glob(File, Pattern).
    Decl write_target(Target).
    write_target(Target) :-
      write_decl(DeclFile, Name), ts.declaration(Target, Name, _),
      ts.declaration_origin(Target, /source_file, DeclFile).
    Decl violation(Site, File).
    violation(Site, File) :-
      ts.call_declaration(Site, Target), write_target(Target), ts.site(Site, File), !allowed(File).
  `)
  .expectNonEmpty('write_target')
  .report('violation')
  .message(row => `${row.File} calls a configured write outside the operation modules`);
