import {getMeetingCheckIns, getMeetings} from '../api'
import type {MeetingCheckIn, MeetingOccurrence} from '../api'

export async function getEarlierOneOnOneCheckIns(
  companyId: string,
  meetingId: string,
  date: string,
  attendeeIds: string[],
): Promise<{rows: MeetingCheckIn[]; incomplete: boolean}> {
  const {rows: meetings} = await getMeetings(companyId, true)
  const earlier = meetings.filter(meeting =>
    meeting.id !== meetingId &&
    meeting.companyId === companyId &&
    meeting.meetingTypeId === 'one-on-one' &&
    meeting.recurrence.freq === 'none' &&
    !!meeting.recurrence.start && meeting.recurrence.start < date &&
    meeting.attendees.length === attendeeIds.length &&
    meeting.attendees.every(attendee => attendeeIds.includes(attendee.id)),
  )

  const rows: MeetingCheckIn[] = []
  let incomplete = false
  const batchSize = 4
  for (let start = 0; start < earlier.length; start += batchSize) {
    const batch = earlier.slice(start, start + batchSize)
    const results = await Promise.allSettled(batch.map(meeting =>
      getMeetingCheckIns(meeting.id, meeting.recurrence.start),
    ))
    for (const result of results) {
      if (result.status === 'fulfilled') {
        rows.push(...result.value.filter(row => attendeeIds.includes(row.ownerId)))
      } else if (result.reason?.code !== 'NOT_FOUND') {
        incomplete = true
      }
    }
  }
  return {rows, incomplete}
}

export function oneOnOneAttendeeIds(occurrence: MeetingOccurrence, viewerId: string): string[] {
  if (occurrence.meeting.meetingTypeId !== 'one-on-one' || occurrence.cancelled) return []
  const ids = occurrence.attendees.map(attendee => attendee.id)
  return ids.length === 2 && ids.includes(viewerId) ? ids.sort() : []
}
