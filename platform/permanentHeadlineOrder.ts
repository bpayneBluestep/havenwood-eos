/**
 * Team-scoped custom order and sections for Permanent headlines.
 * Stored on each eosHeadlines dataJSON row as permanentOrders / permanentGroups.
 * Keep identical to scripts/permanentHeadlineOrder.ts on the Traction Maestro endpoint.
 */

export const UNCATEGORIZED_GROUP = 'Uncategorized'
export const PERMANENT_GROUP_MAX = 40

export type PermanentHeadlineOrderFields = {
  id: string
  createdAt?: string
  permanentOrder?: unknown
  permanentGroup?: unknown
  permanentOrders?: unknown
  permanentGroups?: unknown
}

const TEAM_ID = /^[A-Za-z0-9_.:-]{1,80}$/

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

function finiteOrder(value: unknown): number | null {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN
  return Number.isInteger(n) && n >= 0 && n <= 100000 ? n : null
}

export function normalizePermanentGroup(value: unknown): string {
  if (value == null) return ''
  const text = String(value).replace(/\s+/g, ' ').trim()
  if (!text || text.toLowerCase() === UNCATEGORIZED_GROUP.toLowerCase()) return ''
  return text.slice(0, PERMANENT_GROUP_MAX)
}

export function normalizePermanentOrderMap(value: unknown): Record<string, number> {
  const source = asRecord(value)
  const out: Record<string, number> = {}
  if (!source) return out
  for (const key of Object.keys(source)) {
    if (!TEAM_ID.test(key)) continue
    const order = finiteOrder(source[key])
    if (order == null) continue
    out[key] = order
  }
  return out
}

export function normalizePermanentGroupMap(value: unknown): Record<string, string> {
  const source = asRecord(value)
  const out: Record<string, string> = {}
  if (!source) return out
  for (const key of Object.keys(source)) {
    if (!TEAM_ID.test(key)) continue
    const group = normalizePermanentGroup(source[key])
    if (group) out[key] = group
  }
  return out
}

export function permanentOrderForTeam(row: PermanentHeadlineOrderFields, teamId: string): number | null {
  const mapped = normalizePermanentOrderMap(row.permanentOrders)[teamId]
  if (mapped != null) return mapped
  return finiteOrder(row.permanentOrder)
}

export function permanentGroupForTeam(row: PermanentHeadlineOrderFields, teamId: string): string {
  const mapped = normalizePermanentGroupMap(row.permanentGroups)[teamId]
  if (mapped) return mapped
  return normalizePermanentGroup(row.permanentGroup)
}

export function hasPermanentCustomOrder(rows: PermanentHeadlineOrderFields[], teamId: string): boolean {
  return rows.some(row => permanentOrderForTeam(row, teamId) != null)
}

export function comparePermanentCustomOrder(a: PermanentHeadlineOrderFields, b: PermanentHeadlineOrderFields, teamId: string): number {
  const left = permanentOrderForTeam(a, teamId)
  const right = permanentOrderForTeam(b, teamId)
  if (left != null || right != null) {
    if (left == null) return 1
    if (right == null) return -1
    if (left !== right) return left - right
  } else {
    const byDate = String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
    if (byDate) return byDate
  }
  return a.id.localeCompare(b.id)
}

export function sortPermanentHeadlines<T extends PermanentHeadlineOrderFields>(rows: T[], teamId: string): T[] {
  return [...rows].sort((a, b) => comparePermanentCustomOrder(a, b, teamId))
}

export function movePermanentId(ids: string[], fromId: string, toId: string): string[] {
  if (fromId === toId) return ids.slice()
  const next = ids.slice()
  const from = next.indexOf(fromId)
  const to = next.indexOf(toId)
  if (from < 0 || to < 0) return ids.slice()
  next.splice(to, 0, next.splice(from, 1)[0])
  return next
}

export function shiftPermanentId(ids: string[], id: string, delta: number): string[] {
  const next = ids.slice()
  const from = next.indexOf(id)
  const to = from + delta
  if (from < 0 || to < 0 || to >= next.length) return ids.slice()
  next.splice(to, 0, next.splice(from, 1)[0])
  return next
}

export function withTeamPermanentOrder<T extends PermanentHeadlineOrderFields>(row: T, teamId: string, order: number): T {
  const permanentOrders = {...normalizePermanentOrderMap(row.permanentOrders), [teamId]: order}
  return {...row, permanentOrders, permanentOrder: order}
}

export function withTeamPermanentGroup<T extends PermanentHeadlineOrderFields>(row: T, teamId: string, group: string): T {
  const permanentGroups = {...normalizePermanentGroupMap(row.permanentGroups)}
  const normalized = normalizePermanentGroup(group)
  if (normalized) permanentGroups[teamId] = normalized
  else delete permanentGroups[teamId]
  return {...row, permanentGroups, permanentGroup: normalized}
}

export function permanentHeadlineLayoutRequested(input: {
  permanentOrders?: unknown
  permanentGroups?: unknown
  permanentOrder?: unknown
  permanentGroup?: unknown
}): boolean {
  return input.permanentOrders !== undefined || input.permanentGroups !== undefined || input.permanentOrder !== undefined || input.permanentGroup !== undefined
}

/** Merge a saveHeadline layout write into the stored team maps. Other teams stay unchanged. */
export function permanentHeadlineLayoutFromSave(
  current: PermanentHeadlineOrderFields | null | undefined,
  input: {
    permanentOrders?: unknown
    permanentGroups?: unknown
    permanentOrder?: unknown
    permanentGroup?: unknown
  },
  teamId: string,
): {
  permanentOrders: Record<string, number>
  permanentGroups: Record<string, string>
  permanentOrder: number | null
  permanentGroup: string
} | null {
  if (!permanentHeadlineLayoutRequested(input)) return null
  const permanentOrders = {
    ...normalizePermanentOrderMap(current?.permanentOrders),
    ...normalizePermanentOrderMap(input.permanentOrders),
  }
  const permanentGroups = {
    ...normalizePermanentGroupMap(current?.permanentGroups),
    ...normalizePermanentGroupMap(input.permanentGroups),
  }
  if (input.permanentOrder !== undefined) {
    const order = finiteOrder(input.permanentOrder)
    if (order == null) delete permanentOrders[teamId]
    else permanentOrders[teamId] = order
  }
  if (input.permanentGroup !== undefined) {
    const group = normalizePermanentGroup(input.permanentGroup)
    if (group) permanentGroups[teamId] = group
    else delete permanentGroups[teamId]
  }
  return {
    permanentOrders,
    permanentGroups,
    permanentOrder: permanentOrders[teamId] ?? null,
    permanentGroup: permanentGroups[teamId] || '',
  }
}

/** headlineOf returns the stored dataJSON. Layout fields stay on that object. */
export function readPermanentHeadlineLayout<T extends PermanentHeadlineOrderFields>(row: T): T {
  return row
}

export function permanentLayoutPatch(row: PermanentHeadlineOrderFields, teamId: string, order: number, group: string): {
  permanentOrders: Record<string, number>
  permanentGroups: Record<string, string>
  permanentOrder: number
  permanentGroup: string
} {
  const ordered = withTeamPermanentOrder(row, teamId, order)
  const grouped = withTeamPermanentGroup(ordered, teamId, group)
  return {
    permanentOrders: normalizePermanentOrderMap(grouped.permanentOrders),
    permanentGroups: normalizePermanentGroupMap(grouped.permanentGroups),
    permanentOrder: order,
    permanentGroup: normalizePermanentGroup(group),
  }
}

export type PermanentHeadlineSection<T> = {name: string; rows: T[]}

export function groupPermanentHeadlines<T extends PermanentHeadlineOrderFields>(rows: T[], teamId: string): PermanentHeadlineSection<T>[] {
  const sections: PermanentHeadlineSection<T>[] = []
  const index = new Map<string, PermanentHeadlineSection<T>>()
  let usedGroup = false
  for (const row of rows) {
    const group = permanentGroupForTeam(row, teamId)
    if (group) usedGroup = true
    const name = group || UNCATEGORIZED_GROUP
    let section = index.get(name)
    if (!section) {
      section = {name, rows: []}
      index.set(name, section)
      sections.push(section)
    }
    section.rows.push(row)
  }
  if (!usedGroup) return [{name: '', rows}]
  const uncategorized = sections.filter(section => section.name === UNCATEGORIZED_GROUP)
  const named = sections.filter(section => section.name !== UNCATEGORIZED_GROUP)
  return [...named, ...uncategorized]
}

export function knownPermanentGroups(rows: PermanentHeadlineOrderFields[], teamId: string): string[] {
  const names: string[] = []
  for (const row of rows) {
    const group = permanentGroupForTeam(row, teamId)
    if (group && names.indexOf(group) < 0) names.push(group)
  }
  return names.sort((a, b) => a.localeCompare(b, undefined, {sensitivity: 'base'}))
}
