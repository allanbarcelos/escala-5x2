// "Desfazer" reverts one action only: edits made after it (by the time the user clicks) stay.

// Reverts only what the import did. The imported people and roles go away and the old ones
// come back; people or roles added after the import stay, and so does any other part of the
// form (hours, holidays…) edited after the import.
export function undoImport(before, imported, now) {
  const result = { ...now };
  for (const key of Object.keys(imported)) {
    if (now[key] === imported[key]) result[key] = before[key];
  }
  const addedAfter = (key) => {
    const known = new Set([...before[key], ...imported[key]].map((x) => x.id));
    return now[key].filter((x) => !known.has(x.id));
  };
  result.roles = [...before.roles, ...addedAfter('roles')];
  result.employees = [...before.employees, ...addedAfter('employees')];
  const roleIds = new Set(result.roles.map((r) => r.id));
  result.employees = result.employees.map((e) => (roleIds.has(e.roleId) ? e : { ...e, roleId: result.roles[0].id }));
  // Manual edits of the schedule only for people still on the list.
  const ids = new Set(result.employees.map((e) => e.id));
  result.overrides = Object.fromEntries(Object.entries(result.overrides ?? {}).filter(([id]) => ids.has(id)));
  return result;
}

// Puts back a removed role at its place and moves back the people who were moved out of it,
// unless they were moved again since. removed: the role; index: where it was; movedIds: people
// moved to `fallbackId`.
export function undoRoleRemoval(now, { role, index, movedIds, fallbackId }) {
  if (now.roles.some((r) => r.id === role.id)) return now;
  const moved = new Set(movedIds);
  return {
    ...now,
    roles: [...now.roles.slice(0, index), role, ...now.roles.slice(index)],
    employees: now.employees.map((e) => (moved.has(e.id) && e.roleId === fallbackId ? { ...e, roleId: role.id } : e)),
  };
}
