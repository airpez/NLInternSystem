import { getSql } from "@/db";

/** Missing column, or a blank threshold, means the caller should use 80. */
export async function readNotifyThresholds(): Promise<Map<string, number | null>> {
  const sql = getSql();
  const columns = await sql`
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'positions'
      and column_name = 'notify_threshold'
  `;
  if (columns.length === 0) return new Map();
  const rows = await sql<{ id: string; notify_threshold: number | null }[]>`
    select id, notify_threshold from public.positions
  `;
  return new Map(rows.map((row) => [row.id, row.notify_threshold]));
}
