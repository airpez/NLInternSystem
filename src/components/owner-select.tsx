"use client";

export function OwnerSelect({
  action,
  ownerId,
  admins,
  saved,
}: {
  action: (formData: FormData) => void | Promise<void>;
  ownerId: string | null;
  admins: { id: string; name: string }[];
  saved: boolean;
}) {
  return (
    <form action={action} className="space-y-1">
      <select
        name="ownerId"
        aria-label="Owner"
        defaultValue={ownerId ?? ""}
        className="h-9 w-full rounded-[4px] border border-border bg-white px-3 text-sm"
        onChange={(event) => event.currentTarget.form?.requestSubmit()}
      >
        <option value="">Unassigned</option>
        {admins.map((admin) => (
          <option key={admin.id} value={admin.id}>
            {admin.name}
          </option>
        ))}
      </select>
      {saved ? <p className="text-xs text-muted">Saved</p> : null}
    </form>
  );
}
