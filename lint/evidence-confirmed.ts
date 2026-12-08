import { z } from 'zod';
import { dl, rule } from '@lintai/sdk';
import { globRows } from './globs.ts';

export const config = z.object({ exemptGlobs: z.array(z.string().min(1)).default([]) });

export default rule<z.infer<typeof config>>('semantic.evidence-confirmed')
  .version(1)
  .facts(({ env }) => ({ exempt_glob: globRows(env.exemptGlobs) }))
  .program(dl`
    Decl exempt_glob(Pattern) descr [extensional()].
    Decl exempt(File).
    exempt(File) :- ts.fn(_, File, _), exempt_glob(Pattern), lintai.glob(File, Pattern).
    Decl evidence_type(Type).
    evidence_type(Type) :-
      ts.type_named(Type, "semantic-values", "Brand"), ts.type_arg(Type, 2, Kind),
      ts.type_literal(Kind, /string, "process").
    Decl checks(Fn).
    checks(Fn) :-
      ts.site_owner(Site, Fn), ts.call_declaration(Site, Member),
      ts.declaration_member(Member, Owner, "confirm"), ts.declaration_origin(Owner, /package, "semantic-values").
    checks(Fn) :-
      ts.site_owner(Site, Fn), ts.call_declaration(Site, Member),
      ts.declaration_member(Member, Owner, "covers"), ts.declaration_origin(Owner, /package, "semantic-values").
    Decl violation(Fn, File, Name).
    violation(Fn, File, Name) :-
      ts.fn(Fn, File, Name), ts.fn_signature(Fn, Signature), ts.signature_param(Signature, _, Type),
      evidence_type(Type), !checks(Fn), !exempt(File).
  `)
  .report('violation')
  .message(row => `${row.Name} in ${row.File} accepts evidence but never calls confirm or covers on it`);
