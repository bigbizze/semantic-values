import { z } from 'zod';
import { dl, rule } from '@lintai/sdk';
import { resolveExportedDecl } from '@lintai/sdk/ts';
import { globRows, globs } from './globs.ts';

export const config = z.object({
  writes: z.array(z.object({ file: z.string().min(1), name: z.string().min(1) })).min(1),
  operationGlobs: globs,
});

export default rule<z.infer<typeof config>>('semantic.writes-through-operations')
  .version(2)
  .facts(({ env }) => ({
    write_decl: env.writes.map(write => [write.file, write.name]),
    operation_glob: globRows(env.operationGlobs),
  }))
  .program(dl`
    Decl write_decl(File, Name) descr [extensional()].
    Decl operation_glob(Pattern) descr [extensional()].
    Decl allowed(File).
    allowed(File) :- ts.site(_, File), operation_glob(Pattern), lintai.glob(File, Pattern).
    ${resolveExportedDecl({
      entries: 'write_decl',
      space: dl.name('value'),
      kinds: [dl.name('function')],
      target: 'write_target',
      issue: 'write_issue',
      uncertain: 'write_uncertain',
    })}
    Decl violation(Site, File).
    violation(Site, File) :-
      ts.call_declaration(Site, Target), write_target(Target), ts.site(Site, File), !allowed(File).
    Decl unresolved(Reason).
    unresolved(Reason) :- write_issue(Reason).
  `)
  .report('violation', 'unresolved')
  .message(row => "Reason" in row
    ? `A configured write could not be resolved to an exported function declaration: ${row["Reason"]}`
    : `${row.File} calls a configured write outside the operation modules`);
