import { describe, expect, it } from 'vitest'
import { isDuplicateMeeting, meetingStartTime, sameMeetingDefinition, type MeetingSchedule } from './meetingDuplicates'

const date = '2026-12-15'
const meeting: MeetingSchedule = {
  id: 'stored', title: 'One-on-one', meetingTypeId: 'one-on-one', attendeeIds: ['a', 'b'],
  recurrence: { freq: 'none', start: date, startTime: '09:00' },
}
const proposed = { ...meeting, id: undefined, attendeeIds: ['b', 'a'] }
const occursOn = (item: MeetingSchedule, day: string) =>
  day === item.recurrence.start || (item.recurrence.freq === 'weekly' && day === date)
const attendeesOn = (item: MeetingSchedule) => item.attendeeIds
const duplicate = (a = proposed, b = meeting) => isDuplicateMeeting(a, b, occursOn, attendeesOn)

describe('meeting duplicate policy', () => {
  it('matches the same roster in another order and excludes the row being edited', () => {
    expect(duplicate()).toBe(true)
    expect(isDuplicateMeeting(meeting, meeting, occursOn, attendeesOn)).toBe(false)
    expect(sameMeetingDefinition(proposed, meeting)).toBe(true)
  })

  it('permits another known time, date, type or roster', () => {
    expect(duplicate({ ...proposed, recurrence: { ...proposed.recurrence, startTime: '11:00' } })).toBe(false)
    expect(duplicate({ ...proposed, recurrence: { ...proposed.recurrence, start: '2026-12-16' } })).toBe(false)
    expect(duplicate({ ...proposed, meetingTypeId: 'huddle' })).toBe(false)
    expect(duplicate({ ...proposed, attendeeIds: ['a', 'c'] })).toBe(false)
  })

  it('matches a one-time meeting against an equivalent recurring occurrence', () => {
    const series = { ...meeting, recurrence: { ...meeting.recurrence, freq: 'weekly', start: '2026-12-08' } }
    expect(duplicate(proposed, series)).toBe(true)
    expect(duplicate(proposed, { ...series, exceptions: { [date]: { cancelled: true } } })).toBe(false)
    expect(duplicate(proposed, { ...series, archivedAt: date })).toBe(false)
    expect(isDuplicateMeeting(proposed, series, occursOn, item => item === series ? ['a', 'c'] : item.attendeeIds)).toBe(false)
  })

  it('matches another start-now attempt on the same date even if the time changed', () => {
    const retry = { ...proposed, startedOnDemand: true, recurrence: { ...proposed.recurrence, startTime: '09:05' } }
    expect(duplicate(retry, { ...meeting, startedOnDemand: true })).toBe(true)
    expect(duplicate(retry, meeting)).toBe(false)
  })

  it('handles legacy rows with no start time', () => {
    expect(duplicate(proposed, { ...meeting, recurrence: { ...meeting.recurrence, startTime: undefined } })).toBe(true)
    expect(meetingStartTime('24:00')).toBe('')
    expect(meetingStartTime('08:30')).toBe('08:30')
  })
})
