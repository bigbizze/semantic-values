export const rows: { table: string; row: unknown }[] = [];

export function insert(table: string, row: unknown): void {
  rows.push({ table, row });
}
