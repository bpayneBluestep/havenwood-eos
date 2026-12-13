export interface MeetingSchedule {
  id?: string
  title: string
  meetingTypeId?: string
  attendeeIds: string[]
  recurrence: { freq: string; start: string; startTime?: string; until?: string }
  archivedAt?: string | null
  startedOnDemand?: boolean
  exceptions?: Record<string, { cancelled?: boolean }>
}

export function meetingStartTime(value: unknown): string {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : ''
}

function titleKey(title: string): string {
  return title.trim().replace(/\s+/g, ' ').toLowerCase()
}

function sameAttendees(a: string[], b: string[]): boolean {
  const ids = new Set(a)
  const other = new Set(b)
  return ids.size === other.size && [...ids].every(id => other.has(id))
}

/** Preserve harmless edits to existing records, including historical duplicates. */
export function sameMeetingDefinition(a: MeetingSchedule, b: MeetingSchedule): boolean {
  const ar = a.recurrence, br = b.recurrence
  return (a.meetingTypeId || '') === (b.meetingTypeId || '') && titleKey(a.title) === titleKey(b.title)
    && sameAttendees(a.attendeeIds, b.attendeeIds) && ar.freq === br.freq && ar.start === br.start
    && (ar.until || '') === (br.until || '') && meetingStartTime(ar.startTime) === meetingStartTime(br.startTime)
}

/** All rows belong to the same team. Calendar dates and attendee exceptions use the endpoint's existing rules. */
export function isDuplicateMeeting(
  proposed: MeetingSchedule,
  saved: MeetingSchedule,
  occursOn: (meeting: MeetingSchedule, date: string) => boolean,
  attendeesOn: (meeting: MeetingSchedule, date: string) => string[],
): boolean {
  if (saved.archivedAt || (proposed.id && proposed.id === saved.id)) return false
  if (proposed.meetingTypeId && saved.meetingTypeId
    ? proposed.meetingTypeId !== saved.meetingTypeId
    : titleKey(proposed.title) !== titleKey(saved.title)) return false

  const requested = proposed.recurrence, existing = saved.recurrence
  const start = requested.start >= existing.start ? requested.start : existing.start
  if (!start) return false
  const onDemandRetry = proposed.startedOnDemand && saved.startedOnDemand
    && requested.freq === 'none' && existing.freq === 'none' && requested.start === existing.start
  const requestedTime = meetingStartTime(requested.startTime)
  const existingTime = meetingStartTime(existing.startTime)
  // Older meetings lack a stored time. An exact attendee/date match is the safest interpretation.
  if (!onDemandRetry && requestedTime && existingTime && requestedTime !== existingTime) return false

  if (requested.freq !== 'none' && existing.freq !== 'none') {
    if (requested.freq !== existing.freq || !sameAttendees(proposed.attendeeIds, saved.attendeeIds)) return false
    return occursOn(proposed, start) && occursOn(saved, start)
  }

  const date = requested.freq === 'none' ? requested.start : existing.start
  if (proposed.exceptions?.[date]?.cancelled || saved.exceptions?.[date]?.cancelled) return false
  return occursOn(proposed, date) && occursOn(saved, date)
    && sameAttendees(attendeesOn(proposed, date), attendeesOn(saved, date))
}
