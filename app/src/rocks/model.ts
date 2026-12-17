import type {Milestone,Rock,PersonRef} from '../api'
export const milestoneColumns = [{id:'not_started',label:'Not started'},{id:'in_progress',label:'In progress'},{id:'blocked',label:'Blocked'},{id:'complete',label:'Complete'}] as const
export type MilestoneStatus = typeof milestoneColumns[number]['id']
export function milestoneStatus(item:Milestone):MilestoneStatus {
 if(item.done)return 'complete'
 return item.status==='in_progress'||item.status==='blocked'?item.status:'not_started'
}
export function groupRocks(rows:Rock[],people:PersonRef[]){
 const groups=new Map(people.map(person=>[person.id,{id:person.id,name:person.name,rocks:[] as Rock[]}]))
 for(const rock of rows){const id=rock.ownerId||'';if(!groups.has(id))groups.set(id,{id,name:rock.ownerName||(id?'Team member':'Unassigned'),rocks:[]});groups.get(id)!.rocks.push(rock)}
 return [...groups.values()].sort((a,b)=>a.id===''?1:b.id===''?-1:a.name.localeCompare(b.name))
}

export {calculateRockStatus as rockStatus} from '../../../platform/rockStatus'

export function nextRockQuarter(value: string): string {
  const match = /^(\d{4})-Q([1-4])$/.exec(value)
  if (!match) return value
  const year = Number(match[1])
  const quarter = Number(match[2])
  return quarter === 4 ? `${year + 1}-Q1` : `${year}-Q${quarter + 1}`
}

/**
 * Rock due date for a Planning-board destination quarter: the last calendar day
 * of that quarter on the team's fiscal calendar (`fiscalYearStartMonth`, 1–12).
 * Fiscal year `YYYY` begins on that month in calendar year `YYYY`.
 */
export function rockDueDateForQuarter(quarterKey: string, fiscalYearStartMonth = 1): string | null {
  const match = /^(\d{4})-Q([1-4])$/.exec(quarterKey)
  if (!match) return null
  const fiscalYear = Number(match[1])
  const quarter = Number(match[2])
  const fyStart = Math.min(12, Math.max(1, fiscalYearStartMonth || 1))
  const startOffset = fyStart - 1 + (quarter - 1) * 3
  const startMonth0 = startOffset % 12
  const startYear = fiscalYear + Math.floor(startOffset / 12)
  const endMonth0 = (startMonth0 + 2) % 12
  const endYear = startYear + (startMonth0 + 2 >= 12 ? 1 : 0)
  const day = new Date(Date.UTC(endYear, endMonth0 + 1, 0)).getUTCDate()
  return `${endYear}-${String(endMonth0 + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}
