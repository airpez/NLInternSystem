export function ownerFilterOptions(activeAdminNames: string[]) {
  const names = [...new Set(activeAdminNames.map((name) => name.trim()).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b),
  );
  return ["Unassigned", ...names];
}
