import {beforeEach, describe, expect, it, vi} from 'vitest'
import {getMeetingCheckIns, getMeetings} from '../api'
import type {Meeting, MeetingCheckIn, MeetingOccurrence} from '../api'
import {getEarlierOneOnOneCheckIns, oneOnOneAttendeeIds} from './checkInHistory'

vi.mock('../api', () => ({getMeetingCheckIns: vi.fn(), getMeetings: vi.fn()}))

const attendees = [{id: 'charlie', name: 'Charlie'}, {id: 'josh', name: 'Josh'}]
const meeting: Meeting = {
  id: 'earlier', companyId: 'team', companyName: 'Team', title: 'One-on-one',
  kind: 'meeting', meetingTypeId: 'one-on-one', attendees,
  recurrence: {freq: 'none', start: '2026-12-14', until: ''},
  nextDate: null, archivedAt: '2026-12-15', canEdit: true, rev: 1,
}
const checkIn: MeetingCheckIn = {
  id: 'entry', meetingId: 'earlier', occurrenceDate: '2026-12-14',
  ownerId: 'charlie', ownerName: 'Charlie', head: 3, heart: 4, hands: 5,
  note: '', updatedAt: '2026-12-14', rev: 1,
}
const date = '2026-12-21'

beforeEach(() => vi.resetAllMocks())

describe('earlier one-on-one check-ins', () => {
  it('loads archived meetings for the same pair and team through the authorized check-in API', async () => {
    vi.mocked(getMeetings).mockResolvedValue({rows: [
      meeting,
      {...meeting, id: 'current'},
      {...meeting, id: 'other-team', companyId: 'other'},
      {...meeting, id: 'another-person', attendees: [attendees[1], {id: 'other', name: 'Other'}]},
      {...meeting, id: 'same-day', recurrence: {...meeting.recurrence, start: date}},
    ]})
    vi.mocked(getMeetingCheckIns).mockResolvedValue([checkIn, {...checkIn, id: 'other', ownerId: 'other'}])

    await expect(getEarlierOneOnOneCheckIns('team', 'current', date, ['josh', 'charlie']))
      .resolves.toEqual({rows: [checkIn], incomplete: false})
    expect(getMeetings).toHaveBeenCalledWith('team', true)
    expect(getMeetingCheckIns).toHaveBeenCalledExactlyOnceWith('earlier', '2026-12-14')
  })

  it('keeps successful reads when a meeting is unavailable or another request fails', async () => {
    vi.mocked(getMeetings).mockResolvedValue({rows: [meeting, {...meeting, id: 'unavailable'}, {...meeting, id: 'error'}]})
    vi.mocked(getMeetingCheckIns)
      .mockResolvedValueOnce([checkIn])
      .mockRejectedValueOnce({code: 'NOT_FOUND'})
      .mockRejectedValueOnce(new Error('Network error'))

    await expect(getEarlierOneOnOneCheckIns('team', 'current', date, ['josh', 'charlie']))
      .resolves.toEqual({rows: [checkIn], incomplete: true})
  })

  it('requires a non-cancelled one-on-one occurrence that includes the viewer', () => {
    const occurrence: MeetingOccurrence = {meeting, date, attendees, cancelled: false, issues: [], todos: [], headlines: []}
    expect(oneOnOneAttendeeIds(occurrence, 'josh')).toEqual(['charlie', 'josh'])
    expect(oneOnOneAttendeeIds({...occurrence, cancelled: true}, 'josh')).toEqual([])
    expect(oneOnOneAttendeeIds(occurrence, 'other')).toEqual([])
  })
})
