/** Resolve the teams assigned to an item. Old items belong to their storage team. */
export function effectiveItemTeams(value: unknown, storageTeamId: string): string[] {
  if (value === undefined) return storageTeamId ? [storageTeamId] : [];
  if (!Array.isArray(value)) return [];
  const teams: string[] = [];
  for (const id of value) {
    if (typeof id === 'string' && id && teams.indexOf(id) < 0) teams.push(id);
  }
  return teams;
}

/** Keep prior assignments outside the caller's roster, and validate every new choice. */
export function mergeItemTeamSelection(previous: string[], selected: unknown, accessible: string[], allowEmpty = false): string[] {
  if (!Array.isArray(selected) || selected.some(id => typeof id !== 'string' || !id || accessible.indexOf(id) < 0)) {
    throw new Error('Select only teams you can access.');
  }

  const result = previous.filter(id => accessible.indexOf(id) < 0);
  for (const id of selected) if (result.indexOf(id) < 0) result.push(id);
  if (!result.length && !allowEmpty) throw new Error('Select at least one team for this item.');
  return result;
}

/** Check team visibility. Private meeting records need an explicit disclosure. */
export function canAccessMappedItem(
  item: {assignedTeamIds?: unknown; meetingId?: string; personal?: boolean},
  storageTeamId: string,
  selectedTeamId: string,
  accessible: string[],
  privateAllowed = false,
  allowMappedPrivate = false
): boolean {
  if (accessible.indexOf(selectedTeamId) < 0 || item.personal === true) return false;
  if (item.meetingId) {
    if (storageTeamId === selectedTeamId && privateAllowed) return true;
    return allowMappedPrivate && Array.isArray(item.assignedTeamIds) && effectiveItemTeams(item.assignedTeamIds, storageTeamId).indexOf(selectedTeamId) >= 0;
  }
  return effectiveItemTeams(item.assignedTeamIds, storageTeamId).indexOf(selectedTeamId) >= 0;
}
