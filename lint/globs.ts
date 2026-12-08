import { z } from 'zod';

export const globs = z.array(z.string().min(1)).min(1);

export function globRows(patterns: readonly string[]): string[][] {
  return patterns.map(pattern => [pattern]);
}
