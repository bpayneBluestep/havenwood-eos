import type {AssignmentRecord, SeatRecord} from './accountability'

export const workGuideFields = [
  {key:'iConnect', label:'iConnect score', limit:120},
  {key:'bigFive', label:'Big Five personality score', limit:240},
  {key:'attachmentStyle', label:'Attachment style', limit:120},
  {key:'purpose', label:'What is your personal “why” and what gives you fulfillment?', limit:2000},
  {key:'workingGenius', label:'What is your “Working Genius” versus your “Working Frustration”?', limit:2000},
  {key:'blindSpots', label:'What are your blind spots and where do you need help?', limit:2000},
  {key:'contribution', label:'What is your “right seat” and peak contribution?', limit:2000},
  {key:'debate', label:'How do you engage in healthy debate and receive “brutal facts”?', limit:2000},
] as const

export type WorkGuide = Partial<Record<(typeof workGuideFields)[number]['key'], string>>

export interface MeetingWorkGuide {
  personId: string
  name: string
  role?: 'manager' | 'direct-report'
  guide: WorkGuide
}

export function validateWorkGuide(value: unknown): WorkGuide {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Enter guide answers as text.')
  const input = value as Record<string, unknown>
  const guide: WorkGuide = {}
  for (const {key, label, limit} of workGuideFields) {
    if (!Object.prototype.hasOwnProperty.call(input, key)) continue
    const answer = input[key]
    if (typeof answer !== 'string' || answer.length > limit || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(answer)) {
      throw Error(`${label} needs a text answer of ${limit} characters or fewer.`)
    }
    if (answer.trim()) guide[key] = answer.trim()
  }
  return guide
}

export function currentReportingPairs(seats: SeatRecord[], assignments: AssignmentRecord[], date: string) {
  const active = assignments.filter(row => !row.archived && row.data.startDate <= date &&
    (!row.data.endDate || row.data.endDate > date))
  const occupants = new Map<string, string | null>()
  for (const {companyId, data} of active) {
    const key = `${companyId}:${data.seatId}`
    occupants.set(key, occupants.has(key) ? null : data.personId)
  }
  const occupied = new Map<string, string>()
  const filled = seats.filter(seat => !seat.archived && seat.data.state === 'filled')
  for (const seat of filled) {
    const key = `${seat.companyId}:${seat.id}`
    const person = occupants.get(key)
    if (person) occupied.set(key, person)
  }
  const pairs: {managerId:string; employeeId:string}[] = []
  for (const seat of filled) {
    const employeeId = occupied.get(`${seat.companyId}:${seat.id}`)
    const managerId = occupied.get(`${seat.companyId}:${seat.data.parentSeatId}`)
    if (employeeId && managerId && employeeId !== managerId) pairs.push({managerId,employeeId})
  }
  return pairs
}

/** Only an unambiguous, occupied parent seat establishes a reporting relationship. */
export function meetingGuideManager(participantIds: string[], pairs: ReturnType<typeof currentReportingPairs>): string | undefined {
  if (participantIds.length !== 2 || participantIds[0] === participantIds[1]) return
  const managers = new Set<string>()
  for (const {managerId,employeeId} of pairs) {
    if (participantIds.includes(managerId) && participantIds.includes(employeeId)) managers.add(managerId)
  }
  if (managers.size === 1) return managers.values().next().value
}
