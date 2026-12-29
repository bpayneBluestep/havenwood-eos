export const MEASURABLE_TAGS = [
  { id: 'company', label: 'Company' },
  { id: 'leading', label: 'Leading' },
] as const

export type MeasurableTag = typeof MEASURABLE_TAGS[number]['id']

export function normalizeMeasurableTags(value: unknown): MeasurableTag[] {
  if (!Array.isArray(value)) return []
  return MEASURABLE_TAGS.map(tag => tag.id).filter(id => value.includes(id))
}

export function validateSourceUrl(value: string): string {
  const url = value.trim()
  if (url && !/^https?:\/\/[^\s/@?#]+(?:[/?#][^\s]*)?$/i.test(url)) throw new Error('Use an http:// or https:// source link without spaces or sign-in details.')
  return url
}
export function assignedTeams(sourceTeamId: string, ids?: string[]): string[] {
  const result = [sourceTeamId]
  for (const id of ids || []) if (typeof id === 'string' && id && result.indexOf(id) < 0) result.push(id)
  return result
}
export function validateAssignments(sourceTeamId: string, input: unknown, previous: string[], accessible: string[]): string[] {
  if (!Array.isArray(input) || input.some(id => typeof id !== 'string' || !id)) throw new Error('Assigned teams must be a list of team IDs.')
  const ids = assignedTeams(sourceTeamId, input)
  for (const id of ids) if (id !== sourceTeamId && previous.indexOf(id) < 0 && accessible.indexOf(id) < 0) throw new Error('Select only teams you can access.')
  return ids
}
export function canViewMeasurable(sourceTeamId: string, assigned: string[], selectedTeamId: string, accessible: string[]): boolean {
  return accessible.indexOf(selectedTeamId) >= 0 && (selectedTeamId === sourceTeamId || assigned.indexOf(selectedTeamId) >= 0)
}
export function compareMeasurables(a: {group: string; groupOrder?: number; displayOrder?: number}, b: {group: string; groupOrder?: number; displayOrder?: number}): number {
  if ((a.groupOrder ?? 999) !== (b.groupOrder ?? 999)) return (a.groupOrder ?? 999) - (b.groupOrder ?? 999)
  if (a.group !== b.group) return a.group < b.group ? -1 : 1
  return (a.displayOrder ?? 999) - (b.displayOrder ?? 999)
}
export function planSections(rows: {id:string;rev:number;group:string}[], sections: {name:string;newName:string}[], revisions: {id:string;rev:number}[]): {id:string;group:string;order:number}[] {
  if (!Array.isArray(sections) || !Array.isArray(revisions)) throw new Error('Sections and revisions are required.')
  const names: string[] = []
  for (const row of rows) if (names.indexOf(row.group || '') < 0) names.push(row.group || '')
  if (sections.length !== names.length || revisions.length !== rows.length) throw new Error('The scorecard changed. Reload it before saving sections.')
  const oldNames: string[] = [], newNames: string[] = [], revisionIds: string[] = []
  for (const revision of revisions) {
    if (!revision || typeof revision.id !== 'string' || revisionIds.indexOf(revision.id) >= 0) throw new Error('Invalid scorecard revisions.')
    revisionIds.push(revision.id)
  }
  for (const section of sections) {
    if (!section || typeof section.name !== 'string' || typeof section.newName !== 'string' || names.indexOf(section.name) < 0 || oldNames.indexOf(section.name) >= 0) throw new Error('Each existing section must appear once.')
    const name = section.newName.trim().toLowerCase()
    if (newNames.indexOf(name) >= 0) throw new Error('Use a different name for each section.')
    oldNames.push(section.name); newNames.push(name)
  }
  return rows.map(row => {
    const revision = revisions.find(item => item.id === row.id)
    if (!revision || revision.rev !== row.rev) throw new Error('The scorecard changed. Reload it before saving sections.')
    const order = oldNames.indexOf(row.group || '')
    return {id:row.id, group:sections[order].newName.trim(), order}
  })
}

export function orderMeasurables<T extends {group:string;groupOrder?:number;displayOrder?:number}>(rows:T[]):T[] {
  const orders: {name:string;order:number}[] = []
  for (const row of rows) {
    const group = orders.find(item => item.name === row.group)
    if (group) group.order = Math.min(group.order, row.groupOrder ?? 999)
    else orders.push({name:row.group,order:row.groupOrder ?? 999})
  }
  return rows.map(row => ({...row,groupOrder:orders.find(item => item.name === row.group)!.order})).sort(compareMeasurables)
}

export type ScorecardPlacement = {id:string;group:string}
export type ScorecardLayout = {rev:number;sections:string[];placements:ScorecardPlacement[]}

export function applyScorecardLayout<T extends ScorecardPlacement & {groupOrder?:number;displayOrder?:number}>(rows:T[], layout?:ScorecardLayout) {
  const sections = [...(layout?.sections ?? [])]
  const orders = new Map(sections.map((name, index) => [name, index]))
  const placements = new Map(layout?.placements.map(row => [row.id, row.group]))
  const placedRows = orderMeasurables(rows.map(row => ({...row, group:placements.get(row.id) ?? row.group})))
  for (const row of placedRows) {
    if (orders.has(row.group)) continue
    orders.set(row.group, sections.length)
    sections.push(row.group)
  }
  return {sections, rows:placedRows.map(row => ({...row, groupOrder:orders.get(row.group)!})).sort(compareMeasurables)}
}

export function scorecardRevisionsMatch(rows:{id:string;rev:number}[], revisions:unknown):boolean {
  if (!Array.isArray(revisions) || revisions.length !== rows.length) return false
  const byId = new Map<string, number>()
  for (const revision of revisions) {
    if (!revision || typeof revision.id !== 'string' || !Number.isSafeInteger(revision.rev) || byId.has(revision.id)) return false
    byId.set(revision.id, revision.rev)
  }
  return rows.every(row => byId.get(row.id) === row.rev)
}

export function planScorecardLayout(rows:{id:string}[], names:unknown, assignments:unknown):Omit<ScorecardLayout,'rev'> {
  if (!Array.isArray(names) || names.some(name => typeof name !== 'string')) throw new Error('Enter a name for each section.')
  const sections = names.map((name:string) => name.trim())
  const labels = sections.map(name => (name || 'Ungrouped').toLowerCase())
  if (new Set(labels).size !== sections.length) throw new Error('Use a different name for each section.')
  if (!Array.isArray(assignments) || assignments.length !== rows.length) throw new Error('Choose a section for every measurable.')
  const groups = new Set(sections)
  const pending = new Set(rows.map(row => row.id))
  const placements = assignments.map(assignment => {
    if (!assignment || typeof assignment.id !== 'string' || !pending.delete(assignment.id) ||
        typeof assignment.group !== 'string' || !groups.has(assignment.group.trim())) {
      throw new Error('Choose a valid section for each measurable on this scorecard.')
    }
    return {id:assignment.id,group:assignment.group.trim()}
  })
  return {sections,placements}
}

export function withTeamSection(definition: {rev?:number;sectionByTeam?:Record<string,{name:string;order:number}>;[key:string]:unknown}, teamId:string, section:{group:string;order:number}) {
  const existing = definition.sectionByTeam && typeof definition.sectionByTeam === 'object' && !Array.isArray(definition.sectionByTeam) ? definition.sectionByTeam : {}
  return {...definition,sectionByTeam:{...existing,[teamId]:{name:section.group,order:section.order}},rev:(Number(definition.rev) || 0)+1}
}

export function alignScorePeriods<T extends {periodKey:string}>(cells:T[], viewPeriods:string[]):(T & {scorePeriodKey:string})[] {
  return cells.map((cell,index) => ({...cell,scorePeriodKey:cell.periodKey,periodKey:viewPeriods[index] || cell.periodKey}))
}

// Period keys sort chronologically. Empty and unscored periods retain the
// existing escalation rule: they do not add to or interrupt the run.
export function consecutiveStatusPeriods(values: Record<string, {v?: unknown} | null>, through: string, statusFor: (period: string, value: unknown) => string, target: 'red' | 'green'): number {
  const pattern = /^\d{4}-W\d{2}$/.test(through) ? /^\d{4}-W\d{2}$/
    : /^\d{4}-Q[1-4]$/.test(through) ? /^\d{4}-Q[1-4]$/
    : /^\d{4}-\d{2}$/.test(through) ? /^\d{4}-\d{2}$/ : /^\d{4}$/
  const keys = Object.keys(values).filter(key => key <= through && pattern.test(key)).sort()
  let count = 0
  for (let index = keys.length - 1; index >= 0; index--) {
    const key = keys[index]
    const status = statusFor(key, values[key]?.v)
    if (status !== 'empty' && status !== 'none' && status !== target) break
    if (status === target) count++
  }
  return count
}

export const consecutiveRedPeriods = (values: Record<string, {v?: unknown} | null>, through: string, statusFor: (period: string, value: unknown) => string): number => consecutiveStatusPeriods(values, through, statusFor, 'red')
export const consecutiveGreenPeriods = (values: Record<string, {v?: unknown} | null>, through: string, statusFor: (period: string, value: unknown) => string): number => consecutiveStatusPeriods(values, through, statusFor, 'green')

export function redPeriodLabel(count: number, cadence: string): string {
  const unit = cadence === 'monthly' ? 'month' : cadence === 'quarterly' ? 'quarter' : cadence === 'annual' ? 'year' : 'week'
  return `${count} ${unit}${count === 1 ? '' : 's'} red`
}
export function greenPeriodLabel(count: number, cadence: string): string {
  const unit = cadence === 'monthly' ? 'month' : cadence === 'quarterly' ? 'quarter' : cadence === 'annual' ? 'year' : 'week'
  return `${count} ${unit}${count === 1 ? '' : 's'} green`
}
