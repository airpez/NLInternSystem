import { getSql } from "@/db";

export type PositionAlert = {
  ready: boolean;
  ownerAdminId: string | null;
  notifyThreshold: number | null;
};

async function columns() {
  const rows = await getSql()<{ column_name: string }[]>`
    select column_name from information_schema.columns
    where table_schema = 'public'
      and table_name = 'positions'
      and column_name in ('owner_admin_id', 'notify_threshold')
  `;
  const names = new Set(rows.map((row) => row.column_name));
  return { owner: names.has("owner_admin_id"), threshold: names.has("notify_threshold") };
}

export async function readPositionAlert(positionId: string): Promise<PositionAlert> {
  const present = await columns();
  if (!present.owner && !present.threshold) {
    return { ready: false, ownerAdminId: null, notifyThreshold: null };
  }
  const sql = getSql();
  if (present.owner && present.threshold) {
    const rows = await sql<{ owner_admin_id: string | null; notify_threshold: number | null }[]>`
      select owner_admin_id, notify_threshold from public.positions where id = ${positionId} limit 1
    `;
    return {
      ready: true,
      ownerAdminId: rows[0]?.owner_admin_id ?? null,
      notifyThreshold: rows[0]?.notify_threshold ?? null,
    };
  }
  if (present.owner) {
    const rows = await sql<{ owner_admin_id: string | null }[]>`
      select owner_admin_id from public.positions where id = ${positionId} limit 1
    `;
    return { ready: true, ownerAdminId: rows[0]?.owner_admin_id ?? null, notifyThreshold: null };
  }
  const rows = await sql<{ notify_threshold: number | null }[]>`
    select notify_threshold from public.positions where id = ${positionId} limit 1
  `;
  return { ready: true, ownerAdminId: null, notifyThreshold: rows[0]?.notify_threshold ?? null };
}

export async function writePositionAlert(
  positionId: string,
  input: { ownerAdminId: string | null; notifyThreshold: number | null },
) {
  const present = await columns();
  if (!present.owner && !present.threshold) return { ready: false };
  const sql = getSql();
  if (present.owner && present.threshold) {
    await sql`
      update public.positions
      set owner_admin_id = ${input.ownerAdminId}, notify_threshold = ${input.notifyThreshold}, updated_at = now()
      where id = ${positionId}
    `;
  } else if (present.owner) {
    await sql`
      update public.positions set owner_admin_id = ${input.ownerAdminId}, updated_at = now() where id = ${positionId}
    `;
  } else {
    await sql`
      update public.positions set notify_threshold = ${input.notifyThreshold}, updated_at = now() where id = ${positionId}
    `;
  }
  return { ready: true };
}

/** Copies the position owner onto a new application. Skips when the column is missing. */
export async function copyPositionOwner(applicationId: string) {
  const present = await columns();
  if (!present.owner) return;
  await getSql()`
    update public.applications as application
    set owner_admin_id = position.owner_admin_id
    from public.positions as position
    where application.id = ${applicationId}
      and position.id = application.position_id
      and application.owner_admin_id is null
      and position.owner_admin_id is not null
  `;
}
