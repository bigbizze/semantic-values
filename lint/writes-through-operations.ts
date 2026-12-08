import { z } from 'zod';
import { dl, rule } from '@lintai/sdk';
import { resolveExportedDecl } from '@lintai/sdk/ts';
import { globRows, globs } from './globs.ts';

export const config = z.object({
  writes: z.array(z.union([
    z.object({ file: z.string().min(1), name: z.string().min(1) }).strict(),
    z.object({ file: z.string().min(1), type: z.string().min(1), member: z.string().min(1) }).strict(),
  ])).min(1),
  operationGlobs: globs,
});

type Write = z.infer<typeof config>['writes'][number];
const functionWrites = (writes: readonly Write[]) => writes.flatMap(write => 'name' in write ? [[write.file, write.name]] : []);
const memberWrites = (writes: readonly Write[]) => writes.flatMap(write => 'member' in write ? [write] : []);

export default rule<z.infer<typeof config>>('semantic.writes-through-operations')
  .version(4)
  .facts(({ env }) => ({
    write_decl: functionWrites(env.writes),
    write_owner_decl: memberWrites(env.writes).map(write => [write.file, write.type]),
    write_member: memberWrites(env.writes).map(write => [write.file, write.type, write.member]),
    operation_glob: globRows(env.operationGlobs),
  }))
  .program(dl`
    Decl write_decl(File, Name) descr [extensional()].
    Decl write_owner_decl(File, Type) descr [extensional()].
    Decl write_member(File, Type, Member) descr [extensional()].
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
    ${resolveExportedDecl({
      entries: 'write_owner_decl',
      space: dl.name('type'),
      kinds: [dl.name('interface'), dl.name('class')],
      target: 'write_owner',
      issue: 'write_owner_issue',
      uncertain: 'write_owner_uncertain',
    })}
    write_target(Member) :-
      write_owner(Owner), ts.declaration(Owner, Type, _), ts.declaration_origin(Owner, /source_file, File),
      write_member(File, Type, Name),
      ts.declaration_member(Member, Owner, Name).
    Decl write_member_found(File, Type, Name).
    write_member_found(File, Type, Name) :-
      write_owner(Owner), ts.declaration(Owner, Type, _), ts.declaration_origin(Owner, /source_file, File),
      write_member(File, Type, Name), ts.declaration_member(_, Owner, Name).
    Decl violation(Site, File).
    violation(Site, File) :-
      ts.call_declaration(Site, Target), write_target(Target), ts.site(Site, File), !allowed(File).
    Decl unresolved(Reason).
    unresolved(Reason) :- write_issue(Reason).
    unresolved(Reason) :- write_owner_issue(Reason).
    unresolved("missing member") :- write_member(File, Type, Name), !write_member_found(File, Type, Name).
  `)
  .report('violation', 'unresolved')
  .message(row => "Reason" in row
    ? `A configured write could not be resolved to an exported function, interface or class declaration: ${row["Reason"]}`
    : `${row.File} calls a configured write outside the operation modules`);
