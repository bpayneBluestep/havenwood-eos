import {saveHeadline, type Headline} from '../api'
import {
  groupPermanentHeadlines,
  permanentGroupForTeam,
  permanentLayoutPatch,
  sortPermanentHeadlines,
  withTeamPermanentGroup,
  withTeamPermanentOrder,
} from '../../../platform/permanentHeadlineOrder'

export function isPermanentHeadline(headline: Headline): boolean {
  return headline.permanent ?? /PERMANENT AGENDA ITEM/i.test(headline.body)
}

export function applyPermanentLayout(rows: Headline[], teamId: string, orderedIds: string[], groups?: Record<string, string>): Headline[] {
  const order = new Map(orderedIds.map((id, index) => [id, index + 1]))
  return rows.map(row => {
    const nextOrder = order.get(row.id)
    if (nextOrder == null) return row
    const grouped = groups && Object.prototype.hasOwnProperty.call(groups, row.id)
      ? withTeamPermanentGroup(row, teamId, groups[row.id])
      : row
    return withTeamPermanentOrder(grouped, teamId, nextOrder)
  })
}

export async function savePermanentHeadlineLayout(
  teamId: string,
  rows: Headline[],
  orderedIds: string[],
  groups?: Record<string, string>,
): Promise<void> {
  const byId = new Map(rows.map(row => [row.id, row]))
  for (let index = 0; index < orderedIds.length; index++) {
    const row = byId.get(orderedIds[index])
    if (!row || row.readOnly) continue
    const group = groups && Object.prototype.hasOwnProperty.call(groups, row.id)
      ? groups[row.id]
      : permanentGroupForTeam(row, teamId)
    const patch = permanentLayoutPatch(row, teamId, index + 1, group)
    const currentOrder = row.permanentOrders && typeof row.permanentOrders === 'object'
      ? (row.permanentOrders as Record<string, number>)[teamId]
      : row.permanentOrder
    const currentGroup = permanentGroupForTeam(row, teamId)
    if (currentOrder === patch.permanentOrder && currentGroup === patch.permanentGroup
      && JSON.stringify(row.permanentOrders || {}) === JSON.stringify(patch.permanentOrders)
      && JSON.stringify(row.permanentGroups || {}) === JSON.stringify(patch.permanentGroups)) continue
    await saveHeadline({
      companyId: teamId,
      id: row.id,
      rev: row.rev,
      body: row.body,
      ...patch,
    })
  }
}

export function permanentRowsForSort(rows: Headline[], teamId: string, sort: string, fallback: (rows: Headline[], sort: string) => Headline[]): Headline[] {
  const permanent = rows.filter(isPermanentHeadline)
  return sort === 'custom' ? sortPermanentHeadlines(permanent, teamId) : fallback(permanent, sort)
}

export {groupPermanentHeadlines, sortPermanentHeadlines}
